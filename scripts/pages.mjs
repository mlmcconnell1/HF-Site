import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { resolveSourceMode } from './source-mode.mjs';
import { frozenRelease, verifyWorkerUpload } from './lib/upload-evidence.mjs';

const receipt = '.astro/workers-review.json';

export function fingerprint(directory) {
  const entries = [];
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue;
    if (!file.isFile()) throw new Error('Unexpected link or special file: ' + file.name);
    const path = join(file.parentPath, file.name);
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
    entries.push(JSON.stringify([relative(directory, path), digest]));
  }
  return createHash('sha256').update(entries.sort().join('\n')).digest('hex');
}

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
    writeFileSync(receipt, JSON.stringify(review));
    console.log('Reviewing ' + source + ' (' + count + ' findings) for ' + site.origin + '. Stop with Ctrl+C when finished.');
    return;
  }

  if (!existsSync(receipt)) throw new Error('Run workers:review first');
  const review = JSON.parse(readFileSync(receipt, 'utf8'));
  checkReview(review, site, fingerprint('dist'), gitBranch);
  // Isolate the upload from any new builds started while Wrangler runs.
  const snapshot = mkdtempSync('.astro/workers-upload-');
  const upload = join(snapshot, 'assets');
  cpSync('dist', upload, { recursive: true });
  checkReview(review, site, fingerprint(upload), gitBranch);
  if (action === 'deploy') {
    await verifyWorkerUpload(review, upload, process.env.HF_SITE_DEPLOY_AUTHORIZATION);
    checkReview(review, site, fingerprint(upload), gitBranch);
  }
  const config = join(snapshot, 'wrangler.json');
  writeFileSync(config, JSON.stringify({
    name: site.name,
    compatibility_date: '2026-11-27',
    workers_dev: true,
    preview_urls: false,
    assets: { directory: './assets', not_found_handling: '404-page' },
  }));
  console.log(action + ' ' + site.origin);
  execFileSync('pnpm', wranglerArgs(config, action), { stdio: 'inherit' });
}

export function wranglerArgs(config, action) {
  if (action !== 'deploy' && action !== 'dry-run') throw new Error('Invalid deployment action');
  const args = ['dlx', '--allow-build=esbuild,workerd', 'wrangler@4.169.1', 'deploy', '--config', config];
  if (action === 'dry-run') args.push('--dry-run');
  return args;
}

if (import.meta.main) await main();
