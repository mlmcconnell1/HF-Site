import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = path.join(repoRoot, 'fixtures', 'findings');
const anchorDate = '2026-11-29';

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function timestamp(date, hour = '18:00:00') {
  return `${date}T${hour}Z`;
}

function yamlString(value) {
  return JSON.stringify(value);
}

function lockYaml(lock) {
  const components = lock.components?.length
    ? `\n  components:\n${lock.components.map((component) => `    - ${yamlString(component)}`).join('\n')}`
    : '';
  return `lock_status:\n  status: ${lock.status}${components}`;
}

function variantYaml(variant) {
  return [
    `      - id: ${yamlString(variant.id)}`,
    `        description: ${yamlString(variant.description)}`,
    `        evaluation_status: ${yamlString(variant.evaluation_status)}`,
    `        verdict: ${variant.verdict === null ? 'null' : variant.verdict}`,
    `        agrees: ${variant.agrees === null ? 'null' : variant.agrees}`,
    `        unavailable_reason: ${variant.unavailable_reason === null ? 'null' : yamlString(variant.unavailable_reason)}`,
  ].join('\n');
}

function yamlFrontmatter(fixture) {
  const finding = fixture.finding;
  const history = fixture.history.map((entry) => {
    if (fixture.status === 'retracted') {
      return [
        `  - published_at: '${entry.published_at}'`,
        `    status: ${entry.status}`,
        ...(entry.change_note ? [`    change_note: ${yamlString(entry.change_note)}`] : []),
      ].join('\n');
    }
    return [
      `  - published_at: '${entry.published_at}'`,
      `    run_id: ${entry.run_id}`,
      `    manifest_sha256: ${entry.manifest_sha256}`,
      `    headline_verdict: ${entry.headline_verdict}`,
      `    ${lockYaml(entry.lock_status).replaceAll('\n', '\n    ')}`,
      `    status: ${entry.status}`,
      `    change_note: ${entry.change_note === null ? 'null' : yamlString(entry.change_note)}`,
    ].join('\n');
  }).join('\n');

  if (fixture.status === 'retracted') {
    return [
      '---',
      'publication_format_version: 1',
      `slug: ${fixture.slug}`,
      `title: ${yamlString(fixture.title)}`,
      `question: ${yamlString(fixture.question)}`,
      'headline_verdict: null',
      'status: retracted',
      `retraction_note: ${yamlString(fixture.retractionNote)}`,
      `change_note: ${yamlString(fixture.changeNote)}`,
      `published_at: '${fixture.publishedAt}'`,
      'history:',
      history,
      '---',
      '',
      fixture.body,
      '',
    ].join('\n');
  }

  return [
    '---',
    'publication_format_version: 1',
    `slug: ${fixture.slug}`,
    `title: ${yamlString(fixture.title)}`,
    `question: ${yamlString(fixture.question)}`,
    `headline_verdict: ${fixture.headlineVerdict}`,
    `base_verdict: ${fixture.baseVerdict}`,
    `robustness_status: ${fixture.robustnessStatus}`,
    `headline_text: ${yamlString(fixture.headlineText)}`,
    `status: ${fixture.status}`,
    `superseded_by: ${fixture.supersededBy === null ? 'null' : fixture.supersededBy}`,
    `change_note: ${fixture.changeNote === null ? 'null' : yamlString(fixture.changeNote)}`,
    `tags: [synthetic, ${fixture.tag}]`,
    `geographies: ${yamlString('Synthetic example regions')}`,
    `published_at: '${fixture.publishedAt}'`,
    lockYaml(fixture.lockStatus),
    'provenance_tier: recipe_bundle',
    `reproducibility: ${fixture.reproducibility}`,
    `execution_status: ${fixture.executionStatus}`,
    `diagnostics_status: ${fixture.diagnosticsStatus}`,
    `findings_status: ${fixture.findingsStatus}`,
    `distribution_status: ${fixture.distributionStatus}`,
    'findings:',
    `  - id: ${finding.id}`,
    `    claim: ${yamlString(finding.claim)}`,
    `    base_verdict: ${fixture.baseVerdict}`,
    `    compatible_with: ${finding.compatible_with === null ? 'null' : `[${finding.compatible_with.join(', ')}]`}`,
    ...(finding.variants.length ? [`    variants:\n${finding.variants.map(variantYaml).join('\n')}`] : []),
    'limitations:',
    '  - "Synthetic fixture for site preview only; not a result about real communities."',
    'history:',
    history,
    '---',
    '',
    fixture.body,
    '',
  ].join('\n');
}

