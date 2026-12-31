import { createHash } from 'node:crypto';
import { parseAllDocuments } from 'yaml';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const digestPattern = /^[a-f0-9]{64}$/;
const attachmentPathPattern = /^backing-notes\/([a-z0-9]+(?:-[a-z0-9]+)*)\/assets\/([A-Za-z0-9][A-Za-z0-9._-]*)$/;
const relativePattern = /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9._/-]+$/;
// Results bundles name their sample tables after an analysis and variant.
const samplePattern = /^samples\/[A-Za-z0-9_][A-Za-z0-9_-]*@[A-Za-z0-9_][A-Za-z0-9_-]*\.parquet$/;

function fail(slug, message) {
  throw new Error(`[${slug}] ${message}`);
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function parseYamlNote(bytes, slug, path) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { fail(slug, `${path} is not UTF-8`); }
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) fail(slug, `${path} has invalid YAML frontmatter`);
  const docs = parseAllDocuments(match[1], { version: '1.2', uniqueKeys: true });
  if (docs.length !== 1 || docs[0].errors.length || docs[0].warnings.length) fail(slug, `${path} has invalid YAML frontmatter`);
  try {
    return { metadata: docs[0].toJS({ mapAsMap: false }), body: text.slice(match[0].length) };
  } catch { fail(slug, `${path} has invalid YAML frontmatter`); }
}

function requireString(value, slug, label) {
  if (typeof value !== 'string' || !value.trim()) fail(slug, `${label} must be a non-empty string`);
}

function validateInvestigation(item, investigation) {
  const slug = item.slug;
  requireString(investigation?.id, slug, 'investigation id');
  requireString(investigation?.method, slug, 'investigation method');
  if (!slugPattern.test(investigation.id)) fail(slug, 'invalid investigation id');
  if (!Number.isSafeInteger(investigation.revision) || investigation.revision < 1) fail(slug, 'investigation revision must be positive');
  if (investigation.kind === 'preliminary') {
    if (Object.keys(investigation).length !== 4 || /[\p{C}\p{Zl}\p{Zp}]/u.test(investigation.method)) {
      fail(slug, 'preliminary investigation requires only its identity, kind and printable method');
    }
    return `${investigation.id}@${investigation.revision}`;
  }
  if ('kind' in investigation) fail(slug, 'unsupported investigation kind');
  if (!investigation.software || typeof investigation.software !== 'object' || Array.isArray(investigation.software)
    || !Object.keys(investigation.software).length || Object.entries(investigation.software).some(([k, v]) => !k.trim() || typeof v !== 'string' || !v.trim())) {
    fail(slug, 'investigation software must map names to non-empty versions');
  }
  if (!Array.isArray(investigation.replay_inputs) || !investigation.replay_inputs.length) fail(slug, 'investigation requires replay inputs');
  for (const replay of investigation.replay_inputs) {
    const path = replay?.reference;
    if (typeof path !== 'string' || !(relativePattern.test(path) || samplePattern.test(path))
      || !digestPattern.test(replay?.sha256 ?? '')) fail(slug, 'investigation replay input has an invalid path or digest');
  }
  if (!Array.isArray(investigation.results) || !Array.isArray(investigation.evidence)
    || (!investigation.results.length && !investigation.evidence.length)) fail(slug, 'investigation requires results or evidence');
  for (const result of investigation.results) {
    for (const field of ['recipe_id', 'run_id', 'finding', 'variant', 'table']) requireString(result?.[field], slug, `result ${field}`);
    for (const field of ['manifest_sha256', 'data_sha256']) if (!digestPattern.test(result?.[field] ?? '')) fail(slug, `result ${field} must be a SHA-256 digest`);
    if (!result.row_selector || typeof result.row_selector !== 'object' || Array.isArray(result.row_selector) || !Object.keys(result.row_selector).length) fail(slug, 'result row_selector must be a non-empty object');
  }
  for (const evidence of investigation.evidence) {
    if (!relativePattern.test(evidence?.path ?? '') || !digestPattern.test(evidence?.sha256 ?? '') || evidence.permission !== 'public') fail(slug, 'investigation evidence must be a public relative attachment with a SHA-256 digest');
  }
  return `${investigation.id}@${investigation.revision}`;
}

