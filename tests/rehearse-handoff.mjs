// Offline companion to HF-Publish/rehearse.py. No Wrangler invocation or network destination.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { buildSnapshot, prepareSnapshot, roles, startServer } from '../scripts/isolated-preview.mjs';
import { checkReview, destination, fingerprint, retainReview } from '../scripts/pages.mjs';
import { buildReceipt, checkRollbackSelection, deploymentHistory } from '../scripts/lib/deployment.mjs';
import { frozenRelease } from '../scripts/lib/upload-evidence.mjs';

const [mode, state, input, extra] = process.argv.slice(2);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const load = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, data) => writeFile(path, JSON.stringify(data), { flag: 'wx' });

async function inspectArtifact(dist, version, release) {
  const { server } = startServer('publication', { dist, version }, { port: 0 });
  try {
    await once(server, 'listening');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const origin = `http://127.0.0.1:${server.address().port}/`;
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
      const body = await page.locator('body').innerText();
      assert.match(body, /edited wording/);
      assert.doesNotMatch(body, /alternative wording|original wording/);
      // Only the preview renderer rewrites the synthetic archive URL to a local route.
      const provenance = await load(join(release, 'site-findings/sample-south/provenance.json'));
      const archive = new URL(provenance.bundle.public_url);
      assert.equal(archive.href, 'https://example.org/evidence/sample-south.tar.gz');
      assert.ok(await page.locator(`a[href="${archive.href}"]`).count(), 'missing frozen evidence link');
      const evidencePath = join(release, 'evidence/sample-south.tar.gz');
      const expectedEvidence = await readFile(evidencePath);
      const evidence = await fetch(new URL(archive.pathname, origin), { redirect: 'error' });
      assert.equal(evidence.status, 200);
      assert.equal(sha(Buffer.from(await evidence.arrayBuffer())), sha(expectedEvidence), 'frozen sample-south evidence is retained byte-for-byte');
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

async function checkPreview(role, snapshot, withdrawn, expected = {}) {
  const { server } = startServer(role, snapshot, { port: 0 });
  try {
    await once(server, 'listening');
    async function get(path, status = 200) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'error' });
      assert.equal(response.status, status, path);
      if (status === 200) {
        assert.equal(response.headers.get('x-preview-role'), role);
        assert.equal(response.headers.get('x-preview-version'), snapshot.version);
        assert.match(response.headers.get('x-robots-tag'), /noindex/);
      }
      return Buffer.from(await response.arrayBuffer());
    }
    const index = JSON.parse(await get('/findings-index.json'));
    assert.deepEqual(index.findings.map(entry => entry.slug).sort(), expected.slugs ?? ['sample-north', 'sample-south']);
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
        if (slug === 'sample-south') assert.ok(page.includes(expected.southWording ?? (role === 'research' ? 'original wording' : 'edited wording')));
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
  if (!withdrawn) await checkAlternative();
} else if (mode === 'review') {
  await reviewFrozen();
} else if (mode === 'simulate') {
  await simulate();
} else {
  throw new Error('Expected previews, review or simulate');
}

async function checkAlternative() {
  const researchRoot = dirname(input);
  const attempts = (await readdir(researchRoot)).filter(name => name.startsWith('attempt-'));
  const matches = [];
  for (const name of attempts) {
    const candidatePath = join(researchRoot, name, 'collection.json');
    const marker = await load(candidatePath);
    if (Object.hasOwn(marker.candidates, 'sample-south/alternative')) matches.push(candidatePath);
  }
  assert.equal(matches.length, 1, 'exactly one alternative sample-south collection');
  const alternative = await buildSnapshot('research', dirname(matches[0]), join(state, 'alternative-review'));
  await checkPreview('research', alternative, false, { slugs: ['sample-south'], southWording: 'alternative wording' });
}

async function reviewFrozen() {
  const release = frozenRelease(join(input, 'site-findings'), extra);
  const { checkout, target, source } = await prepareSnapshot('publication', input, state);
  assert.equal(sha(source.markerBytes), extra);
  const site = destination('production');
  const env = { ...process.env, FINDINGS_SOURCE: 'content', FINDINGS_DIR: target,
    PUBLIC_SITE_ORIGIN: site.origin, CI: '1', HF_SITE_PREVIEW_ROLE: '', HF_SITE_ATLAS_DIR: '' };
  delete env.CLOUDFLARE_API_TOKEN;
  execFileSync(process.execPath, ['scripts/build.mjs', '--isolated-preview'], { cwd: checkout, env, stdio: 'inherit' });
  const dist = join(checkout, 'dist');
  const index = await load(join(dist, 'findings-index.json'));
  const review = { ...site, release, count: index.findings.length, source: 'content', digest: fingerprint(dist) };
  const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
  checkReview(review, site, fingerprint(dist), branch);
  const retained = retainReview(review, dist, join(state, 'retained'));
  checkReview(review, site, fingerprint(join(retained.retained, 'assets')), branch);
  await save(join(state, 'worker-review.json'), retained);
  assert.equal(sha(await readFile(source.markerPath)), extra);
  await save(join(state, 'review.json'), { release_id: basename(input), manifest_sha256: extra,
    artifact_sha256: review.digest, site_revision: release.site_revision });
}

async function simulate() {
  const review = await load(join(state, 'worker-review.json'));
  const spec = await load(input);
  assert.deepEqual(Object.keys(spec).sort(), ['action', 'deployed_at', 'previous_sha256']);
  const snapshot = join(review.retained, 'assets');
  assert.equal(fingerprint(snapshot), review.digest);
  const store = join(dirname(state), 'releases');
  const history = deploymentHistory(store);
  assert.equal(spec.previous_sha256, history.length ? sha(await readFile(join(store, 'current.json'))) : null);
  if (spec.action === 'rollback') {
    checkRollbackSelection(review, history);
  }
  await inspectArtifact(snapshot, review.digest, dirname(review.release.directory));
  assert.equal(fingerprint(snapshot), review.digest);
  await save(extra, buildReceipt({ review, action: spec.action, previousSha256: spec.previous_sha256,
    deployedAt: spec.deployed_at, workerVersion: 'synthetic-local-only' }));
}
