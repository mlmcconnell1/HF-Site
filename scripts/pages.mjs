import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync, lstatSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { resolveSourceMode } from './source-mode.mjs';
import { checkAuthorization, frozenRelease, verifyWorkerUpload } from './lib/upload-evidence.mjs';
import { artifactFingerprint, buildReceipt, checkDeploymentAuthorization, checkRollbackSelection, deploymentHistory, emitReceipt } from './lib/deployment.mjs';

const receipt = '.astro/workers-review.json';

export const fingerprint = artifactFingerprint;

export function destination(target) {
  if (!['preview', 'production'].includes(target)) throw new Error('Expected preview or production');
  const name = target === 'preview' ? 'hf-site-preview' : 'hf-site';
  return { target, name, origin: 'https://' + name + '.hhp-lab.workers.dev' };
}

export function checkReview(review, destination, digest, gitBranch) {
  if (review.name !== destination.name || review.target !== destination.target ||
      review.origin !== destination.origin || review.digest !== digest) {
    throw new Error('Changed build or destination. Run workers:review again for the intended target.');
  }
  if (destination.target === 'production' && (gitBranch !== 'main' || review.source !== 'content' || !(review.count > 0))) {
    throw new Error('Production requires a nonempty content build on main');
  }
}

export async function main() {
  const [action, target = 'preview', ...extra] = process.argv.slice(2).filter(arg => arg !== '--');
  if (extra.length || !['review', 'deploy', 'dry-run'].includes(action)) throw new Error('Unexpected Workers arguments');
  const site = destination(target);
  const gitBranch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
  if (target === 'production' && gitBranch !== 'main') throw new Error('Production requires main');

  if (action === 'review') {
    const { source, directory } = resolveSourceMode({ command: 'dev', root: process.cwd() });
    if (target === 'production' && source !== 'content') throw new Error('Production requires real findings');
    const release = source === 'content' ? frozenRelease(directory, process.env.HF_SITE_MANIFEST_SHA256) : undefined;
    const env = { ...process.env, FINDINGS_SOURCE: source, PUBLIC_SITE_ORIGIN: site.origin, CI: '1' };
    delete env.CLOUDFLARE_API_TOKEN;
    const run = (...args) => execFileSync('pnpm', args, { env, stdio: 'inherit' });
    run('check');
    run('build');
    const digest = fingerprint('dist');
    run('check:source-build');
    run('check:links');
    execFileSync('python3', ['scripts/check-csp.py'], { stdio: 'inherit' });
    if (source === 'fixtures') run('test:ci');
    const count = JSON.parse(readFileSync('dist/findings-index.json', 'utf8')).findings.length;
    const review = { ...site, digest, source, count, release };
    checkReview(review, site, fingerprint('dist'), gitBranch);
    const { preview } = await import('astro');
    const server = await preview({ server: { host: '127.0.0.1', port: 4321 } });
    for (const path of ['/', '/findings/', '/findings-index.json']) {
      const response = await fetch('http://127.0.0.1:' + server.port + path);
      const file = 'dist' + path + (path.endsWith('/') ? 'index.html' : '');
      if (!response.ok || !readFileSync(file).equals(Buffer.from(await response.arrayBuffer()))) {
        throw new Error('Preview does not match ' + file);
      }
    }
    checkReview(review, site, fingerprint('dist'), gitBranch);
    const retained = retainReview(review, 'dist', '.astro/workers-retained');
    writeFileSync(receipt, JSON.stringify(retained));
    console.log('Retained review at ' + join(retained.retained, 'review.json'));
    console.log('Reviewing ' + source + ' (' + count + ' findings) for ' + site.origin + '. Stop with Ctrl+C when finished.');
    return;
  }

  const selected = process.env.HF_SITE_ROLLBACK_REVIEW;
  const rollback = Boolean(selected);
  if (rollback && target !== 'production') throw new Error('Only production supports rollback');
  if (!existsSync(selected || receipt)) throw new Error('Run workers:review first');
  const review = JSON.parse(readFileSync(selected || receipt, 'utf8'));
  if (!review.retained || !lstatSync(review.retained).isDirectory()) throw new Error('Missing retained review');
  const source = join(review.retained, 'assets');
  checkReview(review, site, fingerprint(source), gitBranch);
  if (!rollback) checkReview(review, site, fingerprint('dist'), gitBranch);
  if (rollback) checkRollbackSelection(review, deploymentHistory(dirname(dirname(review.release.directory))));
  // Isolate the upload from any new builds started while Wrangler runs.
  const snapshot = mkdtempSync('.astro/workers-upload-');
  const upload = join(snapshot, 'assets');
  cpSync(source, upload, { recursive: true });
  checkReview(review, site, fingerprint(upload), gitBranch);
  const config = writeUploadConfig(snapshot, site, upload);
  console.log(action + ' ' + site.origin);
  if (action === 'dry-run') {
    if (review.source === 'content') {
      const verified = frozenRelease(review.release.directory, review.release.manifest_sha256);
      if (verified.release_id !== review.release.release_id ||
          (!rollback && verified.site_revision !== review.release.site_revision)) throw new Error('Stale frozen review');
    }
    execFileSync('pnpm', wranglerArgs(config, action), { stdio: 'inherit' });
    return;
  }
  const operation = rollback ? 'rollback' : 'deploy';
  const authorization = await verifyWorkerUpload(review, upload, process.env.HF_SITE_DEPLOY_AUTHORIZATION, operation);
  checkReview(review, site, fingerprint(upload), gitBranch);
  const run = () => execFileSync('pnpm', wranglerArgs(config, action), { encoding: 'utf8' });
  if (target === 'preview') {
    console.log(run());
    return;
  }
  const handoff = await deployProduction(review, upload, operation, authorization, run);
  console.log('Verified deployment receipt at ' + handoff);
}