function escapeXml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function svgAsset(fixture) {
  const { estimate, low, high, unit } = fixture.figure;
  const title = `Synthetic estimate ${estimate} ${unit}, 95% interval ${low} to ${high}.`;
  const desc = `${fixture.finding.claim} Synthetic illustration only. Estimate ${estimate}; interval from ${low} to ${high}.`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" role="img" aria-labelledby="title desc">\n  <title id="title">${escapeXml(title)}</title>\n  <desc id="desc">${escapeXml(desc)}</desc>\n  <line x1="320" y1="34" x2="320" y2="142" stroke="#687386" stroke-width="2" />\n  <line x1="${fixture.figure.xLow}" y1="88" x2="${fixture.figure.xHigh}" y2="88" stroke="#245c73" stroke-width="6" />\n  <circle cx="${fixture.figure.xEstimate}" cy="88" r="9" fill="#245c73" />\n  <text x="320" y="166" text-anchor="middle" font-family="sans-serif" font-size="14">Synthetic estimate scale</text>\n</svg>\n`;
}

function csvAsset(fixture) {
  return [
    'analysis,variant,term,estimate,se,ci_level,ci_low,ci_high,units',
    `fit,base,synthetic_measure,${fixture.figure.estimate},${fixture.figure.se},0.95,${fixture.figure.low},${fixture.figure.high},synthetic units`,
    '',
  ].join('\n');
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function variantsCsvAsset(fixture) {
  const rows = ['finding_id,variant,status,verdict,agrees,reason'];
  for (const variant of fixture.finding.variants) {
    rows.push([
      fixture.finding.id,
      variant.id,
      variant.evaluation_status,
      variant.verdict ?? '',
      variant.agrees === null ? '' : variant.agrees,
      variant.unavailable_reason ?? '',
    ].map(csvCell).join(','));
  }
  return `${rows.join('\n')}\n`;
}

function bodyFor(fixture) {
  const { estimate, low, high } = fixture.figure;
  const caption = `Synthetic estimate ${estimate}; 95% interval ${low} to ${high}.`;
  const reference = fixture.referenceSentence ? `\n\n${fixture.referenceSentence}` : '';
  const variantTable = fixture.finding.variants.length
    ? `\n\n**Variant comparison**\n\n| Check | Description | Status | Verdict | Agrees with base | Reason |\n| --- | --- | --- | --- | --- | --- |\n${fixture.finding.variants.map((variant) => `| ${variant.id} | ${variant.description} | ${variant.evaluation_status} | ${variant.verdict ?? 'not evaluated'} | ${variant.agrees === null ? '—' : variant.agrees ? 'yes' : 'no'} | ${variant.unavailable_reason ?? ''} |`).join('\n')}`
    : '';
  const referenceDisplay = fixture.finding.compatible_with?.length ? ` Compatible reference values: ${fixture.finding.compatible_with.join(', ')}.` : '';
  const bundleDigest = fixture.bundle.manifest_sha256;
  const narrative = [
    `This synthetic illustration asks: ${fixture.question}`,
    '',
    '## What this doesn\'t mean',
    '',
    'It does not describe actual people, places, services, or research findings.',
    '',
    '## How sure are we?',
    '',
    `${fixture.sureSentence}${reference}${referenceDisplay}`,
    '',
    `![${caption}](<figures/${fixture.svgName}>)`,
    '',
    '## For researchers',
    '',
    `### ${fixture.finding.id}`,
    '',
    fixture.finding.claim,
    '',
    '**Synthetic estimate**',
    '',
    '| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
    `| fit | base | synthetic_measure | ${estimate} | ${fixture.figure.se} | 95% | ${low} | ${high} | synthetic units |`,
    variantTable,
    '',
    '## Model fit',
    '',
    '| Analysis | Variant | n | Clusters | R² | Within R² |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
    '| fit | base | 120 | 20 | 0.42 | 0.30 |',
    '',
    `[Download the synthetic preview bundle](<${fixture.bundle.public_url}>) (SHA-256 \`${bundleDigest}\`).`,
  ].join('\n');
  if (fixture.status === 'superseded') {
    return `This finding was [superseded](../${fixture.supersededBy}/).\n\n${narrative}`;
  }
  return narrative;
}

const common = {
  question: 'In simulated data, did adding shelter beds change unsheltered counts?',
  tag: 'illustration',
  status: 'active',
  supersededBy: null,
  changeNote: null,
  lockStatus: { status: 'matched', components: [] },
  reproducibility: 'pass',
  executionStatus: 'complete',
  diagnosticsStatus: 'pass',
  findingsStatus: 'all_evaluated',
  distributionStatus: 'full',
  finding: {
    id: 'synthetic-effect',
    claim: 'The synthetic input is associated with a change in the synthetic outcome.',
    compatible_with: null,
    variants: [],
  },
  figure: { estimate: '-0.40', se: '0.10', low: '-0.60', high: '-0.20', unit: 'synthetic units', xEstimate: 240, xLow: 180, xHigh: 300 },
  sureSentence: 'These synthetic values are supplied only to exercise the preview layout.',
  referenceSentence: null,
};

function makeFixture(slug, fields = {}) {
  const fixture = {
    ...common,
    ...fields,
    slug,
    title: `Synthetic fixture: ${fields.titleText ?? slug.replaceAll('-', ' ')}`,
    publishedAt: timestamp(anchorDate),
    runId: `synthetic-${slug}-run-001`,
    svgName: `${slug}-estimates.svg`,
    csvName: `${slug}-estimates.csv`,
    coefficientsName: `${slug}-coefficients.csv`,
    fitName: `${slug}-fit.csv`,
    variantsName: `${slug}-variants.csv`,
  };
  fixture.headlineText = fixture.headlineText ?? fixture.sureSentence;
  fixture.bundle = {
    recipe_id: `synthetic-${slug}-recipe`,
    run_id: fixture.runId,
    manifest_sha256: sha256(`manifest:${slug}`),
    public_url: `https://example.org/synthetic-bundles/${slug}`,
    doi: null,
    bundle_format_version: '1.1',
    created_at: timestamp(anchorDate, '17:00:00'),
    spec_hash: sha256(`spec:${slug}`),
    component_hashes: { findings: sha256(`findings:${slug}`) },
    lock_status: fixture.lockStatus,
    execution_status: fixture.executionStatus,
    diagnostics_status: fixture.diagnosticsStatus,
    findings_status: fixture.findingsStatus,
    distribution_status: fixture.distributionStatus,
  };
  fixture.body = bodyFor(fixture);
  return fixture;
}

const fixtures = [
  makeFixture('fixture-supports', {
    titleText: 'a synthetic estimate that supports a claim',
    headlineVerdict: 'supports_claim', baseVerdict: 'supports_claim', robustnessStatus: 'robust',
    headlineText: 'The synthetic evidence supports this.', sureSentence: 'The synthetic estimate falls within the example support range.',
  }),
  makeFixture('fixture-ruled-out', {
    titleText: 'a synthetic estimate within an example equivalence margin',
    question: 'In simulated data, did longer drop-in hours change shelter admissions?',
    headlineVerdict: 'no_meaningful_effect', baseVerdict: 'no_meaningful_effect', robustnessStatus: 'robust',
    headlineText: 'The synthetic range lies within the example equivalence margin.',
    sureSentence: 'The synthetic estimate lies inside the illustrative equivalence margin.',
    figure: { estimate: '0.02', se: '0.08', low: '-0.14', high: '0.18', unit: 'synthetic units', xEstimate: 326, xLow: 278, xHigh: 374 },
  }),
  makeFixture('fixture-inconclusive', {
    titleText: 'an inconclusive synthetic estimate with a declared reference',
    question: 'In a simulation, did more outreach change shelter referrals?',
    headlineVerdict: 'inconclusive', baseVerdict: 'inconclusive', robustnessStatus: 'uninformative',
    headlineText: 'The simulation leaves both directions open. The 95% interval runs from a decrease of 0.29 to an increase of 0.19 synthetic units.',
    sureSentence: 'The synthetic interval includes the declared example reference.',
    finding: { ...common.finding, compatible_with: [0] },
    figure: { estimate: '-0.05', se: '0.12', low: '-0.29', high: '0.19', unit: 'synthetic units', xEstimate: 305, xLow: 233, xHigh: 377 },
  }),
  makeFixture('fixture-inconclusive-no-refs', {
    titleText: 'an inconclusive synthetic estimate with no declared references',
    question: 'How did simulated outreach visits vary with transit access?',
    headlineVerdict: 'inconclusive', baseVerdict: 'inconclusive', robustnessStatus: 'uninformative',
    headlineText: 'The synthetic data cannot settle this example.',
    sureSentence: 'The synthetic data cannot settle this example.', referenceSentence: 'No reference values were declared.',
    finding: { ...common.finding, compatible_with: [] },
    figure: { estimate: '0.10', se: '0.14', low: '-0.18', high: '0.38', unit: 'synthetic units', xEstimate: 350, xLow: 266, xHigh: 434 },
  }),
  makeFixture('fixture-inconclusive-outside', {
    titleText: 'an inconclusive synthetic estimate outside declared references',
    question: 'In a simulation, did earlier referrals change time to placement?',
    headlineVerdict: 'inconclusive', baseVerdict: 'inconclusive', robustnessStatus: 'uninformative',
    headlineText: 'The synthetic data cannot settle this example.',
    sureSentence: 'The synthetic interval does not include the declared reference values.',
    referenceSentence: 'The interval contains none of the declared reference values.',
    finding: { ...common.finding, compatible_with: [] },
    figure: { estimate: '0.55', se: '0.12', low: '0.31', high: '0.79', unit: 'synthetic units', xEstimate: 485, xLow: 413, xHigh: 557 },
  }),
  makeFixture('fixture-mixed', {
    titleText: 'a synthetic estimate with mixed robustness checks',
    question: 'In simulated data, did flexible intake hours change shelter use?',
    headlineVerdict: 'mixed', baseVerdict: 'supports_claim', robustnessStatus: 'fragile',
    headlineText: 'The synthetic base result is sensitive to an alternative check.',
    sureSentence: 'The synthetic base estimate supports the example claim, while one alternative check differs.',
    finding: { ...common.finding, variants: [{ id: 'synthetic-alternative', description: 'Uses a synthetic alternative specification.', evaluation_status: 'evaluated', verdict: 'no_meaningful_effect', agrees: false, unavailable_reason: null }] },
  }),
  makeFixture('fixture-unavailable-check', {
    titleText: 'a synthetic finding with an unavailable check',
    question: 'In a simulation, did weekend outreach reach more households?',
    headlineVerdict: 'supports_claim', baseVerdict: 'supports_claim', robustnessStatus: 'incomplete',
    headlineText: 'The synthetic base result supports the example claim; one check was unavailable.',
    sureSentence: 'The synthetic base estimate supports the example claim. One alternative could not be evaluated.',
    finding: { ...common.finding, variants: [{ id: 'synthetic-unavailable', description: 'Attempts a synthetic alternative specification.', evaluation_status: 'not_evaluated', verdict: null, agrees: null, unavailable_reason: 'The alternative analysis was not available.' }] },
  }),
  makeFixture('fixture-unlocked', {
    titleText: 'an unlocked synthetic recipe with partial reproducibility',
    question: 'In simulated data, did a new intake process change the wait for shelter?',
    headlineVerdict: 'supports_claim', baseVerdict: 'supports_claim', robustnessStatus: 'robust',
    headlineText: 'The synthetic evidence supports this example.', sureSentence: 'The synthetic estimate supports the example claim; the recipe was unlocked.',
    lockStatus: { status: 'unlocked', components: [] }, reproducibility: 'partial',
    executionStatus: 'partial', diagnosticsStatus: 'incomplete', findingsStatus: 'all_evaluated', distributionStatus: 'full',
  }),
  makeFixture('fixture-superseded', {
    titleText: 'a superseded synthetic release',
    headlineVerdict: 'no_meaningful_effect', baseVerdict: 'no_meaningful_effect', robustnessStatus: 'robust',
    headlineText: 'The synthetic range lies within the example equivalence margin.',
    sureSentence: 'This synthetic release has been replaced by a later synthetic preview.',
    status: 'superseded', supersededBy: 'fixture-supports',
    changeNote: 'A revised synthetic example replaces this preview package.',
    history: [
      { published_at: timestamp(anchorDate, '18:00:00'), run_id: 'synthetic-fixture-superseded-run-001', manifest_sha256: sha256('manifest:fixture-superseded'), headline_verdict: 'no_meaningful_effect', lock_status: { status: 'matched', components: [] }, status: 'active', change_note: null },
      { published_at: timestamp(anchorDate, '18:30:00'), run_id: 'synthetic-fixture-superseded-run-001', manifest_sha256: sha256('manifest:fixture-superseded'), headline_verdict: 'no_meaningful_effect', lock_status: { status: 'matched', components: [] }, status: 'superseded', change_note: 'A revised synthetic example replaces this preview package.' },
    ],
  }),
  makeFixture('fixture-verdict-change', {
    titleText: 'a synthetic verdict change with recent release history',
    question: 'In a simulation, did faster referrals lead to earlier shelter intake?',
    headlineVerdict: 'supports_claim', baseVerdict: 'supports_claim', robustnessStatus: 'robust',
    headlineText: 'The latest synthetic release supports the example claim.',
    sureSentence: 'The latest synthetic release supports the example claim; an earlier synthetic release was inconclusive.',
  }),
];

const tombstone = {
  slug: 'fixture-retracted',
  title: 'Synthetic fixture: a retracted synthetic preview',
  question: 'In a simulated district, did a referral hotline change wait times?',
  status: 'retracted',
  headlineVerdict: null,
  publishedAt: timestamp(anchorDate, '20:00:00'),
  retractionNote: 'Distribution permission for this synthetic preview was withdrawn.',
  changeNote: 'The synthetic preview was withdrawn for fixture lifecycle coverage.',
  history: [
    { published_at: timestamp(anchorDate, '18:00:00'), status: 'active' },
    { published_at: timestamp(anchorDate, '20:00:00'), status: 'retracted', change_note: 'The synthetic preview was withdrawn for fixture lifecycle coverage.' },
  ],
  body: 'Distribution permission for this synthetic fixture was withdrawn.',
};

function artifactRows(fixture) {
  const paths = {
    svg: `figures/${fixture.svgName}`,
    estimates: `data/${fixture.csvName}`,
    coefficients: `data/${fixture.coefficientsName}`,
    fit: `data/${fixture.fitName}`,
    variants: `data/${fixture.variantsName}`,
  };
  const rowFilter = { finding_id: fixture.finding.id, result_keys: ['fit@base'], base_terms: ['synthetic_measure'] };
  return [
    { path: paths.estimates, source_table: 'results/regression_estimates.parquet', row_filter: rowFilter, strict_disposition: 'included' },
    { path: paths.svg, csv_path: paths.estimates, source_table: 'results/regression_estimates.parquet', row_filter: rowFilter, strict_disposition: 'included' },
    { path: paths.coefficients, source_table: 'results/regression_estimates.parquet', row_filter: { table: 'estimate', result_keys: ['fit@base'], terms: ['synthetic_measure'], base_terms: ['synthetic_measure'] }, strict_disposition: 'included' },
    { path: paths.fit, source_table: 'results/regression_fit.parquet', row_filter: { table: 'fit', result_keys: ['fit@base'] }, strict_disposition: 'included' },
    { path: paths.variants, source_table: 'findings.json', row_filter: { table: 'variant', finding_ids: [fixture.finding.id] }, strict_disposition: 'included' },
  ];
}

function provenance(fixture, assets) {
  const paths = Object.keys(assets);
  return {
    publication_format_version: 1,
    bundle: fixture.bundle,
    publish_tool_version: 'synthetic-fixture-generator/1.0.0',
    published_at: fixture.publishedAt,
    source_files: {
      [`publications/${fixture.slug}/publication.yaml`]: sha256(`source-publication:${fixture.slug}`),
      [`publications/${fixture.slug}/narrative.md`]: sha256(`source-narrative:${fixture.slug}`),
    },
    placeholders: [],
    result_values: [
      { address: `results/regression_estimates.parquet?analysis=fit&variant=base&term=synthetic_measure`, raw_value: { analysis: 'fit', variant: 'base', result_key: 'fit@base', term: 'synthetic_measure', estimate: Number(fixture.figure.estimate), ci_lo: Number(fixture.figure.low), ci_hi: Number(fixture.figure.high), ci_level: 0.95, units: 'synthetic units' } },
      { address: `findings.json#finding=${fixture.finding.id}`, raw_value: { verdict: fixture.baseVerdict, compatible_with: fixture.finding.compatible_with } },
    ],
    artifacts: artifactRows(fixture),
    permission_decisions: [...new Set(artifactRows(fixture).map((row) => row.source_table))].sort().map((path) => ({
      path,
      strict_disposition: 'included',
      parents: [path],
      sources: {
        'synthetic/example': {
          row_level: 'unknown',
          aggregate: 'allowed',
          terms_origin: 'catalog',
          evidence: [{ url: 'https://example.org/synthetic-source-terms', reviewed_on: '2026-11-01', scope: 'Synthetic illustration values only; no real source data or findings are included.' }],
        },
      },
    })),
    reproducibility: { status: fixture.reproducibility, reasons: fixture.reproducibility === 'partial' ? ['Synthetic fixture intentionally represents partial reproducibility.'] : [] },
    asset_sha256: Object.fromEntries(paths.map((assetPath) => [assetPath, sha256(assets[assetPath])])),
  };
}

function tombstoneFrontmatter() {
  return yamlFrontmatter(tombstone);
}

function indexEntry(fixture, replacementStatus = null, supersedes = []) {
  return {
    slug: fixture.slug,
    title: fixture.title,
    question: fixture.question,
    headline_verdict: fixture.headlineVerdict,
    status: fixture.status,
    tags: fixture.status === 'retracted' ? [] : ['synthetic', fixture.tag],
    published_at: fixture.publishedAt,
    superseded_by: fixture.status === 'superseded' ? fixture.supersededBy : null,
    replacement_status: replacementStatus,
    supersedes,
  };
}

function assertFixtureOnly(target) {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(`${fixtureRoot}${path.sep}`)) throw new Error(`Refusing to write outside fixtures/findings: ${resolved}`);
}

