import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { basename, extname, join, resolve, sep } from 'node:path';
import { once } from 'node:events';
import os from 'node:os';
import { parse } from 'yaml';

export const roles = {
  research: { port: 4321, marker: 'collection.json', label: 'Research draft preview' },
  publication: { port: 4322, marker: 'release-manifest.json', label: 'Publication review preview' },
};
const sha = (data) => createHash('sha256').update(data).digest('hex');
const safeRelative = (name) => typeof name === 'string' && name.length > 0 && !name.startsWith('/') && !name.includes('\\') && !name.split('/').some((part) => !part || part === '.' || part === '..');

async function inventory(root) {
  if (!(await lstat(root)).isDirectory()) throw new Error(`Expected real directory: ${root}`);
  const records = Object.create(null);
  async function walk(dir, prefix = '') {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      const path = join(dir, entry.name);
      const info = await lstat(path);
      if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) throw new Error(`Unsafe input member: ${name}`);
      if (info.isDirectory()) await walk(path, name);
      else records[name] = sha(await readFile(path));
    }
  }
  await walk(root);
  return records;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

async function readMarker(role, input) {
  const config = roles[role];
  if (!Object.hasOwn(roles, role) || !input) throw new Error('Expected preview role and input');
  const root = await realpath(resolve(input));
  const staged = role === 'publication' && (await lstat(root)).isFile();
  const markerPath = staged ? root : join(root, config.marker);
  const markerInfo = await lstat(markerPath);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink()) throw new Error(`Missing regular ${config.marker}`);
  return { root, staged, markerPath, markerBytes: await readFile(markerPath) };
}

