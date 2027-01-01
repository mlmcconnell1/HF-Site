import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSourceCredits, collectSourceCreditIndex } from '../scripts/lib/source-credits.mjs';

const source = (overrides = {}) => ({ source_id: 'agency/data', license_status: 'allowed', credit: 'Agency dataset, 2026.', credit_type: 'required', placement: 'source_list', artifacts: [{ id: 'index.md', path: 'index.md' }, { id: 'data/table.csv', path: 'data/table.csv' }], ...overrides });
const markdown = '## Dataset credits\n\n### agency/data\n\nAgency dataset, 2026.\n\nCredit type: required.\nPlacement: source_list';
const provenance = (item = source()) => ({
  artifacts: [{ path: 'data/table.csv', source_table: 'results/table.parquet' }],
  asset_sha256: { 'index.md': 'a'.repeat(64), 'data/table.csv': 'b'.repeat(64) },
  permission_decisions: [{ path: 'results/table.parquet', sources: { [item.source_id]: { aggregate: 'allowed', row_level: 'allowed' } }, source_credits: { schema_version: 'source-credits/1', status: 'complete', sources: [item], warnings: [] } }],
});

test('validates the exported HHP-Lab shape and exact public credit text', () => {
  assert.ok(validateSourceCredits(provenance(), 'finding', markdown).warnings.length);
  const data = provenance(source({ license_name: 'Reviewed license' }));
  assert.throws(() => validateSourceCredits(data, 'finding', markdown + '\nLicense: Other'), /altered license/);
  const decision = data.permission_decisions[0];
  data.permission_decisions.push(decision);
  assert.throws(() => validateSourceCredits(data, 'finding', markdown), /exactly one/);
  delete decision.source_credits;
  assert.throws(() => validateSourceCredits(data, 'finding', markdown), /Regenerate/);
});

test('a scoped assumption must retain the restriction, notice and exact use', () => {
  const use_notice = 'Original values restricted. Independent statistics assume permission.';
  const redistribution = { row_level: 'restricted', aggregate: 'unknown' };
  const data = provenance(source({ license_status: 'restricted', redistribution, use_notice }));
  const decision = data.permission_decisions[0];
  decision.sources['agency/data'] = { ...redistribution };
  decision.assumed_sources = ['agency/data'];
  decision.source_uses = [{ source_id: 'agency/data', action: 'allow', use: 'model_outputs', assumed: true, policy_version: 'v1' }];
  const visible = markdown + '\n' + use_notice;
  assert.doesNotThrow(() => validateSourceCredits(data, 'finding', visible));
  assert.throws(() => validateSourceCredits(data, 'finding', markdown), /use notice/);
  decision.source_uses[0].use = 'original_redistribution';
  assert.throws(() => validateSourceCredits(data, 'finding', visible), /public source use/);
});

test('ZORI permits attributed non-assumed aggregate uses and rejects raw or altered uses', () => {
  const use_notice = 'Withhold original or reconstructable ZORI observations. Independent summaries, model results and figures require Zillow attribution.';
  const redistribution = { row_level: 'restricted', aggregate: 'allowed' };
  const item = source({ source_id: 'zillow/zori', license_status: 'restricted',
    credit: 'ZORI Data Provided by Zillow Group', credit_type: 'required', placement: 'source_list',
    redistribution, use_notice });
  const data = provenance(item);
  const decision = data.permission_decisions[0];
  decision.sources['zillow/zori'] = redistribution;
  decision.source_uses = ['aggregates', 'model_outputs', 'narrative_figures'].map(use =>
    ({ source_id: 'zillow/zori', action: 'allow', use, assumed: false, policy_version: 'v1' }));
  const visible = markdown.replace('### agency/data', '### zillow/zori')
    .replace('Agency dataset, 2026.', item.credit)
    .replace('License: ', 'License: ');
  const zoriMarkdown = `${visible}\n\n${use_notice}`;
  assert.doesNotThrow(() => validateSourceCredits(data, 'finding', zoriMarkdown));
  decision.source_uses[0].assumed = true;
  assert.throws(() => validateSourceCredits(data, 'finding', zoriMarkdown), /invalid public source use|inconsistent ZORI/);
  decision.source_uses[0].assumed = false;
  decision.source_uses[0].use = 'original_redistribution';
  assert.throws(() => validateSourceCredits(data, 'finding', zoriMarkdown), /invalid public source use|inconsistent ZORI/);
  decision.source_uses[0].use = 'aggregates';
  item.credit = 'Zillow data';
  assert.throws(() => validateSourceCredits(data, 'finding', zoriMarkdown), /invalid reviewed ZORI attribution|altered embedded credit/);
});

