import { validatePublicUrl } from './public-download.mjs';

const placements = new Set(['source_list', 'download_metadata', 'all_public_outputs', 'tables_and_figures']);
const zoriSourceIds = new Set(['zori', 'zillow/zori']);
const zoriCredit = 'ZORI Data Provided by Zillow Group';
const zoriUseNotice = 'Withhold original or reconstructable ZORI observations. Independent summaries, model results and figures require Zillow attribution.';
// Mirror HHP-Lab's RESULT_TABLE_PATHS. A replay reference already names a bundle path.
const resultTablePaths = new Map([
  ['regression_estimates', 'results/regression_estimates.parquet'],
  ['regression_fit', 'results/regression_fit.parquet'],
  ['descriptive_stats', 'results/descriptive_stats.parquet'],
  ['correlations', 'results/correlations.parquet'],
  ['lagged_associations', 'results/lagged_associations.parquet'],
]);
const digestPattern = /^[a-f0-9]{64}$/;
const publicFields = new Set(['source_id', 'title', 'producer', 'distributor', 'version', 'vintage', 'access_date',
  'credit', 'credit_type', 'modification_notice', 'placement', 'source_url', 'doi', 'license_url',
  'license_name', 'license_version', 'license_status', 'permission_assumption', 'use_notice']);

function checkPublicText(text, slug) {
  if (typeof text !== 'string' || !text.trim() ||
      /[\x00-\x1f]|(?:^|\s)(?:~\/|\/(?:home|Users|tmp|private|mnt|var)\/|[a-z]:\\)|file:\/|(?:token|password|secret|api[_-]?key)\s*=/i.test(text)) {
    fail(slug, 'invalid or private credit metadata');
  }
  for (const match of text.matchAll(/https?:\/\/[^\s<>]+/gi)) checkUrl(match[0], slug, 'embedded link');
}

function checkUrl(value, slug, field) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || /[\s\\]/.test(value) ||
        [...url.searchParams.keys()].some(key => /token|sig(nature)?$|credential|secret|password|api[_-]?key|auth/i.test(key))) {
      throw new Error();
    }
    // Old public source catalogs include HTTP citations. Never fetch these links.
    url.protocol = 'https:';
    validatePublicUrl(url);
  } catch {
    fail(slug, 'unsafe ' + field);
  }
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fail(slug, message) {
  throw new Error(`[${slug}] source credits: ${message}`);
}