export function retainReview(review, source, store) {
  mkdirSync(store, { recursive: true, mode: 0o700 });
  const retained = mkdtempSync(join(resolve(store), review.digest + '-'));
  const assets = join(retained, 'assets');
  cpSync(source, assets, { recursive: true, force: false, errorOnExist: true });
  if (fingerprint(assets) !== review.digest) throw new Error('Changed build during retention');
  const record = { ...review, retained };
  writeFileSync(join(retained, 'review.json'), JSON.stringify(record), { flag: 'wx', mode: 0o400 });
  return record;
}

export async function deployProduction(review, upload, action, authorization, run) {
  const previousSha256 = authorization.previous_sha256;
  checkAuthorization(authorization, review, previousSha256, action);
  if (review.target !== 'production' || fingerprint(upload) !== review.digest) throw new Error('Invalid production artifact');
  const output = run();
  const workerVersion = output.match(/(?:Worker|Current) Version ID:\s*([a-f0-9-]{32,36})\b/i)?.[1];
  if (!workerVersion) throw new Error('Wrangler did not report a production Worker version');
  await verifyLive(review.origin, upload);
  if (fingerprint(upload) !== review.digest) throw new Error('Uploaded artifact changed during live checks');
  const verified = buildReceipt({ action, review, workerVersion, previousSha256 });
  checkDeploymentAuthorization(authorization, verified, review.target);
  return emitReceipt(join(review.retained, 'receipts'), verified, authorization);
}

async function verifyLive(origin, upload) {
  const globalHeaders = readFileSync(join(upload, '_headers'), 'utf8').split(/\r?\n\r?\n/)[0]
    .split(/\r?\n/).slice(1).map(line => line.trim().split(/:\s+/));
  if (!globalHeaders.some(([name]) => name.toLowerCase() === 'content-security-policy')) throw new Error('Missing CSP');
  for (const entry of readdirSync(upload, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory() || entry.name === '_headers') continue;
    const expectedPath = join(entry.parentPath, entry.name);
    const file = relative(upload, expectedPath).split('/').map(encodeURIComponent).join('/');
    const path = file === '404.html' ? '/__hf_missing_page__' : ('/' + file).replace(/\/index\.html$/, '/');
    const response = await fetch(new URL(path, origin), {
      redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20000),
    });
    if (response.status !== (file === '404.html' ? 404 : 200)) throw new Error('Live check failed: ' + path);
    for (const [name, value] of globalHeaders) {
      if (response.headers.get(name) !== value) throw new Error('Changed live response header: ' + name);
    }
    if (!readFileSync(expectedPath).equals(Buffer.from(await response.arrayBuffer()))) throw new Error('Live bytes differ: ' + path);
  }
}

function writeUploadConfig(snapshot, site, upload) {
  const config = join(snapshot, 'wrangler.json');
  writeFileSync(config, JSON.stringify({ name: site.name, compatibility_date: '2026-11-27', workers_dev: true, preview_urls: false, assets: { directory: resolve(upload), not_found_handling: '404-page' } }));
  return config;
}

export function wranglerArgs(config, action) {
  if (action !== 'deploy' && action !== 'dry-run') throw new Error('Invalid deployment action');
  const args = ['dlx', '--allow-build=esbuild,workerd', 'wrangler@4.169.1', 'deploy', '--config', config];
  if (action === 'dry-run') args.push('--dry-run');
  return args;
}

if (import.meta.main) await main();