test('rejects altered notices, missing artifact mappings and unsafe links', () => {
  assert.throws(() => validateSourceCredits(provenance(source({ modification_notice: 'Modified by HHP-Lab.' })), 'finding', `${markdown}\n\nCredit type: required.`), /modification notice/);
  assert.throws(() => validateSourceCredits(provenance(source({ artifacts: [{ id: 'private/input.csv', path: 'private/input.csv' }] })), 'finding', markdown), /undeclared artifact/);
  assert.throws(() => validateSourceCredits(provenance(source({ source_url: 'https://example.org/data?token=x' })), 'finding', markdown), /unsafe source_url/);
  const url = 'https://fred.stlouisfed.org/series/LAUCN040010000000003';
  const bls = source({ producer: 'BLS', distributor: 'FRED', source_url: url });
  assert.doesNotThrow(() => validateSourceCredits(provenance(bls), 'finding', markdown + '\nDataset: ' + url));
  for (const extra of [{ credit: 'Agency dataset' }, { source_url: 'https://127.0.0.1/x' },
    { license_url: 'https://files.example.org/x?X-Amz-Signature=x' }, { private_path: '/tmp/private' },
    { producer: '/home/example/data' }, { placement: 'tables_and_figures' }, { artifacts: [] },
    { artifacts: [...bls.artifacts, bls.artifacts[0]] }]) {
    assert.throws(() => validateSourceCredits(provenance(source(extra)), 'finding', markdown));
  }
});

test('credits the exact source union of mixed result and replay investigations, including partial records', () => {
  const mixedPaths = ['notes/mixed.md', 'notes/mixed.csv'];
  const replayOnlyPaths = ['notes/replay-only.md', 'notes/replay-only.csv'];
  const ids = ['agency/replay', 'agency/result'];
  const pathsBySource = {
    'agency/replay': ['index.md', ...mixedPaths, ...replayOnlyPaths],
    'agency/result': ['index.md', 'data/regression-fit.csv', 'data/regression-estimates.csv', ...mixedPaths],
  };
  const sources = ids.map((source_id) => source({ source_id,
    artifacts: pathsBySource[source_id].map((path) => ({ id: path, path })) }));
  const replayHash = 'c'.repeat(64);
  const decisions = [
    { path: 'results/regression_fit.parquet', sources: { 'agency/result': { aggregate: 'allowed', row_level: 'allowed' } } },
    { path: 'results/regression_estimates.parquet', sources: { 'agency/result': { aggregate: 'allowed', row_level: 'allowed' } } },
    { path: 'inputs/replay.csv', sources: { 'agency/replay': { aggregate: 'allowed', row_level: 'allowed' } } },
    { path: 'inputs/replay-only.csv', sources: { 'agency/replay': { aggregate: 'allowed', row_level: 'allowed' } } },
  ];
  decisions[0].source_credits = { schema_version: 'source-credits/1', status: 'partial', sources, warnings: ['agency/replay has no version or vintage', 'agency/result has no version or vintage'] };
  const data = {
    artifacts: [
      { path: 'data/regression-fit.csv', source_table: 'results/regression_fit.parquet' },
      { path: 'data/regression-estimates.csv', source_table: 'results/regression_estimates.parquet' },
    ],
    asset_sha256: Object.fromEntries(['index.md', 'data/regression-fit.csv', 'data/regression-estimates.csv', ...mixedPaths, ...replayOnlyPaths].map((path) => [path, 'a'.repeat(64)])),
    permission_decisions: decisions,
    backing_notes: [
      { path: mixedPaths[0], assets: [mixedPaths[1]], investigation_records: [
        { results: [{ table: 'regression_fit' }], replay_inputs: [{ reference: 'inputs/replay.csv', sha256: replayHash }] },
        { results: [{ table: 'regression_estimates' }], replay_inputs: [] },
      ] },
      { path: replayOnlyPaths[0], assets: [replayOnlyPaths[1]], investigation_records: [
        { results: [], replay_inputs: [{ reference: 'inputs/replay-only.csv', sha256: 'd'.repeat(64) }] },
      ] },
    ],
  };
  const visible = `## Dataset credits\n\n${sources.map((item) => `### ${item.source_id}\n\n${item.credit}\n\nCredit type: ${item.credit_type}.\nPlacement: ${item.placement}`).join('\n\n')}`;
  assert.doesNotThrow(() => validateSourceCredits(data, 'finding', visible));

  const missingCsv = structuredClone(data);
  missingCsv.permission_decisions[0].source_credits.sources[0].artifacts = pathsBySource['agency/replay']
    .filter((path) => path !== 'notes/replay-only.csv').map((path) => ({ id: path, path }));
  assert.throws(() => validateSourceCredits(missingCsv, 'finding', visible), /artifact mappings do not match/);
  const wrongSource = structuredClone(data);
  wrongSource.permission_decisions[0].source_credits.sources[1].artifacts.push({ id: replayOnlyPaths[0], path: replayOnlyPaths[0] });
  assert.throws(() => validateSourceCredits(wrongSource, 'finding', visible), /artifact mappings do not match/);
  const duplicateDecision = structuredClone(data);
  duplicateDecision.permission_decisions.push(structuredClone(duplicateDecision.permission_decisions[2]));
  assert.throws(() => validateSourceCredits(duplicateDecision, 'finding', visible), /duplicate permission decisions/);
  const conflictingHash = structuredClone(data);
  conflictingHash.backing_notes[0].investigation_records[1].replay_inputs = [{ reference: 'inputs/replay.csv', sha256: 'e'.repeat(64) }];
  assert.throws(() => validateSourceCredits(conflictingHash, 'finding', visible), /conflicting.*hash|conflicting.*replay/i);
  const unknownTable = structuredClone(data);
  unknownTable.backing_notes[0].investigation_records[1].results = [{ table: 'unknown_table' }];
  assert.throws(() => validateSourceCredits(unknownTable, 'finding', visible), /unknown.*result table/);
});