export async function identifySource(role, input) {
  const { root, staged, markerPath, markerBytes } = await readMarker(role, input);
  if (!staged && (await readdir(root)).includes(role === 'publication' ? roles.research.marker : roles.publication.marker)) {
    throw new Error('Ambiguous preview source');
  }
  const marker = JSON.parse(markerBytes);
  if (staged) {
    const { plan_sha256, release_id, ...core } = marker;
    if (sha(JSON.stringify(canonical(core)) + '\n') !== plan_sha256 || !core.sources?.evidence_present
      || !core.sources.findings_dir?.startsWith('/') || !core.sources.evidence_dir?.startsWith('/')) {
      throw new Error('Invalid HF-Publish staged plan or missing evidence');
    }
  }
  const findingsRoot = staged ? marker.sources.findings_dir : join(root, 'site-findings');
  const findingsInfo = await lstat(findingsRoot);
  if (!findingsInfo.isDirectory() || findingsInfo.isSymbolicLink()) throw new Error('Missing regular site-findings directory');
  const findings = await inventory(findingsRoot);
  const evidenceRoot = staged ? marker.sources.evidence_dir : join(root, 'evidence');
  const evidence = await inventory(evidenceRoot);
  const index = JSON.parse(await readFile(join(findingsRoot, 'findings-index.json'), 'utf8'));
  if (index.publication_format_version !== 1 || !Array.isArray(index.findings) || !index.findings.length) throw new Error('Findings index is missing, empty or invalid');
  const slugs = index.findings.map(item => item.slug).sort();
  if (slugs.some(slug => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) || new Set(slugs).size !== slugs.length) throw new Error('Invalid finding membership');
  const routes = {};
  if (role === 'research') {
    if (!marker.candidates || typeof marker.candidates !== 'object' || !Object.keys(marker.candidates).length || !marker.files || typeof marker.files !== 'object') throw new Error('Not a completed HF-Analysis collection');
    const candidates = Object.values(marker.candidates);
    if (JSON.stringify(candidates.map(c => c.slug).sort()) !== JSON.stringify(slugs)) throw new Error('Research candidate membership mismatch');
    const declared = marker.files;
    const expected = {};
    for (const [name, digest] of Object.entries(declared)) {
      if (!safeRelative(name) || !/^(site-findings|evidence|inputs)\//.test(name) || !/^[a-f0-9]{64}$/.test(digest)) throw new Error(`Invalid research inventory record: ${name}`);
      expected[name] = digest;
    }
    for (const [name, digest] of Object.entries(findings)) if (expected[`site-findings/${name}`] !== digest) throw new Error(`Research findings inventory mismatch: ${name}`);
    for (const [name, digest] of Object.entries(evidence)) if (expected[`evidence/${name}`] !== digest) throw new Error(`Research evidence inventory mismatch: ${name}`);
    const inputRecords = await inventory(join(root, 'inputs'));
    for (const [name, digest] of Object.entries(expected)) {
      if (name.startsWith('site-findings/') && findings[name.slice(14)] !== digest) throw new Error(`Missing or mismatched research file: ${name}`);
      if (name.startsWith('evidence/') && evidence[name.slice(9)] !== digest) throw new Error(`Missing or mismatched research file: ${name}`);
      if (name.startsWith('inputs/')) {
        const actual = inputRecords[name.slice(7)];
        if (actual !== digest) throw new Error(`Missing or mismatched research file: ${name}`);
      }
    }
    if (Object.keys(expected).length !== Object.keys(findings).length + Object.keys(evidence).length + Object.keys(inputRecords).length) throw new Error('Research inventory has extra or missing records');
    for (const [name, digest] of Object.entries(inputRecords)) if (expected[`inputs/${name}`] !== digest) throw new Error(`Research input inventory mismatch: ${name}`);
    const referenced = new Set();
    for (const candidate of candidates) {
      const provenance = JSON.parse(await readFile(join(findingsRoot, candidate.slug, 'provenance.json')));
      const { bundle } = provenance;
      const entry = index.findings.find(item => item.slug === candidate.slug);
      if (candidate.status === 'retracted' || entry.status === 'retracted') {
        const page = await readFile(join(findingsRoot, candidate.slug, 'index.md'), 'utf8');
        const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(page);
        const notice = header && parse(header[1]);
        const prefix = candidate.slug + '/';
        if (entry.status !== 'retracted' || candidate.status !== 'retracted'
          || notice?.status !== 'retracted' || notice.slug !== candidate.slug || !notice.retraction_note?.trim()
          || bundle || provenance.backing_notes?.length || notice.findings?.length
          || candidate.run_id || candidate.manifest_sha256 || !/^[a-f0-9]{64}$/.test(candidate.prior_provenance_sha256)
          || !Array.isArray(candidate.urls) || candidate.urls.length
          || !Array.isArray(candidate.evidence) || candidate.evidence.length
          || Object.keys(findings).filter(name => name.startsWith(prefix)).length !== 2
          || provenance.asset_sha256?.['index.md'] !== findings[prefix + 'index.md']) {
          throw new Error(`Invalid research retraction: ${candidate.slug}`);
        }
        continue;
      }
      if (!bundle || !candidate.run_id || candidate.run_id !== bundle.run_id || !candidate.manifest_sha256
        || candidate.manifest_sha256 !== bundle.manifest_sha256 || !candidate.urls?.includes(bundle.public_url)
        || !Array.isArray(candidate.evidence) || candidate.urls.some(url => !candidate.evidence.includes(marker.routes?.[url]))) {
        throw new Error(`Research candidate identity or route mismatch: ${candidate.slug}`);
      }
      for (const path of candidate.evidence) referenced.add(path);
    }
    if (referenced.size !== Object.keys(evidence).length || Object.keys(evidence).some(name => !referenced.has('evidence/' + name))) throw new Error('Research evidence membership mismatch');
    for (const [url, local] of Object.entries(marker.routes ?? {})) {
      if (!/^https?:\/\//.test(url) || !referenced.has(local) || new URL(url).pathname !== '/' + local) throw new Error(`Research evidence route is missing from verified evidence: ${url}`);
      routes[url] = `/${local}`;
    }
  } else {
    if (marker.workflow_version !== '1' || (!staged && marker.release_format_version !== 1)
      || !/^[a-f0-9]{64}$/.test(marker.plan_sha256) || marker.release_id !== 'r-' + marker.plan_sha256.slice(0, 20)
      || !Array.isArray(marker.findings) || !Array.isArray(marker.evidence)) throw new Error('Invalid HF-Publish release identity');
    const check = async (records, actual, label, directory) => {
      const expected = Object.create(null);
      for (const item of records) {
        if (!item || !safeRelative(item.path) || !/^[a-f0-9]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.size_bytes) || item.size_bytes < 0 || expected[item.path]) throw new Error(`Invalid ${label} inventory record`);
        if (!actual[item.path] || (await lstat(join(directory, item.path))).size !== item.size_bytes) throw new Error(`${label} size mismatch: ${item.path}`);
        expected[item.path] = item.sha256;
      }
      if (JSON.stringify(Object.entries(expected).sort()) !== JSON.stringify(Object.entries(actual).sort())) throw new Error(`${label} inventory membership or digest mismatch`);
    };
    await check(marker.findings, findings, 'Publication findings', findingsRoot);
    await check(marker.evidence, evidence, 'Publication evidence', evidenceRoot);
    if (!marker.finding_slugs?.length) throw new Error('Publication manifest has no finding membership');
    if (JSON.stringify(slugs) !== JSON.stringify([...marker.finding_slugs].sort())) throw new Error('Publication index membership differs from release manifest');
    const byBase = new Map();
    for (const name of Object.keys(evidence)) {
      const base = name.split('/').at(-1);
      if (byBase.has(base)) byBase.set(base, null);
      else byBase.set(base, name);
    }
    for (const slug of slugs) {
      const { bundle } = JSON.parse(await readFile(join(findingsRoot, slug, 'provenance.json')));
      if (!bundle && index.findings.find(item => item.slug === slug)?.status === 'retracted') continue;
      if (!bundle?.public_url) throw new Error(`Missing bundle for ${slug}`);
      const name = byBase.get(basename(new URL(bundle.public_url).pathname));
      if (!name) throw new Error(`Missing or ambiguous evidence for ${slug}`);
      routes[bundle.public_url] = '/evidence/' + name;
    }
    for (const file of Object.keys(findings).filter((name) => name.endsWith('.md'))) {
      const body = await readFile(join(findingsRoot, file), 'utf8');
      for (const match of body.matchAll(/https?:\/\/[^\s)<>"]+/g)) {
        const url = match[0];
        const base = new URL(url).pathname.split('/').at(-1);
        const name = byBase.get(base);
        if (name) routes[url] = `/evidence/${name}`;
      }
    }
  }
  return { root, markerPath, markerBytes, findingsRoot, findings, evidenceRoot, evidence, routes };
}

function run(command, args, cwd, env) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolveRun() : reject(new Error(`${command} exited ${code}`)));
  });
}

