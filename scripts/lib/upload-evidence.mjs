import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, relative } from 'node:path';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { runVerification } from './package-assets.mjs';
import { verifiedBackingNoteAssets } from './backing-note-assets.mjs';
import { checkRollbackSelection, deploymentHistory } from './deployment.mjs';
import { validatePublicUrl, verifyDownload } from './public-download.mjs';

const root = resolve(import.meta.dirname, '../..');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const pin = /^[a-f0-9]{64}$/;
const revision = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

// Use the companion's verifier for frozen plan, approval, membership and archive checks.
export function frozenRelease(directory, manifestDigest) {
  if (!directory || !isAbsolute(directory) || basename(directory) !== 'site-findings' || !pin.test(manifestDigest ?? '')) {
    throw new Error('Real Worker builds require frozen FINDINGS_DIR and HF_SITE_MANIFEST_SHA256');
  }
  const workflow = resolve(root, '../HF-Publish/release_workflow.py');
  const release = dirname(directory);
  const toolkit = resolve(root, '../HHP-Lab/.venv/bin/python');
  const python = process.env.HF_PUBLISH_PYTHON || (existsSync(toolkit) ? toolkit : 'python3');
  const result = JSON.parse(execFileSync(python, ['-B', workflow, 'verify', '--release-dir', release,
    '--manifest-sha256', manifestDigest, '--json'], { encoding: 'utf8' }));
  if (result.findings_dir !== directory || result.manifest_sha256 !== manifestDigest) {
    throw new Error('Frozen release path or digest mismatch');
  }
  return { directory, manifest_sha256: manifestDigest, release_id: result.release_id, site_revision: revision() };
}

export function checkAuthorization(auth, review, previous, action = 'deploy') {
  const timestamp = auth?.authorized_at;
  if (auth?.decision !== 'authorize' || auth.action !== action || auth.target !== review.target ||
      typeof auth.authorized_by !== 'string' || !auth.authorized_by.trim() ||
      typeof timestamp !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(timestamp) ||
      !Number.isFinite(Date.parse(timestamp)) || Date.parse(timestamp) > Date.now() ||
      auth.artifact_sha256 !== review.digest || auth.previous_sha256 !== previous ||
      ['release_id', 'manifest_sha256', 'site_revision'].some(key => auth[key] !== review.release[key])) {
    throw new Error('Missing or stale deployment authorization for reviewed Worker, release or artifact');
  }
}

function documentLinks(text, html) {
  const links = [];
  const parseHtml = input => JSON.parse(execFileSync('python3', ['-B', join(root, 'scripts/check-internal-links.py'),
    '--document-links'], { input, encoding: 'utf8' }));
  if (html) return parseHtml(text);
  const tree = unified().use(remarkParse).parse(text);
  visit(tree, node => {
    if (['link', 'image', 'definition'].includes(node.type)) links.push(node.url);
    if (node.type === 'html') links.push(...parseHtml(node.value));
  });
  return links;
}

function evidenceURL(value) {
  const url = validatePublicUrl(value);
  if (url.hostname === 'sandbox.zenodo.org' || /\/latest(?:\/|$)/i.test(url.pathname)) {
    throw new Error('Expected a permanent versioned evidence link');
  }
  url.hash = '';
  return url;
}

