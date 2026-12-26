import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';
import { SaxesParser } from 'saxes';
import { parseAllDocuments } from 'yaml';
import { resolveFindingsDirectory } from '../source-mode.mjs';
import { defaultVerdictSentences } from '../../src/lib/verdicts.ts';
import { verifiedBackingNoteAssets } from './backing-note-assets.mjs';
import { validateSourceCredits } from './source-credits.mjs';

const digestPattern = /^[a-f0-9]{64}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const allowedAssetPath = /^(?:figures\/[A-Za-z0-9][A-Za-z0-9._-]*\.svg|data\/[A-Za-z0-9][A-Za-z0-9._-]*\.csv)$/;
const allowedBackingNoteAssetPath = /^backing-notes\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:csv|svg|png|jpe?g|webp)|\/r[1-9][0-9]*\.(?:md|json))$/i;
const reservedProvenanceKeys = new Set([
  'publication_format_version', 'bundle', 'publish_tool_version', 'published_at',
  'source_files', 'placeholders', 'result_values', 'artifacts', 'permission_decisions',
  'reproducibility', 'asset_sha256',
  'backing_notes',
]);

function fail(slug, message) {
  throw new Error(`[${slug}] ${message}`);
}

function safePath(root, packagePath, slug, label) {
  if (typeof packagePath !== 'string' || !packagePath || isAbsolute(packagePath) || packagePath.includes('\\') || /[\u0000-\u001f\u007f]/.test(packagePath)) {
    fail(slug, `${label} must be a contained package-relative path`);
  }
  const parts = packagePath.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) fail(slug, `${label} contains an unsafe path: ${packagePath}`);
  const target = resolve(root, ...parts);
  const fromRoot = relative(resolve(root), target);
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) fail(slug, `${label} escapes its package: ${packagePath}`);
  return target;
}

async function rejectSymlinkAncestors(root, target, label, slug = 'build') {
  const base = resolve(root);
  const absolute = resolve(target);
  const fromBase = relative(base, absolute);
  if (fromBase === '..' || fromBase.startsWith(`..${sep}`) || isAbsolute(fromBase)) {
    fail(slug, `${label} escapes its trusted root`);
  }
  let current = base;
  for (const part of ['', ...fromBase.split(sep).filter(Boolean)]) {
    if (part) current = join(current, part);
    let info;
    try { info = await lstat(current); } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
    if (info.isSymbolicLink()) fail(slug, `${label} traverses a symlink at ${current}`);
  }
}

async function regularFile(path, slug, label) {
  let info;
  try { info = await lstat(path); } catch { fail(slug, `${label} is missing`); }
  if (!info.isFile() || info.isSymbolicLink()) fail(slug, `${label} must be a regular file, not a symlink`);
}

async function listFiles(directory, slug, directories = []) {
  const files = [];
  const walk = async (current, prefix = '') => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const name = entry.name;
      if (name === '.' || name === '..') fail(slug, 'contains an unsafe directory entry');
      const rel = prefix ? `${prefix}/${name}` : name;
      const absolute = join(current, name);
      const info = await lstat(absolute);
      if (info.isSymbolicLink()) fail(slug, `contains a symlink: ${rel}`);
      if (info.isDirectory()) {
        directories.push(rel);
        await walk(absolute, rel);
      }
      else if (info.isFile()) files.push(rel);
      else fail(slug, `contains a non-regular filesystem entry: ${rel}`);
    }
  };
  await walk(directory);
  return files.sort();
}

function exactKeys(object, keys, slug, label) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) fail(slug, `${label} must be an object`);
  const extras = Object.keys(object).filter((key) => !keys.has(key));
  if (extras.length) fail(slug, `${label} has unsupported field(s): ${extras.join(', ')}`);
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';
const XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/';
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';
const RDF_NAMESPACE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const metadataNamespaces = new Set([
  RDF_NAMESPACE,
  'http://purl.org/dc/elements/1.1/',
  'http://creativecommons.org/ns#',
]);
const allowedAttributeNamespaces = new Set(['', XML_NAMESPACE, XMLNS_NAMESPACE, XLINK_NAMESPACE]);
const activeSvgElements = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'animate', 'animatetransform', 'set']);

function safeFragment(value) {
  return /^#[A-Za-z_][A-Za-z0-9_.:-]*$/.test(value);
}

function checkCss(value, slug, packagePath) {
  if (value.includes('\\') || /@import|expression\s*\(|@keyframes|(?:^|;)\s*animation(?:-[\w-]+)?\s*:/i.test(value)) fail(slug, `${packagePath} contains unsafe CSS`);
  for (const match of value.matchAll(/url\s*\(\s*(?:["']([^"']+)["']|([^\s)]+))\s*\)/gi)) {
    const reference = match[1] ?? match[2];
    if (!safeFragment(reference)) fail(slug, `${packagePath} contains a non-fragment CSS reference: ${reference}`);
  }
}

