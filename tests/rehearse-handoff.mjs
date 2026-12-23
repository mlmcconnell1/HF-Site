// Offline companion to HF-Publish/rehearse.py. No Wrangler invocation or network destination.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { chromium } from '@playwright/test';
import { buildSnapshot, prepareSnapshot, roles, startServer } from '../scripts/isolated-preview.mjs';
import { checkReview, destination, fingerprint } from '../scripts/pages.mjs';

const [mode, state, input, extra] = process.argv.slice(2);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const load = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, data) => writeFile(path, JSON.stringify(data), { flag: 'wx' });

async function inspectArtifact(dist, version) {
  const { server } = startServer('publication', { dist, version });
  try {
    await once(server, 'listening');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const origin = 'http://127.0.0.1:4322/';
      await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      await page.goto(origin);
      const matches = await page.evaluate(async () => {
        const index = await import('/pagefind/pagefind.js');
        const result = await index.search('south');
        return Promise.all(result.results.map(async item => (await item.data()).url));
      });
      assert.ok(matches.includes('/findings/sample-south/') && matches.includes('/backing-notes/sample-south/'));
      await page.goto(origin + 'findings/sample-south/');
      assert.equal(await page.locator('.preview-notice').count(), 0);
      assert.ok((await page.locator('body').innerText()).includes('edited wording'));
      const notice = (await load(join(dist, 'findings-index.json'))).findings
        .find(item => item.slug === 'sample-north').status === 'retracted';
      for (const path of ['backing-notes/sample-north/', 'evidence/sample-north.tar.gz']) {
        const response = await fetch(origin + path, { redirect: 'error' });
        assert.equal(response.status, notice ? 404 : 200);
        await response.arrayBuffer();
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
}

async function checkPreview(role, snapshot, withdrawn) {
  const { server } = startServer(role, snapshot);
  try {
    await once(server, 'listening');
    async function get(path, status = 200) {
      const response = await fetch(`http://127.0.0.1:${roles[role].port}${path}`, { redirect: 'error' });
      assert.equal(response.status, status, path);
      if (status === 200) {
        assert.equal(response.headers.get('x-preview-role'), role);
        assert.equal(response.headers.get('x-preview-version'), snapshot.version);
        assert.match(response.headers.get('x-robots-tag'), /noindex/);
      }
      return Buffer.from(await response.arrayBuffer());
    }
    const index = JSON.parse(await get('/findings-index.json'));
    assert.deepEqual(index.findings.map(entry => entry.slug).sort(), ['sample-north', 'sample-south']);
    for (const { slug, status } of index.findings) {
      const page = (await get(`/findings/${slug}/`)).toString();
      assert.ok(page.includes(roles[role].label));
      const notice = withdrawn && slug === 'sample-north';
      assert.equal(status, notice ? 'retracted' : 'active');
      const note = `/backing-notes/${slug}/`;
      const asset = `/findings/${slug}/backing-notes/${slug}/assets/table.csv`;
      const download = `/evidence/${slug}.tar.gz`;
      if (notice) {
        assert.match(page, /Synthetic withdrawal notice/);
        assert.ok(!page.includes(note) && !page.includes(download));
        for (const path of [note, asset, download]) await get(path, 404);
      } else {
        assert.ok(page.includes(`href="${note}"`) && page.includes(`href="${download}"`));
        assert.ok((await get(note)).toString().includes(`href="${asset}"`));
        const checkout = join(snapshot.attempt, 'checkout');
        const provenance = await load(join(checkout, 'content/findings', slug, 'provenance.json'));
        assert.equal(sha(await get(asset)), provenance.asset_sha256[`backing-notes/${slug}/assets/table.csv`]);
        assert.equal(sha(await get(download)), sha(await readFile(join(checkout, 'public', download))));
        if (slug === 'sample-south') assert.ok(page.includes(role === 'research' ? 'original wording' : 'edited wording'));
      }
    }
    for (const path of ['/inputs/sample-north/publication.yaml', '/versions.json', '/approval.json', '/current.json']) {
      await get(path, 404);
    }
  } finally {
    server.close();
  }
}

if (mode === 'previews') {
  const plan = await load(extra);
  const withdrawn = !plan.evidence.some(item => item.path === 'sample-north.tar.gz');
  const snapshots = await Promise.all([buildSnapshot('research', input, state), buildSnapshot('publication', extra, state)]);
  await Promise.all([checkPreview('research', snapshots[0], withdrawn), checkPreview('publication', snapshots[1], withdrawn)]);
  await save(join(state, 'previews.json'), snapshots);
} else if (mode === 'review') {
  const { checkout, target, source } = await prepareSnapshot('publication', input, state);
  assert.equal(sha(source.markerBytes), extra);
  const site = destination('production');
  const env = { ...process.env, FINDINGS_SOURCE: 'content', FINDINGS_DIR: target,
    PUBLIC_SITE_ORIGIN: site.origin, CI: '1', HF_SITE_PREVIEW_ROLE: '', HF_SITE_ATLAS_DIR: '' };
  delete env.CLOUDFLARE_API_TOKEN;
  execFileSync(process.execPath, ['scripts/build.mjs', '--isolated-preview'], { cwd: checkout, env, stdio: 'inherit' });
  const dist = join(checkout, 'dist');
  const index = await load(join(dist, 'findings-index.json'));
  const review = { ...site, count: index.findings.length, source: 'content', digest: fingerprint(dist) };
  const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
  checkReview(review, site, fingerprint(dist), branch);
  const snapshot = join(state, 'simulated-upload');
  await cp(dist, snapshot, { recursive: true, errorOnExist: true, force: false });
  checkReview(review, site, fingerprint(snapshot), branch);
  assert.equal(sha(await readFile(source.markerPath)), extra);
  await save(join(state, 'review.json'), { release_id: basename(input), manifest_sha256: extra,
    artifact_sha256: review.digest, site_revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() });
} else if (mode === 'simulate') {
  const review = await load(join(state, 'review.json'));
  const spec = await load(input);
  assert.deepEqual(Object.keys(spec).sort(), ['action', 'deployed_at', 'previous_sha256']);
  const snapshot = join(state, 'simulated-upload');
  assert.equal(fingerprint(snapshot), review.artifact_sha256);
  assert.ok(['deploy', 'rollback'].includes(spec.action));
  await inspectArtifact(snapshot, review.artifact_sha256);
  assert.equal(fingerprint(snapshot), review.artifact_sha256);
  await save(extra, { ...review, ...spec, worker_version: 'synthetic-local-only', upload: 'pass', live_checks: 'pass' });
} else {
  throw new Error('Expected previews, review or simulate');
}