function addBackingNote(fixture, assets) {
  const noteId = 'referral-timing';
  const base = `backing-notes/${noteId}`;
  const markdown = `---
schema: hhp-backing-notes/v1
finding: referral-timing
revision: 2
investigations: [referral-model@1]
---
## Comparing referral times

We compared intake timing in a simulated sample. The interval describes uncertainty in the fitted association.

| Estimate | Lower 95% limit | Upper 95% limit |
| ---: | ---: | ---: |
| −0.40 | −0.60 | −0.20 |

![Interval for the simulated referral estimate, entirely below zero](assets/interval.svg)

[Download the estimate and limits](assets/estimate.csv)

## Limitations

The simulation cannot establish what happens to real households.

## Replay

Compare the base fit for synthetic_measure with the estimate table. Record any discrepancy in the estimate or either endpoint.
`;
  const files = { 'interval.svg': svgAsset(fixture), 'estimate.csv': csvAsset(fixture) };
  const evidence = Object.entries(files).map(([name, bytes]) => {
    assets[`${base}/assets/${name}`] = bytes;
    return { path: `notes/${name}`, permission: 'public', sha256: sha256(bytes) };
  });
  const { recipe_id, run_id, manifest_sha256 } = fixture.bundle;
  const note = {
    assets: Object.keys(files).map(name => `${base}/assets/${name}`),
    finding: fixture.finding.id,
    investigation_records: [{
      evidence, id: 'referral-model', method: 'Synthetic referral timing regression',
      replay_inputs: [{ reference: 'inputs/panel.csv', sha256: sha256('synthetic-panel') }],
      results: [{
        data_sha256: sha256('synthetic-result-row'), finding: fixture.finding.id, manifest_sha256, recipe_id,
        row_selector: { analysis: 'fit', term: 'synthetic_measure', variant: 'base' },
        run_id, table: 'results/regression_estimates.parquet', variant: 'base',
      }],
      revision: 1, software: { simulator: '1.0' },
    }],
    investigations: ['referral-model@1'], note_id: noteId, path: `${base}/r2.md`, revision: 2, sha256: sha256(markdown),
  };
  assets[note.path] = markdown;
  // Match HHP-Lab canonical_bytes, including sorted nested keys and no trailing newline.
  assets[`${base}/r2.json`] = JSON.stringify(note, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  return note;
}

function addMixedBackingNotes(fixture, assets) {
  const sharedInvestigation = {
    id: 'annual-shelter-panel', method: 'Synthetic annual shelter panel comparison',
    evidence: [],
    replay_inputs: [{ reference: 'results/regression_fit.parquet', sha256: sha256('synthetic-annual-shelter-input') }],
    results: [{
      data_sha256: sha256('synthetic-annual-shelter-result'), finding: fixture.finding.id,
      manifest_sha256: fixture.bundle.manifest_sha256, recipe_id: fixture.bundle.recipe_id,
      row_selector: { analysis: 'fit', term: 'synthetic_measure', variant: 'base' },
      run_id: fixture.bundle.run_id, table: 'regression_estimates', variant: 'base',
    }],
    revision: 1, software: { simulator: '1.0' },
  };
  const specifications = [
    {
      noteId: 'annual-change', revision: 1, investigationRecords: [sharedInvestigation],
      heading: 'Did shelter use change across the annual panel?',
      paragraph: 'The base fit estimates a decrease in synthetic shelter use, with the interval below zero.',
      csv: true,
      tail: '\n\n[Download the annual estimates](assets/annual-estimates.csv)\n',
    },
    {
      noteId: 'annual-sensitivity', revision: 1, investigationRecords: [sharedInvestigation],
      heading: 'Does the annual estimate survive a sensitivity check?',
      paragraph: 'The alternative fit shows no meaningful effect, which makes the overall answer sensitive to specification.',
      csv: false,
      tail: '',
    },
    {
      noteId: 'turnstile-followup', revision: 1,
      heading: 'Could turnstiles confirm the change in shelter use?',
      paragraph: 'We dropped this check because the simulated shelters had no turnstile counts. It adds no evidence for or against the decrease.',
      investigationRecords: [{ kind: 'preliminary', id: 'turnstile-check', revision: 1, method: 'Review of follow-up data availability' }],
      csv: false,
      tail: '',
    },
  ];
  return specifications.map(({ noteId, revision, investigationRecords, heading, paragraph, csv, tail }) => {
    const base = `backing-notes/${noteId}`;
    const preliminary = investigationRecords[0].kind === 'preliminary';
    const investigations = investigationRecords.map(record => `${record.id}@${record.revision}`);
    const markdown = [
      '---', 'schema: hhp-backing-notes/v1', `finding: ${noteId}`, `revision: ${revision}`,
      `investigations: [${investigations.join(', ')}]`,
      ...(preliminary ? [`question: ${yamlString(heading)}`] : []), '---', '',
      `${preliminary ? '# ' : '## '}${heading}`, '', paragraph, tail,
    ].join('\n');
    const files = csv ? { 'annual-estimates.csv': csvAsset(fixture) } : {};
    for (const [name, bytes] of Object.entries(files)) {
      const assetPath = `${base}/assets/${name}`;
      assets[assetPath] = bytes;
    }
    const note = {
      assets: Object.keys(files).map(name => `${base}/assets/${name}`), finding: fixture.finding.id,
      investigation_records: investigationRecords, investigations,
      note_id: noteId, path: `${base}/r${revision}.md`, revision, sha256: sha256(markdown),
    };
    assets[note.path] = markdown;
    assets[`${base}/r${revision}.json`] = JSON.stringify(note, (_, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
    return note;
  });
}

async function writePackage(fixture) {
  const packageDir = path.join(fixtureRoot, fixture.slug);
  await mkdir(packageDir, { recursive: true });
  let index = fixture.status === 'retracted' ? tombstoneFrontmatter() : yamlFrontmatter(fixture);
  const credited = ['fixture-mixed', 'fixture-supports'].includes(fixture.slug);
  if (credited) index += `
## Dataset credits

Copyable credits for the datasets contributing to this finding.

### Synthetic observations

Example Research Group. Synthetic observations, 2026 edition.

Credit type: required.
Modification notice: Values grouped for illustration.
Placement: source_list
Dataset: https://example.org/synthetic-observations
Version: 2026
License: Synthetic terms — https://example.org/synthetic-source-terms
`;
  await writeFile(path.join(packageDir, 'index.md'), index, 'utf8');
  if (fixture.status === 'retracted') {
    const sidecar = { publication_format_version: 1, asset_sha256: { 'index.md': sha256(index) } };
    await writeFile(path.join(packageDir, 'provenance.json'), `${JSON.stringify(sidecar, null, 2)}\n`, 'utf8');
    return;
  }
  const assets = {
    [`figures/${fixture.svgName}`]: svgAsset(fixture),
    [`data/${fixture.csvName}`]: csvAsset(fixture),
    [`data/${fixture.coefficientsName}`]: csvAsset(fixture),
    [`data/${fixture.fitName}`]: 'analysis,variant,n,n_clusters,r2,r2_within\nfit,base,120,20,0.42,0.30\n',
    [`data/${fixture.variantsName}`]: variantsCsvAsset(fixture),
  };
  const notes = fixture.slug === 'fixture-verdict-change' ? [addBackingNote(fixture, assets)]
    : fixture.slug === 'fixture-mixed' ? addMixedBackingNotes(fixture, assets) : [];
  for (const [assetPath, contents] of Object.entries(assets)) {
    const target = path.join(packageDir, assetPath);
    assertFixtureOnly(target);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents, 'utf8');
  }
  const sidecar = provenance(fixture, { 'index.md': index, ...assets });
  if (credited) {
    for (const row of sidecar.permission_decisions) row.sources['synthetic/example'].row_level = 'allowed';
    const decision = sidecar.permission_decisions.find(row => row.path === 'findings.json');
    decision.assumed_sources = [];
    decision.source_credits = {
      schema_version: 'source-credits/1', status: 'complete', warnings: [],
      sources: [{
        source_id: 'synthetic/example', title: 'Synthetic observations', producer: 'Example Research Group',
        version: '2026', source_url: 'https://example.org/synthetic-observations',
        license_name: 'Synthetic terms', license_url: 'https://example.org/synthetic-source-terms',
        license_status: 'allowed', credit: 'Example Research Group. Synthetic observations, 2026 edition.',
        credit_type: 'required', modification_notice: 'Values grouped for illustration.', placement: 'source_list',
        artifacts: [...sidecar.artifacts.map(row => row.path), 'index.md',
          ...notes.filter(note => note.investigation_records.some(item => item.results?.length || item.replay_inputs?.length))
            .flatMap(note => [note.path, ...note.assets]),
        ].sort().map(path => ({ id: path, path })),
      }],
    };
  }
  if (notes.length) {
    sidecar.backing_notes = notes;
    for (const note of notes) {
      const source = note.note_id === 'referral-timing' ? 'referral' : note.note_id;
      sidecar.source_files[`publications/${fixture.slug}/notes/${source}.md`] = note.sha256;
      for (const investigation of note.investigation_records) {
        for (const file of investigation.evidence ?? []) {
          sidecar.source_files[`publications/${fixture.slug}/${file.path}`] = file.sha256;
        }
      }
    }
  }
  await writeFile(path.join(packageDir, 'provenance.json'), `${JSON.stringify(sidecar, null, 2)}\n`, 'utf8');
}

function parseAsOf(args) {
  const flagIndex = args.indexOf('--as-of');
  if (flagIndex === -1) return anchorDate;
  const candidate = args[flagIndex + 1];
  if (!candidate || !/^\d{4}-\d{2}-\d{2}$/.test(candidate) || Number.isNaN(Date.parse(`${candidate}T00:00:00Z`))) {
    throw new Error('--as-of requires a valid YYYY-MM-DD date');
  }
  return candidate;
}

function refreshRecentHistory(fixture, asOf) {
  const asOfDate = new Date(`${asOf}T00:00:00Z`);
  const priorDate = new Date(asOfDate);
  priorDate.setUTCDate(priorDate.getUTCDate() - 30);
  const format = (date) => date.toISOString().slice(0, 10);
  const priorRun = `${fixture.runId}-prior`;
  const priorDigest = sha256(`manifest:${fixture.slug}:prior`);
  fixture.publishedAt = timestamp(asOf);
  fixture.history = [
    { published_at: timestamp(format(priorDate)), run_id: priorRun, manifest_sha256: priorDigest, headline_verdict: 'inconclusive', lock_status: fixture.lockStatus, status: 'active', change_note: null },
    { published_at: timestamp(asOf), run_id: fixture.runId, manifest_sha256: fixture.bundle.manifest_sha256, headline_verdict: fixture.headlineVerdict, lock_status: fixture.lockStatus, status: 'active', change_note: 'A later synthetic release changed the example verdict.' },
  ];
  fixture.body = bodyFor(fixture);
}

async function main() {
  const onlyIndex = process.argv.indexOf('--only');
  const onlySlug = onlyIndex === -1 ? null : process.argv[onlyIndex + 1];
  if (onlyIndex !== -1 && (!onlySlug || !fixtures.some((fixture) => fixture.slug === onlySlug))) {
    throw new Error('--only requires a known fixture slug');
  }
  const asOf = parseAsOf(process.argv.slice(2));
  const recent = fixtures.find((fixture) => fixture.slug === 'fixture-verdict-change');
  refreshRecentHistory(recent, asOf);
  for (const fixture of fixtures.filter((item) => !onlySlug || item.slug === onlySlug)) {
    fixture.publishedAt ??= timestamp(anchorDate);
    fixture.history ??= [{ published_at: fixture.publishedAt, run_id: fixture.runId, manifest_sha256: fixture.bundle.manifest_sha256, headline_verdict: fixture.headlineVerdict, lock_status: fixture.lockStatus, status: fixture.status, change_note: fixture.changeNote }];
    if (fixture.slug === 'fixture-superseded') {
      fixture.history[0].published_at = timestamp(anchorDate);
      fixture.history[1].published_at = timestamp(anchorDate, '18:30:00');
      fixture.publishedAt = fixture.history[1].published_at;
    }
    fixture.body = bodyFor(fixture);
    await writePackage(fixture);
  }
  if (!onlySlug) await writePackage(tombstone);

  if (onlySlug) {
    console.log(`Generated synthetic fixture package ${onlySlug} (targeted output).`);
    return;
  }

  const entries = fixtures.map((fixture) => indexEntry(
    fixture,
    fixture.slug === 'fixture-superseded' ? 'active' : null,
    fixture.slug === 'fixture-supports' ? ['fixture-superseded'] : [],
  ));
  entries.push(indexEntry(tombstone));
  entries.sort((left, right) => left.slug.localeCompare(right.slug));
  const index = { publication_format_version: 1, findings: entries };
  const indexPath = path.join(fixtureRoot, 'findings-index.json');
  assertFixtureOnly(indexPath);
  await writeFile(indexPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
  console.log(`Generated ${entries.length} synthetic fixture packages (anchor ${anchorDate}; recent case as-of ${asOf}).`);
}

await main();