function inspectSvg(bytes, slug, packagePath) {
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parser = new SaxesParser({ xmlns: true });
  const stack = [];
  let rootCount = 0;
  let title = null;
  let description = null;
  let textTarget = null;

  parser.on('error', (error) => { throw error; });
  parser.on('processinginstruction', () => fail(slug, `${packagePath} contains a disallowed processing instruction`));
  parser.on('doctype', () => fail(slug, `${packagePath} contains a disallowed document type declaration`));
  parser.on('cdata', () => fail(slug, `${packagePath} contains unsupported CDATA`));
  parser.on('opentag', (tag) => {
    const local = tag.local.toLowerCase();
    if (activeSvgElements.has(local) || local.startsWith('animate')) fail(slug, `${packagePath} contains disallowed active SVG element <${tag.name}>`);
    const metadataParent = stack[1];
    const inSvgMetadata = metadataParent?.uri === SVG_NAMESPACE && metadataParent.local === 'metadata';
    if (tag.uri !== SVG_NAMESPACE && !(inSvgMetadata && metadataNamespaces.has(tag.uri))) {
      fail(slug, `${packagePath} contains an unsupported namespace on <${tag.name}>`);
    }
    if (stack.length === 0) {
      rootCount += 1;
      if (rootCount !== 1 || local !== 'svg') fail(slug, `${packagePath} must have one SVG root element`);
    }
    const accessibleMetadata = tag.uri === SVG_NAMESPACE && stack.length === 1 && (local === 'title' || local === 'desc');
    if (tag.uri === SVG_NAMESPACE && (local === 'title' || local === 'desc') && stack.length !== 1) fail(slug, `${packagePath} <${tag.name}> metadata must be a direct child of <svg>`);
    if (accessibleMetadata && local === 'title' && title !== null) fail(slug, `${packagePath} has more than one <title>`);
    if (accessibleMetadata && local === 'desc' && description !== null) fail(slug, `${packagePath} has more than one <desc>`);
    if (textTarget) fail(slug, `${packagePath} metadata elements must contain text only`);

    for (const attribute of Object.values(tag.attributes)) {
      const attributeLocal = (attribute.local ?? attribute.name).toLowerCase();
      const rdfIdentifier = inSvgMetadata && metadataNamespaces.has(tag.uri)
        && attribute.uri === RDF_NAMESPACE && attributeLocal === 'resource';
      if (!allowedAttributeNamespaces.has(attribute.uri ?? '') && !rdfIdentifier) fail(slug, `${packagePath} uses an unsupported attribute namespace on ${attribute.name}`);
      if (/^on[a-z]/i.test(attributeLocal)) fail(slug, `${packagePath} contains event-handler attribute ${attribute.name}`);
      if (attribute.uri === XML_NAMESPACE && attributeLocal === 'base') fail(slug, `${packagePath} may not set xml:base`);
      if (rdfIdentifier && /^https?:\/\/[^\s]+$/.test(attribute.value)) continue;
      if (['href', 'src', 'resource'].includes(attributeLocal)) {
        if (!safeFragment(attribute.value)) fail(slug, `${packagePath} contains a non-fragment SVG reference: ${attribute.value}`);
      }
      checkCss(attribute.value, slug, packagePath);
    }

    stack.push(tag);
    if (accessibleMetadata) {
      textTarget = { local, depth: stack.length, value: '' };
      if (local === 'title') title = textTarget;
      else description = textTarget;
    }
  });
  parser.on('text', (value) => {
    if (textTarget && stack.length === textTarget.depth) textTarget.value += value;
    if (stack.at(-1)?.local.toLowerCase() === 'style') checkCss(value, slug, packagePath);
  });
  parser.on('closetag', (tag) => {
    if (textTarget?.depth === stack.length && textTarget.local === tag.local.toLowerCase()) textTarget = null;
    stack.pop();
  });

  try { parser.write(xml).close(); } catch (error) { fail(slug, `${packagePath} is malformed XML: ${error.message}`); }
  const { version, encoding } = parser.xmlDecl;
  if ((version && !['1.0', '1.1'].includes(version)) || (encoding && encoding.toUpperCase() !== 'UTF-8')) {
    fail(slug, `${packagePath} has an unsupported XML declaration`);
  }
  if (rootCount !== 1 || stack.length !== 0) fail(slug, `${packagePath} is incomplete SVG XML`);
  const metadata = { title: title?.value.trim() ?? '', description: description?.value.trim() ?? '' };
  if (!metadata.title || !metadata.description) fail(slug, `${packagePath} must include non-empty <title> and <desc> metadata`);
  return metadata;
}