test('rejects unrelated or duplicate note mappings and missing result or replay decisions', () => {
  const item = source({ artifacts: [
    { id: 'index.md', path: 'index.md' }, { id: 'data/table.csv', path: 'data/table.csv' },
    { id: 'notes/n.md', path: 'notes/n.md' }, { id: 'notes/n.csv', path: 'notes/n.csv' },
  ] });
  const makeData = () => {
    const data = structuredClone(provenance(item));
    data.permission_decisions[0].path = 'results/regression_fit.parquet';
    data.artifacts[0].source_table = 'results/regression_fit.parquet';
    data.backing_notes = [{ path: 'notes/n.md', assets: ['notes/n.csv'], investigation_records: [
      { results: [{ table: 'regression_fit' }], replay_inputs: [{ reference: 'inputs/replay.csv', sha256: 'f'.repeat(64) }] },
    ] }];
    data.permission_decisions.push({ path: 'inputs/replay.csv', sources: { 'agency/data': { aggregate: 'allowed', row_level: 'allowed' } } });
    data.asset_sha256['notes/n.md'] = 'c'.repeat(64);
    data.asset_sha256['notes/n.csv'] = 'd'.repeat(64);
    return data;
  };
  const visible = markdown;
  const data = makeData();
  assert.doesNotThrow(() => validateSourceCredits(data, 'finding', visible));
  const unrelated = makeData();
  unrelated.permission_decisions[0].source_credits.sources[0].artifacts.push({ id: 'unrelated.csv', path: 'unrelated.csv' });
  unrelated.asset_sha256['unrelated.csv'] = 'e'.repeat(64);
  assert.throws(() => validateSourceCredits(unrelated, 'finding', visible), /artifact mappings do not match/);
  const duplicatedNote = makeData();
  duplicatedNote.permission_decisions[0].source_credits.sources[0].artifacts.push({ id: 'notes/n.md', path: 'notes/n.md' });
  assert.throws(() => validateSourceCredits(duplicatedNote, 'finding', visible), /duplicate artifact mapping/);
  const missingReplay = makeData();
  missingReplay.permission_decisions.pop();
  assert.throws(() => validateSourceCredits(missingReplay, 'finding', visible), /permission decision/);
  const missingResult = makeData();
  missingResult.permission_decisions[1].source_credits = missingResult.permission_decisions[0].source_credits;
  delete missingResult.permission_decisions[0].source_credits;
  missingResult.permission_decisions.shift();
  assert.throws(() => validateSourceCredits(missingResult, 'finding', visible), /permission decision|artifact mappings do not match/);
});

test('keeps distinct credit records while deduplicating identical records across findings', () => {
  const a = { slug: 'one', title: 'One', credits: { sources: [source()] } };
  const b = { slug: 'two', title: 'Two', credits: { sources: [source()] } };
  const c = { slug: 'three', title: 'Three', credits: { sources: [source({ version: '2025' })] } };
  const index = collectSourceCreditIndex([a, b, c]);
  assert.equal(index.length, 2);
  assert.deepEqual(index.find((item) => item.version === undefined).findings.map((item) => item.slug), ['one', 'two']);
});

test('strips only the final embedded credit section from narrative markdown', async () => {
  const { stripEmbeddedCreditSection } = await import('../scripts/lib/source-credits.mjs');
  assert.equal(stripEmbeddedCreditSection('Body\n\n## Dataset credits\n\nCredit.'), 'Body');
});