/** Select verified public attachments from HHP-Lab backing note records. */
export function verifiedBackingNoteAssets(item) {
  const shouldStage = item.frontmatter.status === 'active' && item.frontmatter.distribution_status !== 'private'
    && item.provenance.bundle?.distribution_status !== 'private';
  const records = item.provenance.backing_notes ?? [];
  if (!Array.isArray(records)) fail(item.slug, 'provenance backing_notes must be an array');

  const selected = [];
  const seenPaths = new Set();
  const shared = new Map();
  const revisions = new Map();
  const noteIds = new Set();
  const referenced = new Set();
  const cited = new Set((item.frontmatter.findings ?? []).map((finding) => finding.id));
  const sourceFiles = item.provenance.source_files ?? {};
  for (const record of records) {
    if (!record || !cited.has(record.finding) || !slugPattern.test(record.note_id ?? '')
      || noteIds.has(record.note_id) || !Number.isSafeInteger(record.revision) || record.revision < 1
      || record.path !== `backing-notes/${record.note_id}/r${record.revision}.md`
      || seenPaths.has(record.path) || !Array.isArray(record.assets) || !Array.isArray(record.investigations)
      || !Array.isArray(record.investigation_records) || !record.investigation_records.length) {
      fail(item.slug, 'provenance contains an invalid backing note record');
    }
    seenPaths.add(record.path);
    noteIds.add(record.note_id);
    const noteBytes = item.verifiedFiles.get(record.path);
    const noteDigest = createHash('sha256').update(noteBytes ?? Buffer.alloc(0)).digest('hex');
    if (!noteBytes || item.provenance.asset_sha256[record.path] !== noteDigest || record.sha256 !== noteDigest) fail(item.slug, `backing note digest mismatch: ${record.path}`);
    const metadataPath = record.path.replace(/\.md$/, '.json');
    const metadataBytes = item.verifiedFiles.get(metadataPath);
    if (!metadataBytes || item.provenance.asset_sha256[metadataPath] !== createHash('sha256').update(metadataBytes).digest('hex')
      || metadataBytes.toString('utf8') !== canonical(record)) fail(item.slug, `backing note canonical metadata mismatch: ${metadataPath}`);
    const parts = record.path.split('/');
    if (parts.length !== 3 || parts[0] !== 'backing-notes' || parts[1] !== record.note_id || parts[2] !== `r${record.revision}.md`) fail(item.slug, 'backing note path does not match its revision pin');
    const { metadata: noteMetadata, body } = parseYamlNote(noteBytes, item.slug, record.path);
    if (noteMetadata?.schema !== 'hhp-backing-notes/v1' || noteMetadata.finding !== record.note_id
      || noteMetadata.revision !== record.revision || canonical(noteMetadata.investigations ?? []) !== canonical(record.investigations)) {
      fail(item.slug, `backing note frontmatter differs from its pinned identity: ${record.path}`);
    }
    const pinned = record.investigation_records.map((investigation) => validateInvestigation(item, investigation));
    if (new Set(pinned).size !== pinned.length || canonical(pinned) !== canonical(record.investigations)) fail(item.slug, 'pinned investigation records differ from note references');
    for (const investigation of record.investigation_records) {
      const ref = `${investigation.id}@${investigation.revision}`;
      if (revisions.has(investigation.id) && revisions.get(investigation.id) !== investigation.revision) {
        fail(item.slug, `conflicting investigation revisions for ${investigation.id}`);
      }
      revisions.set(investigation.id, investigation.revision);
      if (shared.has(ref) && canonical(shared.get(ref)) !== canonical(investigation)) fail(item.slug, `conflicting shared investigation record: ${ref}`);
      shared.set(ref, investigation);
      if (investigation.kind === 'preliminary') {
        if (!body.trim()) fail(item.slug, 'preliminary investigation requires an authored account');
        if (pinned.length !== 1 || record.assets.length) fail(item.slug, 'preliminary investigation must stand alone without assets');
        continue;
      }
      for (const result of investigation.results) {
        if (!cited.has(result.finding)) fail(item.slug, `backing note result ${ref} refers to an uncited finding`);
        for (const field of ['run_id', 'recipe_id', 'manifest_sha256']) {
          if (result[field] !== item.provenance.bundle?.[field]) fail(item.slug, `backing note result ${ref} refers to a different bundle`);
        }
      }
    }
    for (const path of record.assets) {
      const match = attachmentPathPattern.exec(path);
      if (!match || match[1] !== record.note_id || seenPaths.has(path)) {
        fail(item.slug, `provenance contains an invalid or repeated backing note attachment path: ${path}`);
      }
      const expected = item.provenance.asset_sha256[path];
      const bytes = item.verifiedFiles.get(path);
      if (!digestPattern.test(expected ?? '') || !bytes) {
        fail(item.slug, `verified backing note attachment is missing: ${path}`);
      }
      const actual = createHash('sha256').update(bytes).digest('hex');
      if (actual !== expected) fail(item.slug, `source changed after verification: ${path}`);
      seenPaths.add(path);
      referenced.add(path);
      if (shouldStage) selected.push({ path: `backing-notes/${record.note_id}/assets/${match[2]}`, bytes });
    }
    referenced.add(record.path);
    referenced.add(metadataPath);
    for (const investigation of record.investigation_records) {
      for (const evidence of investigation.evidence ?? []) {
        const sourceRef = `publications/${item.slug}/${evidence.path}`;
        const target = `backing-notes/${record.note_id}/assets/${evidence.path.split('/').at(-1)}`;
        if (sourceFiles[sourceRef] !== evidence.sha256 || !record.assets.includes(target)
          || item.provenance.asset_sha256[target] !== evidence.sha256) fail(item.slug, 'investigation evidence is not a verified public attachment');
      }
    }
  }
  const inventoryNotes = Object.keys(item.provenance.asset_sha256).filter((path) => path.startsWith('backing-notes/'));
  if (inventoryNotes.length !== referenced.size || inventoryNotes.some((path) => !referenced.has(path))) fail(item.slug, 'backing note assets are orphaned or missing');
  return selected;
}