function parseFrontmatter(text, slug) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) fail(slug, 'index.md is missing YAML frontmatter');
  const match = /^(?:---\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) fail(slug, 'index.md has an unterminated YAML frontmatter block');
  const documents = parseAllDocuments(match[1], { version: '1.2', uniqueKeys: true });
  if (documents.length !== 1 || documents[0].errors.length > 0 || documents[0].warnings.length > 0) {
    const details = documents.flatMap((document) => [...document.errors, ...document.warnings]).map((error) => error.message).join('; ');
    fail(slug, `index.md has invalid YAML frontmatter${details ? `: ${details}` : ''}`);
  }
  let values;
  try { values = documents[0].toJS({ mapAsMap: false }); } catch (error) { fail(slug, `index.md frontmatter cannot be decoded: ${error.message}`); }
  if (!values || typeof values !== 'object' || Array.isArray(values)) fail(slug, 'index.md frontmatter must be a YAML object');
  if (values.slug !== slug) fail(slug, `frontmatter slug is ${JSON.stringify(values.slug)}, expected package directory slug`);
  if (!['active', 'superseded', 'retracted'].includes(values.status)) fail(slug, 'frontmatter status must be active, superseded, or retracted');
  if (values.status === 'superseded' && (typeof values.superseded_by !== 'string' || !slugPattern.test(values.superseded_by) || values.superseded_by === slug)) fail(slug, 'superseded frontmatter requires a distinct canonical superseded_by slug');
  if (values.status !== 'superseded' && values.superseded_by != null) fail(slug, `${values.status} frontmatter may not declare superseded_by`);
  const findings = values.status === 'retracted' ? [] : values.findings;
  if (!Array.isArray(findings) || findings.some((finding) => typeof finding?.id !== 'string')) {
    fail(slug, 'frontmatter findings must be a list of records with string IDs');
  }
  const citedFindingIds = findings.map((finding) => finding.id);
  return { values, body: text.slice(match[0].length), citedFindingIds };
}

function reviewedTerms(evidence) {
  if (typeof evidence?.scope !== 'string' || !evidence.scope.trim()) return false;
  const date = evidence.reviewed_on;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return false;
  if (typeof evidence.url !== 'string' || /\s/.test(evidence.url) || !URL.canParse(evidence.url)) return false;
  const url = new URL(evidence.url);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
}

// HHP-Lab publish._permission_decision keys aggregate exports by their input table.
function verifyArtifactTerms(slug, artifact, decisions) {
  const label = `${artifact.path} from ${artifact.source_table}`;
  const matches = decisions.filter((decision) => decision?.path === artifact.source_table);
  if (matches.length !== 1) fail(slug, `${label} requires exactly one permission decision`);
  const [decision] = matches;
  if (decision.strict_disposition !== 'included' || !Array.isArray(decision.parents)
    || !decision.parents.length || decision.parents.some((parent) => typeof parent !== 'string' || !parent.trim())) {
    fail(slug, `${label} lacks an included permission decision with parent paths`);
  }
  const { sources } = decision;
  if (!sources || typeof sources !== 'object' || Array.isArray(sources) || !Object.keys(sources).length) {
    fail(slug, `${label} lacks source permissions`);
  }
  const assumptions = decision.assumed_sources === undefined ? [] : decision.assumed_sources;
  if (!Array.isArray(assumptions) || new Set(assumptions).size !== assumptions.length ||
      assumptions.some(id => typeof id !== 'string' || !Object.hasOwn(sources, id))) {
    fail(slug, `${label} has invalid assumption lineage`);
  }
  const scope = /^(panels|samples)\//.test(decision.path) ? 'row_level' : 'aggregate';
  for (const [source, terms] of Object.entries(sources)) {
    const assumed = assumptions.includes(source);
    const identified = source.trim() === source && source.length > 0 &&
      !/^(?:unknown(?:$|[-:/])|unresolved|unmapped)/i.test(source);
    const evidence = terms?.evidence;
    const validEvidence = Array.isArray(evidence) && evidence.every(reviewedTerms);
    const knownOrigin = ['registry', 'catalog'].includes(terms?.terms_origin);
    const permitted = assumed
      ? terms?.[scope] === 'unknown' && (knownOrigin || terms.terms_origin === 'default_unknown') &&
        validEvidence
      : terms?.[scope] === 'allowed' && knownOrigin && validEvidence && evidence.length > 0;
    if (!identified || !permitted || !['allowed', 'restricted', 'unknown'].includes(terms?.row_level)) {
      fail(slug, `${label} lacks reviewed ${scope} permission for source ${source || '(unnamed)'}`);
    }
  }
}

