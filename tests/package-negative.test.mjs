import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVerification } from '../scripts/lib/package-assets.mjs';

const project = resolve(fileURLToPath(new URL('..', import.meta.url)));

async function scratchPackage(slug = 'fixture-supports') {
  const root = await mkdtemp(resolve(tmpdir(), 'hhp-package-negative-'));
  const findings = resolve(root, 'fixtures/findings');
  await mkdir(findings, { recursive: true });
  await cp(resolve(project, `fixtures/findings/${slug}`), resolve(findings, slug), { recursive: true });
  await writeFile(resolve(findings, 'findings-index.json'), JSON.stringify({
    publication_format_version: 1,
    findings: [{ slug }],
  }));
  return { root, packageDir: resolve(findings, slug) };
}

for (const [description, change, reason] of [
  ['forged assumption', (_, row) => { row.assumed_sources = ['synthetic/example']; }, /source synthetic/],
  ['unknown contributor', (_, row) => { row.assumed_sources = ['not-in-source-map']; }, /assumption lineage/],
  ['unnamed contributor', (_, row, terms) => { row.sources['unknown-artifact'] = terms; }, /source unknown-artifact/],
  ['missing evidence array', (_, row, terms) => {
    row.assumed_sources = ['synthetic/example'];
    Object.assign(terms, { aggregate: 'unknown', evidence: undefined });
  }, /source synthetic/],
  ['missing decision', (rows, row) => rows.splice(rows.indexOf(row), 1), /exactly one permission decision/],
  ['duplicate decision', (rows, row) => rows.push(row), /exactly one permission decision/],
  ['private disposition', (_, row) => { row.strict_disposition = 'included_private'; }, /included permission/],
  ['no sources', (_, row) => { row.sources = {}; }, /lacks source permissions/],
  ['unknown terms', (_, _row, terms) => { terms.aggregate = 'unknown'; }, /source synthetic\/example/],
  ['restricted contributor', (_, row, terms) => { row.sources.second = { ...terms, aggregate: 'restricted' }; }, /source second/],
  ['unreviewed terms', (_, _row, terms) => { terms.terms_origin = 'default_unknown'; }, /source synthetic\/example/],
  ['no terms link', (_, _row, terms) => { terms.evidence[0].url = ''; }, /source synthetic\/example/],
]) {
  test(`package rejects aggregate with ${description}`, async () => {
    const { root, packageDir } = await scratchPackage();
    const file = resolve(packageDir, 'provenance.json');
    const provenance = JSON.parse(await readFile(file, 'utf8'));
    const rows = provenance.permission_decisions;
    const row = rows.find(({ path }) => path === 'results/regression_fit.parquet');
    change(rows, row, row.sources['synthetic/example']);
    await writeFile(file, JSON.stringify(provenance));
    await assert.rejects(runVerification({ root, source: 'fixtures' }), (error) => {
      assert.match(error.message, /\[fixture-supports\] data\/fixture-supports-fit\.csv from results\/regression_fit\.parquet/);
      assert.match(error.message, reason);
      return true;
    });
  });
}

test('a matching forest pair must refer to a finding cited by the page', async () => {
  const { root, packageDir } = await scratchPackage();
  const file = resolve(packageDir, 'provenance.json');
  const provenance = JSON.parse(await readFile(file, 'utf8'));
  for (const artifact of provenance.artifacts.filter(({ path }) => path.includes('-estimates.'))) {
    const id = 'fixture-supports-estimates';
    Object.assign(artifact.row_filter, {
      forest_id: id, finding_id: 'uncited',
      evidence: { id, finding: 'uncited', declaration: { id } },
    });
  }
  await writeFile(file, JSON.stringify(provenance));
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /references uncited finding uncited/);
});

test('a one-byte change to a declared asset fails package verification', async () => {
  const { root, packageDir } = await scratchPackage();
  const csvPath = resolve(packageDir, 'data/fixture-supports-estimates.csv');
  const bytes = await readFile(csvPath);
  bytes[0] = bytes[0] === 65 ? 66 : 65;
  await writeFile(csvPath, bytes);
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /SHA-256|digest|asset/i);
});

test('an SVG with active content fails even when its declared digest is updated', async () => {
  const { root, packageDir } = await scratchPackage();
  const svgPath = resolve(packageDir, 'figures/fixture-supports-estimates.svg');
  const svg = (await readFile(svgPath, 'utf8')).replace('</svg>', '<script>alert(1)</script></svg>');
  await writeFile(svgPath, svg);
  const provenancePath = resolve(packageDir, 'provenance.json');
  const provenance = JSON.parse(await readFile(provenancePath, 'utf8'));
  provenance.asset_sha256['figures/fixture-supports-estimates.svg'] = createHash('sha256').update(svg).digest('hex');
  await writeFile(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /disallowed active SVG element/i);
});

test('an SVG with an external href fails even when its declared digest is updated', async () => {
  const { root, packageDir } = await scratchPackage();
  const svgPath = resolve(packageDir, 'figures/fixture-supports-estimates.svg');
  const svg = (await readFile(svgPath, 'utf8')).replace('</svg>', '<a href="https://example.com">external</a></svg>');
  await writeFile(svgPath, svg);
  const provenancePath = resolve(packageDir, 'provenance.json');
  const provenance = JSON.parse(await readFile(provenancePath, 'utf8'));
  provenance.asset_sha256['figures/fixture-supports-estimates.svg'] = createHash('sha256').update(svg).digest('hex');
  await writeFile(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /non-fragment SVG reference/i);
});

test('malformed frontmatter fails before rendering', async () => {
  const { root, packageDir } = await scratchPackage();
  const indexPath = resolve(packageDir, 'index.md');
  const source = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, source.replace('slug: fixture-supports', 'slug: fixture-supports\nslug: duplicate-slug'));
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /invalid YAML frontmatter/i);
});

test('a default verdict sentence fails package verification with the package slug', async () => {
  const { root, packageDir } = await scratchPackage();
  const indexPath = resolve(packageDir, 'index.md');
  const source = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, source.replace('The synthetic evidence supports this.', "The data can't settle this."));
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /fixture-supports.*default verdict sentence/i);
});

test('a tombstone with an extra result asset fails verification', async () => {
  const { root, packageDir } = await scratchPackage('fixture-retracted');
  await mkdir(resolve(packageDir, 'data'), { recursive: true });
  await writeFile(resolve(packageDir, 'data/withdrawn.csv'), 'withdrawn\n');
  await assert.rejects(runVerification({ root, source: 'fixtures' }), /may contain exactly index\.md and provenance\.json/i);
});