export function validateSourceCredits(provenance, slug, markdown) {
  const decisions = provenance?.permission_decisions;
  if (!Array.isArray(decisions)) fail(slug, 'permission_decisions must be an array');
  const groups = decisions.map((decision) => decision?.source_credits).filter((item) => item !== undefined);
  if (groups.length === 0) fail(slug, 'missing source-credits/1 record. Regenerate the finding with current HHP-Lab from verified inputs.');
  if (groups.length !== 1) fail(slug, 'expected exactly one source_credits record');
  const credits = groups[0];
  if (record(credits) && Object.keys(credits).some(key => !['schema_version', 'status', 'sources', 'warnings'].includes(key))) {
    fail(slug, 'unsupported public credit field');
  }
  if (!record(credits) || credits.schema_version !== 'source-credits/1' || !['complete', 'partial'].includes(credits.status) || !Array.isArray(credits.sources) || !Array.isArray(credits.warnings)) {
    fail(slug, 'invalid source-credits/1 record');
  }
  const artifacts = new Map((provenance.artifacts ?? []).map((item) => [item.path, item]));
  const decisionsByPath = new Map();
  const expected = new Map();
  const add = (id, path) => {
    if (!expected.has(id)) expected.set(id, new Set());
    expected.get(id).add(path);
  };
  for (const decision of decisions) {
    if (!record(decision) || typeof decision.path !== 'string' || !decision.path.trim()) {
      fail(slug, 'malformed permission decision path');
    }
    if (decisionsByPath.has(decision.path)) fail(slug, `duplicate permission decisions for ${decision.path}`);
    decisionsByPath.set(decision.path, decision);
    if (!record(decision.sources)) fail(slug, 'permission decision sources must be an object');
    if (decision.source_uses !== undefined && (!Array.isArray(decision.source_uses) ||
        decision.source_uses.some(use => !record(use) || !Object.hasOwn(decision.sources, use.source_id) ||
          Object.keys(use).length !== 5 || use.action !== 'allow' || typeof use.assumed !== 'boolean' ||
          (!zoriSourceIds.has(use.source_id) && use.assumed !== true) ||
          !['aggregates', 'model_outputs', 'narrative_figures'].includes(use.use) ||
          typeof use.policy_version !== 'string' || !use.policy_version.trim()))) {
      fail(slug, 'invalid public source use');
    }
    for (const sourceId of Object.keys(decision.sources)) {
      add(sourceId, 'index.md');
      for (const artifact of provenance.artifacts ?? []) if (artifact.source_table === decision.path) add(sourceId, artifact.path);
    }
  }
  const backingNotes = provenance.backing_notes ?? [];
  if (!Array.isArray(backingNotes)) fail(slug, 'backing_notes must be an array');
  const noteOutputPaths = new Set();
  const replayDigests = new Map();
  for (const note of backingNotes) {
    if (!record(note) || typeof note.path !== 'string' || !note.path.trim() || !Array.isArray(note.assets) ||
        !note.assets.every(path => typeof path === 'string' && path.trim()) || !Array.isArray(note.investigation_records)) {
      fail(slug, 'malformed Backing Note paths or investigations');
    }
    const outputs = [note.path, ...note.assets];
    for (const path of outputs) {
      if (noteOutputPaths.has(path)) fail(slug, `duplicate Backing Note output path ${path}`);
      noteOutputPaths.add(path);
    }
    const inputPaths = new Set();
    for (const investigation of note.investigation_records) {
      if (!record(investigation) || !Array.isArray(investigation.results ?? []) || !Array.isArray(investigation.replay_inputs ?? [])) {
        fail(slug, 'malformed Backing Note investigation inputs');
      }
      for (const result of investigation.results ?? []) {
        if (!record(result) || typeof result.table !== 'string' || !result.table.trim()) fail(slug, 'malformed Backing Note result reference');
        const resultPath = resultTablePaths.get(result.table);
        if (!resultPath) fail(slug, `unknown Backing Note result table: ${result.table}`);
        inputPaths.add(resultPath);
      }
      for (const replay of investigation.replay_inputs ?? []) {
        if (!record(replay) || typeof replay.reference !== 'string' || !replay.reference.trim() ||
            typeof replay.sha256 !== 'string' || !digestPattern.test(replay.sha256)) {
          fail(slug, 'malformed Backing Note replay reference or digest');
        }
        const priorDigest = replayDigests.get(replay.reference);
        if (priorDigest && priorDigest !== replay.sha256) fail(slug, `conflicting replay input hashes for ${replay.reference}`);
        replayDigests.set(replay.reference, replay.sha256);
        inputPaths.add(replay.reference);
      }
    }
    for (const inputPath of inputPaths) {
      const decision = decisionsByPath.get(inputPath);
      if (!decision) fail(slug, `Backing Note input lacks a permission decision: ${inputPath}`);
      if (!Object.keys(decision.sources).length) fail(slug, `Backing Note input has no contributing sources: ${inputPath}`);
      for (const sourceId of Object.keys(decision.sources)) {
        for (const output of outputs) add(sourceId, output);
      }
    }
  }
  const embedded = embeddedCreditSection(markdown);
  if (!embedded) fail(slug, 'embedded Dataset credits section is missing');
  const blocks = embedded.replaceAll('\r\n', '\n').split(/^### /m).slice(1);
  if (!expected.size || credits.sources.length !== expected.size) fail(slug, 'credit source set differs from contributing sources');
  const warnings = new Set(credits.warnings);
  const seen = new Set();
  for (const [i, source] of credits.sources.entries()) {
    if (!record(source) || typeof source.source_id !== 'string' || !source.source_id.trim()) fail(slug, `sources[${i}] has no source_id`);
    if (seen.has(source.source_id)) fail(slug, `duplicate source_id ${source.source_id}`);
    seen.add(source.source_id);
    if (!expected.has(source.source_id)) fail(slug, 'unmapped credit source');
    for (const field of ['source_url', 'license_url', 'doi']) {
      if (source[field] !== undefined) checkUrl(source[field], slug, field);
    }
    for (const [field, value] of Object.entries(source)) {
      if (field === 'artifacts' || field === 'redistribution') continue;
      if (!publicFields.has(field)) fail(slug, 'unsupported public credit field');
      checkPublicText(value, slug);
    }
    const statuses = decisions.flatMap(decision => {
      const terms = decision.sources[source.source_id];
      return terms ? [terms.aggregate, terms.row_level] : [];
    });
    const license = ['restricted', 'conditional', 'unknown', 'allowed'].find(status => statuses.includes(status));
    if (!license || source.license_status !== license ||
        (license === 'unknown') !== Boolean(source.permission_assumption)) {
      fail(slug, 'credit conflicts with source terms or permission assumption');
    }
    for (const field of ['title', 'producer', 'source_url', 'license_name', 'license_url']) {
      if (!source[field]) warnings.add(source.source_id + ' is missing ' + field);
    }
    if (typeof source.credit !== 'string' || !source.credit.trim()) fail(slug, `${source.source_id} has no credit text`);
    if (!['required', 'requested', 'courtesy'].includes(source.credit_type)) fail(slug, `${source.source_id} has invalid credit_type`);
    if (source.placement !== undefined && !placements.has(source.placement)) fail(slug, `${source.source_id} has invalid placement`);
    if (source.credit_type === 'required' && !['source_list', 'download_metadata'].includes(source.placement)) {
      fail(slug, 'unsupported required credit placement');
    }
    if (zoriSourceIds.has(source.source_id) &&
        (source.license_status !== 'restricted' || source.credit !== zoriCredit ||
         source.credit_type !== 'required' || source.placement !== 'source_list' ||
         source.use_notice !== zoriUseNotice ||
         !record(source.redistribution) || Object.keys(source.redistribution).length !== 2 ||
         source.redistribution.row_level !== 'restricted' || source.redistribution.aggregate !== 'allowed' ||
         source.permission_assumption !== undefined)) {
      fail(slug, 'invalid reviewed ZORI attribution or scoped terms');
    }
    if (!Array.isArray(source.artifacts)) fail(slug, `${source.source_id} artifacts must be an array`);
    const refs = new Set();
    if (!source.version && !source.vintage) warnings.add(source.source_id + ' has no version or vintage');
    for (const ref of source.artifacts) {
      if (!record(ref) || Object.keys(ref).length !== 2) fail(slug, 'invalid artifact mapping fields');
      if (!record(ref) || typeof ref.id !== 'string' || typeof ref.path !== 'string' || !ref.id.trim() || !ref.path.trim()) fail(slug, `${source.source_id} has an invalid artifact mapping`);
      if (ref.id !== ref.path) fail(slug, `${source.source_id} artifact mapping id must equal path`);
      if (refs.has(ref.path)) fail(slug, `${source.source_id} has a duplicate artifact mapping`);
      refs.add(ref.path);
      if (!artifacts.has(ref.path) && !Object.hasOwn(provenance.asset_sha256 ?? {}, ref.path)) fail(slug, `${source.source_id} maps to undeclared artifact ${ref.path}`);
    }
    const lines = blocks[i]?.split('\n') ?? [];
    for (const decision of decisions) {
      const id = source.source_id;
      const terms = decision.sources[id];
      if (!terms) continue;
      const uses = (decision.source_uses ?? []).filter(use => use.source_id === id);
      if (zoriSourceIds.has(id)) {
        if (terms.row_level !== 'restricted' || terms.aggregate !== 'allowed' ||
            !uses.length || uses.some(use => use.assumed !== false ||
              !['aggregates', 'model_outputs', 'narrative_figures'].includes(use.use)) ||
            decision.assumed_sources?.includes(id) ||
            /^(panels|samples|derived)\//.test(decision.path) || !lines.includes(source.use_notice)) {
          fail(slug, 'inconsistent ZORI use or missing notice');
        }
      } else if (source.redistribution !== undefined || source.use_notice !== undefined || uses.length ||
          (terms.row_level === 'restricted' && terms.aggregate === 'unknown')) {
        if (!record(source.redistribution) || Object.keys(source.redistribution).length !== 2 ||
            terms.row_level !== 'restricted' || terms.aggregate !== 'unknown' ||
            source.redistribution.row_level !== terms.row_level ||
            source.redistribution.aggregate !== terms.aggregate ||
            !uses.length || !decision.assumed_sources?.includes(id) ||
            /^(panels|samples|derived)\//.test(decision.path) ||
            !source.use_notice || !lines.includes(source.use_notice)) {
          fail(slug, 'inconsistent scoped permission or missing use notice');
        }
      }
    }
    if (lines[0] !== (source.title ?? source.source_id) || lines[2] !== source.credit ||
        !lines.includes('Credit type: ' + source.credit_type + '.')) fail(slug, 'missing or altered embedded credit');
    for (const [field, label] of [['modification_notice', 'Modification notice'], ['placement', 'Placement'],
      ['permission_assumption', 'Permission assumption'], ['source_url', 'Dataset'], ['doi', 'DOI'],
      ['version', 'Version'], ['vintage', 'Vintage'], ['access_date', 'Accessed']]) {
      if (source[field] && !lines.includes(label + ': ' + source[field])) fail(slug, 'missing or altered ' + label.toLowerCase());
    }
    const licenses = lines.filter(line => line.startsWith('License: '));
    const label = [source.license_name || 'Terms', source.license_version].filter(Boolean).join(' ');
    if (source.license_name || source.license_url) {
      if (licenses.length !== 1 || licenses[0] !== 'License: ' + [label, source.license_url].filter(Boolean).join(' — ')) {
        fail(slug, 'missing or altered license');
      }
    } else if (licenses.length) fail(slug, 'unexpected license');
    const want = expected.get(source.source_id) ?? new Set();
    if (zoriSourceIds.has(source.source_id) && [...refs].some(path => /^(panels|samples|derived)\//.test(path))) {
      fail(slug, 'ZORI credit maps to a row-level download');
    }
    if (JSON.stringify([...refs].sort()) !== JSON.stringify([...want].sort())) fail(slug, `${source.source_id} artifact mappings do not match all contributing page, artifact, and Backing Note paths`);
  }
  for (const sourceId of expected.keys()) if (!seen.has(sourceId)) fail(slug, `contributing source ${sourceId} is missing from source credits`);
  if (blocks.length !== seen.size || /^## /m.test(embedded.slice(3))) fail(slug, 'unexpected section after Dataset credits');
  for (const warning of warnings) checkPublicText(warning, slug);
  return { ...credits, warnings: [...warnings] };
}

export function embeddedCreditSection(markdown) {
  const match = /^## Dataset credits\s*$/m.exec(markdown);
  return match ? markdown.slice(match.index) : '';
}

export function stripEmbeddedCreditSection(markdown) {
  const match = /^## Dataset credits\s*$/m.exec(markdown);
  return match ? markdown.slice(0, match.index).trimEnd() : markdown;
}

export function collectSourceCreditIndex(records) {
  const index = new Map();
  for (const { slug, title, credits } of records) for (const source of credits?.sources ?? []) {
    const { artifacts, ...identity } = source;
    const key = JSON.stringify(identity, [...Object.keys(identity), 'row_level', 'aggregate'].sort());
    const entry = index.get(key) ?? { ...source, findings: [] };
    if (!entry.findings.some((finding) => finding.slug === slug)) entry.findings.push({ slug, title, artifacts: source.artifacts });
    index.set(key, entry);
  }
  return [...index.values()].sort((a, b) => a.source_id.localeCompare(b.source_id) || JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