function validateProvenance(provenance, slug, actualFiles) {
  if (provenance?.publication_format_version !== 1) fail(slug, 'provenance publication_format_version must equal 1');
  if (!provenance.asset_sha256 || typeof provenance.asset_sha256 !== 'object' || Array.isArray(provenance.asset_sha256)) fail(slug, 'provenance asset_sha256 must be an object');
  const retracted = actualFiles.status === 'retracted';
  if (retracted) {
    exactKeys(provenance, new Set(['publication_format_version', 'asset_sha256']), slug, 'tombstone provenance');
    const tombstoneFiles = ['index.md', 'provenance.json'];
    if (JSON.stringify([...actualFiles.files].sort()) !== JSON.stringify(tombstoneFiles)) {
      fail(slug, 'retracted package may contain exactly index.md and provenance.json');
    }
    if (actualFiles.directories.length > 0) fail(slug, 'retracted package may not contain asset directories');
    if (JSON.stringify(Object.keys(provenance.asset_sha256).sort()) !== JSON.stringify(['index.md'])) {
      fail(slug, 'retracted provenance asset_sha256 may contain only index.md');
    }
  } else {
    exactKeys(provenance, reservedProvenanceKeys, slug, 'provenance');
    if (typeof provenance.publish_tool_version !== 'string' || !provenance.publish_tool_version.trim()) fail(slug, 'provenance publish_tool_version is required');
    if (!provenance.bundle || typeof provenance.bundle !== 'object' || Array.isArray(provenance.bundle)) fail(slug, 'provenance bundle identity is required');
    if (!Array.isArray(provenance.artifacts)) fail(slug, 'provenance artifacts must be an array');
    exactKeys(provenance.bundle, new Set(['recipe_id', 'run_id', 'manifest_sha256', 'public_url', 'doi', 'bundle_format_version', 'created_at', 'spec_hash', 'component_hashes', 'lock_status', 'execution_status', 'diagnostics_status', 'findings_status', 'distribution_status']), slug, 'provenance.bundle');
    for (const field of ['recipe_id', 'run_id', 'bundle_format_version', 'created_at', 'execution_status', 'diagnostics_status', 'findings_status', 'distribution_status']) {
      if (typeof provenance.bundle[field] !== 'string' || !provenance.bundle[field].trim()) fail(slug, `provenance.bundle.${field} is required`);
    }
    for (const field of ['manifest_sha256', 'spec_hash']) if (!digestPattern.test(provenance.bundle[field] ?? '')) fail(slug, `provenance.bundle.${field} must be a lowercase SHA-256 digest`);
    if (provenance.bundle.doi !== null && typeof provenance.bundle.doi !== 'string') fail(slug, 'provenance.bundle.doi must be a string or null');
    for (const field of ['public_url']) {
      let url;
      try { url = new URL(provenance.bundle[field]); } catch { fail(slug, `provenance.bundle.${field} must be an absolute URL`); }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') fail(slug, `provenance.bundle.${field} must use HTTP or HTTPS`);
    }
    if (!provenance.bundle.component_hashes || typeof provenance.bundle.component_hashes !== 'object' || Array.isArray(provenance.bundle.component_hashes) || Object.values(provenance.bundle.component_hashes).some((value) => !digestPattern.test(value))) fail(slug, 'provenance.bundle.component_hashes must map names to SHA-256 digests');
    if (!provenance.bundle.lock_status || !['matched', 'modified', 'unlocked'].includes(provenance.bundle.lock_status.status)) fail(slug, 'provenance.bundle.lock_status has an invalid status');
    exactKeys(provenance.bundle.lock_status, new Set(['status', 'components']), slug, 'provenance.bundle.lock_status');
    if (provenance.bundle.lock_status.components !== undefined && (!Array.isArray(provenance.bundle.lock_status.components) || provenance.bundle.lock_status.components.some((item) => typeof item !== 'string'))) fail(slug, 'provenance.bundle.lock_status.components must be a string array when present');
    if (!provenance.source_files || typeof provenance.source_files !== 'object' || Array.isArray(provenance.source_files) || Object.values(provenance.source_files).some((value) => !digestPattern.test(value))) fail(slug, 'provenance.source_files must map source paths to SHA-256 digests');
    if (!Array.isArray(provenance.placeholders) || !Array.isArray(provenance.result_values) || !Array.isArray(provenance.permission_decisions)) fail(slug, 'provenance placeholders, result_values, and permission_decisions must be arrays');
    if (!provenance.reproducibility || typeof provenance.reproducibility !== 'object' || !['pass', 'partial', 'fail', 'not_run'].includes(provenance.reproducibility.status) || !Array.isArray(provenance.reproducibility.reasons)) fail(slug, 'provenance.reproducibility has an invalid status or reasons list');
    exactKeys(provenance.reproducibility, new Set(['status', 'reasons']), slug, 'provenance.reproducibility');
  }
  const declared = Object.keys(provenance.asset_sha256).sort();
  if (!declared.includes('index.md')) fail(slug, 'asset_sha256 must include index.md');
  for (const path of declared) {
    if (path !== 'index.md' && !allowedAssetPath.test(path) && !allowedBackingNoteAssetPath.test(path)) fail(slug, `asset_sha256 contains an unsupported artifact path: ${path}`);
    if (!digestPattern.test(provenance.asset_sha256[path])) fail(slug, `asset_sha256.${path} must be a lowercase SHA-256 digest`);
  }
  const expected = ['index.md', 'provenance.json', ...declared.filter((path) => path !== 'index.md')].sort();
  if (JSON.stringify(expected) !== JSON.stringify(actualFiles.files)) {
    const missing = expected.filter((path) => !actualFiles.files.includes(path));
    const unlisted = actualFiles.files.filter((path) => !expected.includes(path));
    fail(slug, `package file set mismatch${missing.length ? `; missing: ${missing.join(', ')}` : ''}${unlisted.length ? `; unlisted: ${unlisted.join(', ')}` : ''}`);
  }
  const expectedDirectories = [...new Set(declared.filter((path) => path !== 'index.md').flatMap((path) => {
    const parts = path.split('/');
    return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
  }))].sort();
  if (JSON.stringify([...actualFiles.directories].sort()) !== JSON.stringify(expectedDirectories)) {
    const extra = actualFiles.directories.filter((path) => !expectedDirectories.includes(path));
    fail(slug, `package contains undeclared or empty asset directory${extra.length ? `: ${extra.join(', ')}` : ''}`);
  }
  const artifacts = provenance.artifacts ?? [];
  const seen = new Set();
  const svgRecords = [];
  for (const [index, artifact] of artifacts.entries()) {
    if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) fail(slug, `artifacts[${index}] must be an object`);
    exactKeys(artifact, new Set(['path', 'csv_path', 'source_table', 'row_filter', 'strict_disposition']), slug, `artifacts[${index}]`);
    const path = artifact.path;
    if (!allowedAssetPath.test(path ?? '')) fail(slug, `artifacts[${index}].path is not an allowed SVG or CSV path`);
    if (typeof artifact.source_table !== 'string' || !artifact.source_table.trim()) fail(slug, `artifacts[${index}].source_table is required`);
    if (!artifact.row_filter || typeof artifact.row_filter !== 'object' || Array.isArray(artifact.row_filter)) fail(slug, `artifacts[${index}].row_filter must be an object`);
    if (seen.has(path)) fail(slug, `duplicate artifact path: ${path}`);
    seen.add(path);
    if (!declared.includes(path)) fail(slug, `artifact ${path} is missing from asset_sha256`);
    if (path.endsWith('.svg')) {
      if (typeof artifact.csv_path !== 'string' || !/^data\/[A-Za-z0-9][A-Za-z0-9._-]*\.csv$/.test(artifact.csv_path)) fail(slug, `SVG artifact ${path} must declare an explicit data/*.csv csv_path`);
      if (!declared.includes(artifact.csv_path)) fail(slug, `SVG artifact ${path} references missing CSV ${artifact.csv_path}`);
      if (!artifact.row_filter || typeof artifact.row_filter.finding_id !== 'string' || !artifact.row_filter.finding_id) fail(slug, `SVG artifact ${path} must declare row_filter.finding_id`);
      svgRecords.push(artifact);
    }
    if (artifact.strict_disposition !== 'included') fail(slug, `artifact ${path} is not declared included`);
    verifyArtifactTerms(slug, artifact, provenance.permission_decisions);
  }
  // Decisions may also cover narrative claims, input panels and sample membership.
  for (const decision of provenance.permission_decisions ?? []) {
    if (typeof decision?.path !== 'string' || !decision.path.trim()) fail(slug, 'missing permission decision path');
    verifyArtifactTerms(slug, { path: 'index.md', source_table: decision.path }, provenance.permission_decisions);
  }
  for (const artifact of svgRecords) {
    if (!seen.has(artifact.csv_path)) fail(slug, `SVG artifact ${artifact.path} csv_path ${artifact.csv_path} has no matching data artifact record`);
  }
  const declaredAssets = declared.filter((path) => path !== 'index.md' && !allowedBackingNoteAssetPath.test(path));
  if (!retracted && declaredAssets.some((path) => !seen.has(path))) fail(slug, `asset_sha256 has undeclared artifact(s): ${declaredAssets.filter((path) => !seen.has(path)).join(', ')}`);
  return { artifacts, svgRecords, declared };
}