export async function prepareSnapshot(role, input, stateRoot, repoRoot = resolve(import.meta.dirname, '..')) {
  const source = await identifySource(role, input);
  const roleRoot = resolve(stateRoot, role);
  if (roleRoot.startsWith(repoRoot + sep)) throw new Error('Preview state must be outside the checkout');
  await mkdir(join(roleRoot, 'attempts'), { recursive: true });
  const attempt = await mkdtemp(join(roleRoot, 'attempts', 'build-'));
  const checkout = join(attempt, 'checkout');
  await mkdir(checkout, { recursive: true });
  for (const name of ['astro.config.mjs', 'tsconfig.json', 'package.json', 'editorial', 'scripts', 'src', 'public', 'node_modules']) {
    await cp(join(repoRoot, name), join(checkout, name), {
      recursive: true, verbatimSymlinks: true,
      filter: path => !['.astro', '.vite', '.cache', '__pycache__'].includes(basename(path)) && path !== join(repoRoot, 'public/evidence'),
    });
  }
  const target = join(checkout, 'content', 'findings');
  await mkdir(join(checkout, 'content'), { recursive: true });
  for (const [from, to, expected] of [[source.findingsRoot, target, source.findings], [source.evidenceRoot, join(checkout, 'public/evidence'), source.evidence]]) {
    await cp(from, to, { recursive: true });
    if (JSON.stringify(canonical(await inventory(to))) !== JSON.stringify(canonical(expected))) throw new Error('Input changed during snapshot');
  }
  return { source, roleRoot, attempt, checkout, target };
}