// HF-Publish matches by unique filename. Check every referenced URL, including
// alternate links to the same bytes and sibling downloads in replay guides.
export function evidenceDownloads(packages, records, evidenceRoot) {
  const byName = new Map();
  for (const record of records) {
    const name = basename(record.path);
    if (byName.has(name)) throw new Error('Ambiguous evidence filename: ' + name);
    byName.set(name, record);
  }
  const downloads = new Map();
  const covered = new Set();
  function add(url) {
    const name = decodeURIComponent(basename(url.pathname));
    const record = byName.get(name);
    if (!record) throw new Error('Missing approved evidence file: ' + name);
    downloads.set(url.href, record);
    covered.add(record.path);
  }
  for (const { slug, frontmatter, provenance, verifiedFiles } of packages) {
    if (frontmatter.status === 'retracted') {
      if (provenance.bundle) throw new Error(slug + ' retraction contains evidence');
      continue;
    }
    const bundle = provenance.bundle;
    if (!['full', 'withheld'].includes(bundle?.distribution_status) ||
        bundle.distribution_status !== frontmatter.distribution_status ||
        bundle?.execution_status !== 'complete' || provenance.reproducibility?.status !== 'pass' ||
        frontmatter.reproducibility !== 'pass') throw new Error(slug + ' private or failed reproducibility');
    const primary = evidenceURL(bundle.public_url);
    add(primary);
    for (const [file, bytes] of verifiedFiles) {
      if (!file.endsWith('.md')) continue;
      for (const link of documentLinks(bytes.toString('utf8'), false)) {
        if (link.startsWith('/evidence/') || link.startsWith('//')) throw new Error('Unhosted evidence: ' + link);
        if (!/^https?:/i.test(link)) continue;
        const url = evidenceURL(link);
        if (byName.has(decodeURIComponent(basename(url.pathname))) ||
            url.href.startsWith(new URL('.', primary).href) || /\/(?:evidence|files)\//.test(url.pathname)) add(url);
      }
    }
  }
  const scanned = new Set();
  for (const [href, record] of downloads) {
    if (!/\.(?:md|html?)$/i.test(record.path)) continue;
    const parent = new URL('.', href);
    const key = parent.href + record.path;
    if (scanned.has(key)) continue;
    if (scanned.size >= 1024) throw new Error('Too many nested evidence links');
    scanned.add(key);
    const body = readFileSync(join(evidenceRoot, record.path));
    if (hash(body) !== record.sha256) throw new Error('Changed evidence guide: ' + record.path);
    for (const link of documentLinks(body.toString('utf8'), /\.html?$/i.test(record.path))) {
      if (!link || link.startsWith('#') || /^mailto:/i.test(link)) continue;
      const url = evidenceURL(new URL(link, href).href);
      if (!/^https?:/i.test(link) || url.href.startsWith(parent.href) ||
          byName.has(decodeURIComponent(basename(url.pathname))) || /\/(?:evidence|files)\//.test(url.pathname)) add(url);
    }
  }
  for (const { path } of records) {
    if (!covered.has(path)) throw new Error('Unlinked or withdrawn evidence: ' + path);
  }
  return downloads;
}

export function checkStagedAssets(upload, packages) {
  if (existsSync(join(upload, 'evidence'))) throw new Error('Raw evidence in Worker output');
  const findings = join(upload, 'findings');
  const expected = new Set();
  for (const item of packages) {
    const { slug, verifiedFiles } = item;
    const noteAssets = new Set(verifiedBackingNoteAssets(item).map(asset => asset.path));
    expected.add(join(slug, 'evidence.json'));
    for (const [name, bytes] of verifiedFiles) {
      if (name === 'index.md' || (name.startsWith('backing-notes/') && !noteAssets.has(name))) continue;
      const file = join(findings, slug, name);
      if (!readFileSync(file).equals(bytes)) throw new Error('Changed staged asset: ' + name);
      expected.add(relative(findings, file));
    }
  }
  for (const entry of readdirSync(findings, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory() || entry.name === 'index.html') continue;
    const path = relative(findings, join(entry.parentPath, entry.name));
    if (!expected.has(path)) throw new Error('Unexpected staged asset: ' + path);
  }
}

export async function verifyWorkerUpload(review, upload, authorizationFile, action = 'deploy') {
  const index = join(upload, 'findings-index.json');
  const fixtureIndex = join(root, 'fixtures/findings/findings-index.json');
  if (review.source === 'fixtures') {
    if (review.release || review.target !== 'preview' || !readFileSync(index).equals(readFileSync(fixtureIndex))) {
      throw new Error('Invalid fixture preview');
    }
    checkStagedAssets(upload, await runVerification({ root, source: 'fixtures' }));
    return;
  }
  if (review.source !== 'content' || !review.release || !authorizationFile || !isAbsolute(authorizationFile)) {
    throw new Error('Real uploads require frozen review and HF_SITE_DEPLOY_AUTHORIZATION');
  }
  const { directory, manifest_sha256 } = review.release;
  const release = dirname(directory);
  const current = join(dirname(release), 'current.json');
  const authorize = () => {
    const marker = lstatSync(current, { throwIfNoEntry: false });
    if (marker && !marker.isFile()) throw new Error('Unsafe deployment pointer');
    const pointer = marker ? readFileSync(current) : null;
    const previous = pointer ? hash(pointer) : null;
    const authorization = json(authorizationFile);
    checkAuthorization(authorization, review, previous, action);
    const history = deploymentHistory(dirname(release));
    if (action === 'rollback') checkRollbackSelection(review, history);
    const versions = json(join(release, 'versions.json'));
    if (action !== 'rollback' && (versions.request.current_sha256 !== previous ||
        versions.parent_release_id !== (pointer ? JSON.parse(pointer).release_id : null))) {
      throw new Error('Release was frozen against a different deployment');
    }
    return authorization;
  };
  authorize();
  const verified = frozenRelease(directory, manifest_sha256);
  if (verified.release_id !== review.release.release_id ||
      (action !== 'rollback' && verified.site_revision !== review.release.site_revision) ||
      !readFileSync(index).equals(readFileSync(join(directory, 'findings-index.json')))) {
    throw new Error('Review no longer matches the release or site revision');
  }
  const packages = await runVerification({ root, source: 'content', directory, release: true });
  checkStagedAssets(upload, packages);
  const bytes = readFileSync(join(release, 'release-manifest.json'));
  if (hash(bytes) !== manifest_sha256) throw new Error('Changed manifest');
  const manifest = JSON.parse(bytes);
  const downloads = evidenceDownloads(packages, manifest.evidence, join(release, 'evidence'));
  for (const [url, record] of downloads) await verifyDownload(url, record);
  if (frozenRelease(directory, manifest_sha256).site_revision !== verified.site_revision) {
    throw new Error('Site revision changed during verification');
  }
  return authorize();
}