async function verifyPackage(root, directory, slug, reviewedDrafts, source) {
  if (!slugPattern.test(slug)) fail(slug, 'package directory is not a canonical slug');
  const packageRoot = resolve(root, slug);
  await rejectSymlinkAncestors(directory, packageRoot, 'package path', slug);
  const info = await lstat(packageRoot);
  if (!info.isDirectory() || info.isSymbolicLink()) fail(slug, 'package root must be a real directory');
  const directories = [];
  const files = await listFiles(packageRoot, slug, directories);
  for (const required of ['index.md', 'provenance.json']) if (!files.includes(required)) fail(slug, `required package file is missing: ${required}`);
  await regularFile(join(packageRoot, 'index.md'), slug, 'index.md');
  await regularFile(join(packageRoot, 'provenance.json'), slug, 'provenance.json');
  const indexBytes = await readFile(join(packageRoot, 'index.md'));
  const indexText = new TextDecoder('utf-8', { fatal: true }).decode(indexBytes);
  const { values, body, citedFindingIds } = parseFrontmatter(indexText, slug);
  if (values.status !== 'retracted' && (typeof values.headline_text !== 'string' || !values.headline_text.trim())) {
    fail(slug, 'headline_text is required for published findings');
  }
  if (values.status !== 'retracted' && defaultVerdictSentences.has(values.headline_text.trim())
    && reviewedDrafts?.get(slug) !== digest(indexBytes)) {
    fail(slug, 'headline_text must be authored and may not match a default verdict sentence');
  }
  const provenanceBytes = await readFile(join(packageRoot, 'provenance.json'));
  let provenance;
  try { provenance = JSON.parse(provenanceBytes.toString('utf8')); } catch (error) { fail(slug, `provenance.json is invalid JSON: ${error.message}`); }
  const assets = validateProvenance(provenance, slug, { status: values.status, files, directories });
  const verifiedFiles = new Map([['index.md', indexBytes], ['provenance.json', provenanceBytes]]);
  for (const path of assets.declared) {
    const assetPath = safePath(packageRoot, path, slug, 'asset path');
    await regularFile(assetPath, slug, path);
    const bytes = path === 'index.md' ? indexBytes : await readFile(assetPath);
    verifiedFiles.set(path, bytes);
    const actual = digest(bytes);
    if (actual !== provenance.asset_sha256[path]) fail(slug, `SHA-256 mismatch for ${path}: expected ${provenance.asset_sha256[path]}, received ${actual}`);
  }
  const metadata = new Map();
  for (const artifact of assets.svgRecords) {
    if (!citedFindingIds.includes(artifact.row_filter.finding_id)) fail(slug, `SVG artifact ${artifact.path} references uncited finding ${artifact.row_filter.finding_id}`);
    metadata.set(artifact.path, inspectSvg(verifiedFiles.get(artifact.path), slug, artifact.path));
  }
  verifiedBackingNoteAssets({ slug, frontmatter: values, provenance, verifiedFiles });
  for (const note of provenance.backing_notes ?? []) {
    for (const path of note.assets ?? []) {
      if (path.toLowerCase().endsWith('.svg')) inspectSvg(verifiedFiles.get(path), slug, path);
    }
  }
  validateMarkdown(body, slug, assets, files, values);
  const hasCredits = provenance.permission_decisions?.some(d => d.source_credits !== undefined);
  const sourceCredits = values.status !== 'retracted' && (hasCredits || (source === 'content' && !reviewedDrafts))
    ? validateSourceCredits(provenance, slug, body) : null;
  return { slug, directory: packageRoot, provenance, sourceCredits, frontmatter: values, svgMetadata: metadata, provenanceDigest: digest(provenanceBytes), verifiedFiles };
}

