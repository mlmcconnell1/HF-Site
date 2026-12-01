import { spawnSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

function fail(slug, message) {
  throw new Error(`[${slug}] ${message}`);
}

export function parseFrontmatter(source, label = 'index.md') {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error(`${label} has no frontmatter`);
  const documents = parseAllDocuments(match[1], { version: '1.2', uniqueKeys: true });
  if (documents.length !== 1 || documents[0].errors.length || documents[0].warnings.length) {
    const details = documents.flatMap((document) => [...document.errors, ...document.warnings]).map((error) => error.message).join('; ');
    throw new Error(`${label} has invalid YAML frontmatter${details ? `: ${details}` : ''}`);
  }
  const value = documents[0].toJS({ mapAsMap: false });
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} frontmatter must be an object`);
  return value;
}

function requireHistory(value, slug, label) {
  if (!Array.isArray(value?.history) || value.history.length === 0) fail(slug, `${label} history must be non-empty`);
  return value.history;
}

/** Validate that a changed package is coupled, permanent, and a full history transition. */
export function validatePackageRewrite({ slug, previous, next, changedPaths, deletedPaths = [] }) {
  if (next.slug !== slug) fail(slug, 'frontmatter slug does not match its package directory');
  const changed = new Set(changedPaths);
  for (const file of ['index.md', 'provenance.json']) {
    if (!changed.has(`content/findings/${slug}/${file}`)) fail(slug, `incomplete package replacement: ${file} must be rewritten with its partner`);
  }

  if (!previous) {
    if (next.status === 'retracted') fail(slug, 'a new package cannot be introduced as a retraction');
    if (deletedPaths.length) fail(slug, 'a new package cannot delete prior package files');
    return;
  }
  if (previous.slug !== slug) fail(slug, 'base package slug does not match its permanent route');
  if (previous.status === 'retracted') fail(slug, 'a retracted route is terminal and cannot be republished');

  const before = requireHistory(previous, slug, 'base package');
  const after = requireHistory(next, slug, 'new package');
  if (next.status === 'retracted') {
    if (!['active', 'superseded'].includes(previous.status)) fail(slug, 'tombstone must transition from an active or superseded package');
    if (deletedPaths.some((path) => !/^(?:figures\/[A-Za-z0-9][A-Za-z0-9._-]*\.svg|data\/[A-Za-z0-9][A-Za-z0-9._-]*\.csv)$/.test(path))) {
      fail(slug, 'retraction may remove only prior figure and data assets');
    }
    if (after.length <= before.length) fail(slug, 'tombstone history must preserve the prior projection and append a retraction event');
    for (const [index, event] of after.slice(0, -1).entries()) {
      const { published_at, status } = before[index] ?? event;
      if (!['active', 'superseded'].includes(status) || !isDeepStrictEqual(event, { published_at, status })) {
        fail(slug, `tombstone history entry ${index} must preserve only its former date and status`);
      }
    }
    const latest = after.at(-1);
    const latestKeys = Object.keys(latest).sort();
    if (!isDeepStrictEqual(latestKeys, ['change_note', 'published_at', 'status']) || latest.status !== 'retracted' || latest.published_at !== next.published_at || !latest.change_note?.trim() || latest.change_note !== next.change_note) {
      fail(slug, 'tombstone history must end with the matching dated retraction event and change note');
    }
    return;
  }

  if (after.length <= before.length) fail(slug, 'publication history must extend the prior history');
  for (let index = 0; index < before.length; index += 1) {
    if (!isDeepStrictEqual(after[index], before[index])) fail(slug, `publication history entry ${index} must preserve the prior event`);
  }
  const latest = after.at(-1);
  if (latest.status !== next.status || latest.published_at !== next.published_at) {
    fail(slug, 'latest history event must match the current package status and publication date');
  }
}

function git(cwd, ...gitArgs) {
  const result = spawnSync('git', gitArgs, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${gitArgs.join(' ')} failed`);
  return result.stdout;
}