export async function buildSnapshot(role, input, stateRoot, repoRoot) {
  const { source, roleRoot, attempt, checkout, target } = await prepareSnapshot(role, input, stateRoot, repoRoot);
  await run(process.execPath, ['scripts/build.mjs', '--isolated-preview'], checkout, {
    ...process.env, FINDINGS_SOURCE: 'content', FINDINGS_DIR: target, HF_SITE_PREVIEW_ROLE: role,
    PUBLIC_SITE_ORIGIN: `http://127.0.0.1:${roles[role].port}`,
    HF_SITE_ATLAS_DIR: '', HF_SITE_ATLAS_AVAILABLE: '', HF_SITE_ATLAS_AREAS: '',
  });
  for (const file of Object.keys(await inventory(join(checkout, 'dist')))) {
    const path = join(checkout, 'dist', file);
    if (file === 'evidence.json' || /^findings\/[a-z0-9-]+\/evidence\.json$/.test(file)) {
      const doc = JSON.parse(await readFile(path, 'utf8'));
      for (const record of doc.records ?? [doc]) {
        const release = record.evidence?.release;
        const local = source.routes[release?.bundle_url];
        if (local) release.bundle_url = local.split('/').map(encodeURIComponent).join('/');
      }
      await writeFile(path, JSON.stringify(doc));
      continue;
    }
    if (!file.endsWith('.html') || file.startsWith('evidence/')) continue;
    let html = await readFile(path, 'utf8');
    for (const [url, local] of Object.entries(source.routes)) {
      const href = url.replaceAll('&', '&amp;');
      const path = local.split('/').map(encodeURIComponent).join('/');
      html = html.replaceAll(`href="${href}"`, () => `href="${path}"`);
    }
    await writeFile(path, html);
  }
  const { markerBytes: markerAgain } = await readMarker(role, input);
  if (!markerAgain.equals(source.markerBytes)) throw new Error(`${role} marker changed during build; refusing refresh`);
  return { roleRoot, attempt, version: sha(markerAgain), dist: join(checkout, 'dist'), port: roles[role].port };
}

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.csv': 'text/csv' };
export function startServer(role, initial, options = {}) {
  const config = roles[role];
  const state = { active: initial, refreshing: false, error: null };
  const server = createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
      let pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const active = state.active;
      const relativePath = pathname.slice(1);
      if (!safeRelative(relativePath)) { response.writeHead(400).end(); return; }
      const file = await realpath(resolve(active.dist, relativePath));
      if (!file.startsWith(`${active.dist}${sep}`)) { response.writeHead(404).end(); return; }
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'x-preview-role': role,
        'x-robots-tag': 'noindex, nofollow', 'x-preview-version': active.version, 'x-preview-refresh': state.error ? 'failed' : 'ok' });
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch { response.writeHead(404).end(); }
  });
  if (options.onError) server.on('error', options.onError);
  server.listen(options.port ?? config.port, '127.0.0.1');
  return { server, state };
}

export async function serve(role, input, build = buildSnapshot) {
  const stateRoot = process.env.HF_SITE_PREVIEW_STATE || join(os.homedir(), 'HHP-Output', 'HF-Site-previews');
  const initial = await build(role, input, stateRoot);
  const { server, state } = startServer(role, initial);
  await once(server, 'listening');
  let observed = initial.version;
  const refresh = async () => {
    if (state.refreshing) return;
    state.refreshing = true;
    try {
      const nextDigest = sha((await readMarker(role, input)).markerBytes);
      if (nextDigest === state.active.version) {
        observed = nextDigest;
        state.error = null;
        return;
      }
      if (nextDigest === observed) return;
      observed = nextDigest;
      const next = await build(role, input, stateRoot);
      state.active = next;
      observed = next.version;
      state.error = null;
      console.log(`${role} refreshed to ${next.version}`);
    } catch (error) {
      if (error.message !== state.error?.message) console.error(`${role} refresh failed, retaining ${state.active.version}: ${error.message}`);
      state.error = error;
    }
    finally { state.refreshing = false; }
  };
  const timer = setInterval(refresh, 1000);
  server.on('close', () => clearInterval(timer));
  console.log(`${roles[role].label} ${initial.version} http://127.0.0.1:${roles[role].port}/`);
  return { server, state, refresh };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const [role, input] = process.argv.slice(2);
  if (!roles[role] || !input) throw new Error('Usage: node scripts/isolated-preview.mjs <research|publication> <input-directory>');
  await serve(role, input);
}