function validateMarkdown(body, slug, assets, files, frontmatter) {
  const tree = unified().use(remarkParse).parse(body);
  const allowedSvg = new Set(assets.svgRecords.map((artifact) => artifact.path));
  const images = [];
  const links = [];
  const definitions = new Map();
  visit(tree, 'definition', (node) => definitions.set(node.identifier, node.url));
  visit(tree, (node) => {
    if (node.type === 'image') images.push(node.url);
    if (node.type === 'link') links.push(node.url);
    if (node.type === 'definition') {
      links.push(node.url);
    }
    if (node.type === 'linkReference' || node.type === 'imageReference') {
      const url = definitions.get(node.identifier);
      if (typeof url !== 'string') fail(slug, `Markdown reference has no definition: ${node.identifier}`);
      if (node.type === 'linkReference') links.push(url);
      else images.push(url);
    }
  });
  for (const path of images) {
    if (!allowedSvg.has(path)) fail(slug, `Markdown image references an undeclared or repeated SVG artifact: ${path}`);
    allowedSvg.delete(path);
  }
  if (allowedSvg.size) fail(slug, `declared SVG artifact is not referenced by index.md: ${[...allowedSvg].join(', ')}`);
  const packageFiles = new Set(files);
  for (const href of links) {
    if (typeof href !== 'string' || /[\\\u0000-\u001f\u007f]/.test(href)) fail(slug, `Markdown link contains unsafe characters: ${href}`);
    const scheme = /^([a-z][a-z\d+.-]*):/i.exec(href)?.[1]?.toLowerCase();
    if (scheme) {
      if (!['http', 'https', 'mailto'].includes(scheme)) fail(slug, `Markdown link uses disallowed scheme: ${href}`);
      continue;
    }
    if (href.startsWith('//')) fail(slug, `Markdown link uses a protocol-relative URL: ${href}`);
    if (href.startsWith('#') || href.startsWith('/')) continue;
    // The publisher's supersession paragraph is the sole package-relative cross-link.
    const declaredSupersessionTarget = frontmatter.status === 'superseded' && typeof frontmatter.superseded_by === 'string'
      ? `../${frontmatter.superseded_by}/`
      : null;
    if (declaredSupersessionTarget !== null && href === declaredSupersessionTarget) continue;
    let path;
    try { path = decodeURIComponent(href.split(/[?#]/, 1)[0]); } catch { fail(slug, `Markdown link has malformed encoding: ${href}`); }
    const parts = path.split('/');
    if (parts.some((part) => part === '.' || part === '..' || part === '')) fail(slug, `Markdown link has unsafe relative path: ${href}`);
    if (packageFiles.has(path)) continue;
    fail(slug, `Markdown link references missing package asset: ${href}`);
  }
}

async function verifyCatalog({ root, source, directory }, reviewedDrafts = undefined) {
  const repoRoot = resolve(root);
  const sourceRoot = resolveFindingsDirectory(repoRoot, source, directory);
  const external = source === 'content' && directory !== undefined;
  const sourceLabel = external ? sourceRoot : `${source}/findings`;
  const publicFindings = resolve(repoRoot, 'public/findings');
  await rejectSymlinkAncestors(repoRoot, publicFindings, 'public/findings');
  const publicInfo = await lstat(publicFindings).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (publicInfo && (!publicInfo.isDirectory() || (await readdir(publicFindings)).length > 0)) {
    throw new Error('public/findings must be empty; refusing to copy unverified content into dist');
  }
  const indexPath = resolve(sourceRoot, 'findings-index.json');
  const indexLabel = `${sourceLabel}/findings-index.json`;
  await rejectSymlinkAncestors(external ? parse(sourceRoot).root : repoRoot, sourceRoot, `${sourceLabel} source path`);
  const sourceInfo = await lstat(sourceRoot).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!sourceInfo) {
    if (source === 'fixtures') return { packages: [], indexBytes: null };
    throw new Error(`${sourceLabel} is missing`);
  }
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) throw new Error(`${sourceLabel} must be a real directory`);
  const entries = await readdir(sourceRoot, { withFileTypes: true });
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const unexpected = entries.filter((entry) => !entry.isDirectory() && !['findings-index.json', '.gitkeep'].includes(entry.name));
  if (unexpected.length) throw new Error(`${sourceLabel} contains unexpected file(s): ${unexpected.map((entry) => entry.name).join(', ')}`);
  const packages = [];
  for (const name of names) packages.push(await verifyPackage(sourceRoot, sourceRoot, name, reviewedDrafts, source));
  const indexInfo = await lstat(indexPath).catch(() => null);
  if (indexInfo && (!indexInfo.isFile() || indexInfo.isSymbolicLink())) throw new Error(`${indexLabel} must be a regular file`);
  let indexBytes;
  let index;
  try {
    indexBytes = await readFile(indexPath);
    index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(indexBytes));
  } catch (error) {
    if (error.code === 'ENOENT' && packages.length === 0) return { packages, indexBytes: null };
    throw new Error(`${indexLabel} is missing or invalid JSON: ${error.message}`);
  }
  if (!index || index.publication_format_version !== 1 || !Array.isArray(index.findings)) throw new Error(`${indexLabel} must contain publication_format_version 1 and findings[]`);
  const indexed = index.findings.map((entry) => entry?.slug);
  if (new Set(indexed).size !== indexed.length) throw new Error(`${indexLabel} contains duplicate slugs`);
  const actual = packages.map((entry) => entry.slug);
  for (const item of packages) {
    if (item.frontmatter.status === 'superseded' && !actual.includes(item.frontmatter.superseded_by)) {
      fail(item.slug, `superseded_by names missing package ${item.frontmatter.superseded_by}`);
    }
  }
  const missing = actual.filter((slug) => !indexed.includes(slug));
  const stale = indexed.filter((slug) => !actual.includes(slug));
  if (missing.length || stale.length) throw new Error(`${indexLabel} package set mismatch${missing.length ? `; missing entries: ${missing.join(', ')}` : ''}${stale.length ? `; stale entries: ${stale.join(', ')}` : ''}`);
  return { packages, indexBytes };
}

// The historical design trial supplies its own copy for hash-pinned texts
// that predate current publication metadata. Never stage their assets for publication.
export async function readDesignTrial(directory, reviewedDrafts) {
  const { packages } = await verifyCatalog({ root: process.cwd(), source: 'content', directory }, reviewedDrafts);
  return packages.map(({ slug, frontmatter, verifiedFiles }) => ({ slug, frontmatter, text: verifiedFiles.get('index.md') }));
}

/** Return verified package records, including the exact bytes and SVG metadata. */
export async function runVerification(options) {
  const { packages } = await verifyCatalog(options);
  if (options.release && options.source === 'content') {
    const directory = resolveFindingsDirectory(options.root, options.source, options.directory);
    verifyReleaseTerms(packages, directory, directory);
  }
  return packages;
}

function verifyReleaseTerms(packages, snapshot, directory) {
  const slugs = packages.filter(item => item.frontmatter.status !== 'retracted').map(item => item.slug);
  if (!slugs.length) return;
  const label = slugs.join(', ');
  const reports = process.env.HF_SITE_AUDIT_DIR;
  if (!reports || !isAbsolute(reports)) {
    fail(label, 'external-sources.json and terms.json required in absolute HF_SITE_AUDIT_DIR');
  }
  const relativeReport = relative(resolve(import.meta.dirname, '../../public'), reports);
  if (relativeReport !== '..' && !relativeReport.startsWith('..' + sep)) {
    fail(label, 'HF_SITE_AUDIT_DIR must stay outside public/');
  }
  const result = spawnSync('python3', ['-B', resolve(import.meta.dirname, '../verify-release-terms.py'),
    snapshot, dirname(directory), reports], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) fail(label, result.stderr.trim() || 'release terms verifier failed');
}

/** Capture an external catalog so rendering and asset staging use the same verified bytes. */
export async function snapshotExternalFindings(root, directory, { release = false } = {}) {
  const { packages, indexBytes } = await verifyCatalog({ root, source: 'content', directory });
  const snapshot = await mkdtemp(join(tmpdir(), 'hhp-site-findings-'));
  if (indexBytes) await writeFile(join(snapshot, 'findings-index.json'), indexBytes, { flag: 'wx' });
  for (const { slug, verifiedFiles } of packages) {
    for (const [path, bytes] of verifiedFiles) {
      const destination = join(snapshot, slug, path);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, bytes, { flag: 'wx' });
    }
  }
  if (release) verifyReleaseTerms(packages, snapshot, directory);
  return snapshot;
}

