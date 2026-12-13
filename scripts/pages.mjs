import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseEnv } from 'node:util';
import { resolveSourceMode } from './source-mode.mjs';

const receipt = '.astro/pages-review.json';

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

export function destination(target, config) {
  const project = config.CLOUDFLARE_PAGES_PROJECT;
  if (project && !/^[a-z0-9][a-z0-9-]*$/.test(project)) throw new Error('Invalid Pages project name');
  if (target === 'preview') {
    const origin = project ? 'https://local-review.' + project + '.pages.dev' : 'http://127.0.0.1:4321';
    return { project, origin, branch: 'local-review' };
  }
  if (target !== 'production') throw new Error('Expected preview or production');
  const origin = config.PUBLIC_SITE_ORIGIN;
  if (!project || !origin || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
    throw new Error('Production requires CLOUDFLARE_PAGES_PROJECT and PUBLIC_SITE_ORIGIN (HTTPS origin without trailing slash)');
  }
  return { project, origin, branch: 'main' };
}

export function checkReview(review, destination, digest, gitBranch) {
  if (!destination.project || review.project !== destination.project || review.branch !== destination.branch ||
      review.origin !== destination.origin || review.digest !== digest) {
    throw new Error('Missing project or changed build or destination. Run pages:review again.');
  }
  if (destination.branch === 'main' && (gitBranch !== 'main' || review.source !== 'content' || !review.count)) {
    throw new Error('Production requires a nonempty content build on main');
  }
}

export async function main({ request = fetch, uploadFiles = execFileSync } = {}) {
  const [action, target = 'preview', ...extra] = process.argv.slice(2).filter(arg => arg !== '--');
  if (extra.length || !['review', 'deploy'].includes(action)) throw new Error('Unexpected Pages arguments');
  const config = { ...(existsSync('.env.pages') ? parseEnv(readFileSync('.env.pages', 'utf8')) : {}), ...process.env };
  const site = destination(target, config);
  const gitBranch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
  if (target === 'production' && gitBranch !== 'main') throw new Error('Production requires main');

  if (action === 'review') {
    const { source } = resolveSourceMode({ command: 'dev', root: process.cwd() });
    if (target === 'production' && source !== 'content') throw new Error('Production requires real findings');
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
    const review = { ...site, digest, source, count };
    if (site.project) checkReview(review, site, fingerprint('dist'), gitBranch);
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
    console.log('Reviewing ' + source + ' (' + count + ' findings). Stop with Ctrl+C when finished.');
    return;
  }

  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = config;
  if (!account || !token || !site.project) throw new Error('Configure Cloudflare credentials and project in .env.pages');
  if (!existsSync(receipt)) throw new Error('Run pages:review first');
  const review = JSON.parse(readFileSync(receipt, 'utf8'));
  checkReview(review, site, fingerprint('dist'), gitBranch);
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(account) + '/pages/projects/' + site.project;
  const response = await request(url, { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' });
  if (!response.ok || (await response.json()).result?.production_branch !== 'main') {
    throw new Error('Could not verify that the Pages production branch is main');
  }
  // Isolate the upload from any new builds started while Wrangler runs.
  const upload = mkdtempSync('.astro/pages-upload-');
  cpSync('dist', upload, { recursive: true });
  checkReview(review, site, fingerprint(upload), gitBranch);
  uploadFiles('pnpm', ['dlx', 'wrangler@4.169.1', 'pages', 'deploy', upload,
    '--project-name', site.project, '--branch', site.branch], {
    stdio: 'inherit', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, CI: '1' },
  });
}

if (import.meta.main) await main();