function baseFile(cwd, base, path) {
  const spec = `${base}:${path}`;
  const exists = spawnSync('git', ['cat-file', '-e', spec], { cwd });
  if (exists.status !== 0) return null;
  return git(cwd, 'show', spec);
}

export async function runContentGuard({ cwd = root, base, head }) {
  if (!base || !head) throw new Error('Content PR guard requires exact base and head commit refs');
  const baseCommit = git(cwd, 'rev-parse', '--verify', '--end-of-options', `${base}^{commit}`).trim();
  const headCommit = git(cwd, 'rev-parse', '--verify', '--end-of-options', `${head}^{commit}`).trim();
  if (headCommit !== git(cwd, 'rev-parse', 'HEAD').trim() || git(cwd, 'diff', '--name-only', headCommit, '--', 'content/').trim()) {
    throw new Error('Check out the requested head with a clean content tree before checking publication changes');
  }
  // GitHub checks out its PR merge ref, which is the tree the verifier reads.
  const rows = git(cwd, 'diff', '--name-status', '--no-renames', baseCommit, headCommit, '--', 'content/').trim();
  if (!rows) {
    console.log('Content PR guard: no content changes.');
    return;
  }

  const packageChanges = new Map();
  let indexChanged = false;
  for (const row of rows.split('\n')) {
    const [status, path] = row.split('\t');
    if (path === 'content/findings/findings-index.json') {
      indexChanged = true;
      continue;
    }
    const match = /^content\/findings\/([^/]+)\/(.+)$/.exec(path);
    if (!match) throw new Error(`unsupported hand-edited content path: ${path}`);
    const [, slug, packagePath] = match;
    if (!packageChanges.has(slug)) packageChanges.set(slug, { changedPaths: [], deletedPaths: [] });
    const change = packageChanges.get(slug);
    change.changedPaths.push(path);
    if (status === 'D') {
      if (packagePath === 'index.md') fail(slug, 'published finding routes are permanent; index.md deletion rejected');
      change.deletedPaths.push(packagePath);
    }
  }
  if (indexChanged && packageChanges.size === 0) throw new Error('findings-index.json changed without a package publication');
  if (packageChanges.size === 0) throw new Error('content changed outside a finding package rewrite');

  for (const [slug, change] of packageChanges) {
    const directory = resolve(cwd, 'content/findings', slug);
    const info = await stat(directory).catch(() => null);
    if (!info?.isDirectory()) fail(slug, 'changed package is missing from the PR tree; published routes cannot be removed');
    const newIndex = await readFile(resolve(directory, 'index.md'), 'utf8');
    const next = parseFrontmatter(newIndex, `${slug} index.md`);
    const oldIndex = baseFile(cwd, baseCommit, `content/findings/${slug}/index.md`);
    const previous = oldIndex === null ? null : parseFrontmatter(oldIndex, `${slug} base index.md`);
    validatePackageRewrite({ slug, previous, next, ...change });
  }

  const verificationEnv = { ...process.env, FINDINGS_SOURCE: 'content' };
  delete verificationEnv.FINDINGS_DIR;
  const verification = spawnSync(process.execPath, ['scripts/verify-packages.mjs'], {
    cwd,
    encoding: 'utf8',
    env: verificationEnv,
    stdio: 'inherit',
  });
  if (verification.error) throw verification.error;
  if (verification.status !== 0) throw new Error('content package verification failed');
  console.log(`Content PR guard passed: ${packageChanges.size} changed package(s) verified.`);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const argumentValue = (name) => {
    const index = args.indexOf(name);
    return index < 0 ? undefined : args[index + 1];
  };
  const base = argumentValue('--base') ?? process.env.CONTENT_PR_BASE;
  const head = argumentValue('--head') ?? process.env.CONTENT_PR_HEAD ?? process.env.GITHUB_SHA;
  try {
    await runContentGuard({ base, head });
  } catch (error) {
    console.error(`Content PR guard failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
