import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availablePressAssets } from '../src/lib/press-assets.ts';

const figure = { path: 'figures/chart.svg', csvPath: 'data/chart.csv', findingId: 'finding-a', alt: 'Chart', section: 'research', sourceOffset: 0 };

function record(overrides = {}) {
  return {
    slug: 'test-finding',
    frontmatter: { status: 'active', distribution_status: 'full' },
    provenance: {
      bundle: { distribution_status: 'full' },
      artifacts: [
        { path: figure.path, csv_path: figure.csvPath, source_table: 'results/chart', strict_disposition: 'included', row_filter: { finding_id: figure.findingId } },
        { path: figure.csvPath, source_table: 'results/chart', strict_disposition: 'included', row_filter: { finding_id: figure.findingId } },
      ],
      permission_decisions: [{ path: 'results/chart', strict_disposition: 'included', sources: { source_a: { aggregate: 'allowed' } }, assumed_sources: [] }],
      asset_sha256: { [figure.path]: 'a'.repeat(64), [figure.csvPath]: 'b'.repeat(64) },
    },
    svgMetadata: new Map([[figure.path, { title: 'Verified chart title' }]]),
    sourceCredits: null,
    ...overrides,
  };
}

test('returns paired credited downloads for an available verified active figure', () => {
  assert.deepEqual(availablePressAssets(record(), [figure]), [{
    findingId: 'finding-a',
    title: 'Verified chart title',
    chartHref: '/findings/test-finding/figures/chart.svg',
    dataHref: '/findings/test-finding/data/chart.csv',
    terms: [],
  }]);
});

test('omits unavailable and withdrawn assets', () => {
  const cases = [
    ['withdrawn package', record({ frontmatter: { status: 'retracted' } })],
    ['superseded package', record({ frontmatter: { status: 'superseded' } })],
    ['withheld frontmatter distribution', record({ frontmatter: { status: 'active', distribution_status: 'withheld' } })],
    ['private distribution', record({ provenance: { ...record().provenance, bundle: { distribution_status: 'private' } } })],
    ['withheld distribution', record({ provenance: { ...record().provenance, bundle: { distribution_status: 'withheld' } } })],
    ['missing verified asset', record({ provenance: { ...record().provenance, asset_sha256: { [figure.path]: 'a'.repeat(64) } } })],
    ['restricted aggregate terms', record({ provenance: { ...record().provenance, permission_decisions: [{ path: 'results/chart', strict_disposition: 'included', sources: { source_a: { aggregate: 'restricted' } }, assumed_sources: [] }] } })],
  ];
  for (const [label, item] of cases) assert.deepEqual(availablePressAssets(item, [figure]), [], label);
});

test('does not pair a figure with a different plotted data file', () => {
  const mismatched = { ...figure, csvPath: 'data/other.csv' };
  assert.deepEqual(availablePressAssets(record(), [mismatched]), []);
});

test('omits an asset when CSV finding ID differs', () => {
  const item = record();
  item.provenance.artifacts[1].row_filter.finding_id = 'another-finding';
  assert.deepEqual(availablePressAssets(item, [figure]), []);
});

test('omits assets with absent or assumed source permission', () => {
  const cases = [
    ['absent terms', { path: 'results/chart', strict_disposition: 'included', assumed_sources: [] }],
    ['assumed terms', { path: 'results/chart', strict_disposition: 'included', sources: { source_a: { aggregate: 'allowed' } }, assumed_sources: ['source_a'] }],
  ];
  for (const [label, decision] of cases) {
    const item = record();
    item.provenance.permission_decisions = [decision];
    assert.deepEqual(availablePressAssets(item, [figure]), [], label);
  }
});

test('uses safe direct terms links and falls back to available dataset credit anchors', () => {
  const item = record();
  item.sourceCredits = { sources: [
    { source_id: 'direct-source', license_url: 'https://terms.example.org/license', artifacts: [{ path: figure.path }] },
    { source_id: 'anchored-source', license_url: 'javascript:alert(1)', artifacts: [{ path: figure.csvPath }] },
  ] };
  assert.deepEqual(availablePressAssets(item, [figure])[0].terms, [
    { label: 'Terms for direct-source', href: 'https://terms.example.org/license' },
    { label: 'Terms for anchored-source', href: '#dataset-credit-1' },
  ]);
});