/** Return decoded accessible SVG metadata, its provenance record, and contained SVG/CSV file paths. */
export function getFigureMetadata(packageRecord, svgPath) {
  const artifact = packageRecord.provenance.artifacts.find((item) => item.path === svgPath);
  const metadata = packageRecord.svgMetadata.get(svgPath);
  if (!artifact || !metadata) throw new Error(`[${packageRecord.slug}] No verified figure metadata for ${svgPath}`);
  return { ...metadata, findingId: artifact.row_filter.finding_id, provenance: artifact, csvPath: artifact.csv_path, svgFile: resolvePackageAsset(packageRecord, svgPath), csvFile: resolvePackageAsset(packageRecord, artifact.csv_path) };
}

/** Resolve only a verified package-relative asset path to its immutable source file. */
export function resolvePackageAsset(packageRecord, packagePath) {
  const safe = safePath(packageRecord.directory, packagePath, packageRecord.slug, 'asset path');
  if (!packageRecord.provenance.asset_sha256[packagePath]) fail(packageRecord.slug, `asset is not verified: ${packagePath}`);
  return safe;
}

/** Copy verified SVG/CSV/provenance bytes to fresh dist/findings after Astro builds routes. */
export async function stageVerifiedAssets({ root, packages }) {
  const repoRoot = resolve(root);
  const destinationRoot = resolve(repoRoot, 'dist/findings');
  await rejectSymlinkAncestors(repoRoot, destinationRoot, 'dist/findings target');
  const destinationInfo = await lstat(destinationRoot).catch(() => null);
  if (!destinationInfo || !destinationInfo.isDirectory() || destinationInfo.isSymbolicLink()) throw new Error('dist/findings must exist as a directory after Astro build');

  for (const item of packages) {
    const targetDir = join(destinationRoot, item.slug);
    await rejectSymlinkAncestors(repoRoot, targetDir, 'staged package path', item.slug);
    await mkdir(targetDir, { recursive: true });
    const sourcePaths = ['provenance.json', ...Object.keys(item.provenance.asset_sha256)
      .filter((path) => path !== 'index.md' && !allowedBackingNoteAssetPath.test(path))];
    for (const sourcePath of sourcePaths) {
      const targetFile = join(targetDir, sourcePath);
      const targetParent = dirname(targetFile);
      await rejectSymlinkAncestors(repoRoot, targetParent, 'staged asset path', item.slug);
      await mkdir(targetParent, { recursive: true });
      await rejectSymlinkAncestors(repoRoot, targetParent, 'staged asset path', item.slug);
      const bytes = item.verifiedFiles.get(sourcePath);
      if (!bytes) fail(item.slug, `verified byte snapshot is missing for ${sourcePath}`);
      const expectedDigest = sourcePath === 'provenance.json' ? item.provenanceDigest : item.provenance.asset_sha256[sourcePath];
      const actualDigest = digest(bytes);
      if (actualDigest !== expectedDigest) fail(item.slug, `source changed after verification: ${sourcePath}`);
      try {
        await writeFile(targetFile, bytes, { flag: 'wx' });
      } catch (error) {
        if (error.code === 'EEXIST') fail(item.slug, `refusing to overwrite an existing dist asset: ${sourcePath}`);
        throw error;
      }
    }
    for (const asset of verifiedBackingNoteAssets(item)) {
      const targetFile = join(targetDir, asset.path);
      const targetParent = dirname(targetFile);
      await rejectSymlinkAncestors(repoRoot, targetParent, 'staged backing note asset path', item.slug);
      await mkdir(targetParent, { recursive: true });
      await rejectSymlinkAncestors(repoRoot, targetParent, 'staged backing note asset path', item.slug);
      try {
        await writeFile(targetFile, asset.bytes, { flag: 'wx' });
      } catch (error) {
        if (error.code === 'EEXIST') fail(item.slug, `refusing to overwrite an existing dist backing note asset: ${asset.path}`);
        throw error;
      }
    }
  }
}
