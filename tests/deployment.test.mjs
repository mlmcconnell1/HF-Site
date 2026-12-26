import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { deployProduction, destination, fingerprint, retainReview } from '../scripts/pages.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { buildReceipt, checkDeploymentAuthorization, checkRollbackSelection, emitReceipt } from '../scripts/lib/deployment.mjs';

const review = { target: 'production', digest: 'c'.repeat(64), release: { release_id: 'r-123', manifest_sha256: 'a'.repeat(64), site_revision: 'b'.repeat(40) } };
const setup = (action = 'deploy') => {
  const receipt = buildReceipt({ action, review, workerVersion: 'worker-v1', previousSha256: null, deployedAt: '2026-01-02T00:00:00Z' });
  const authorization = { decision: 'authorize', action, target: 'production', release_id: review.release.release_id, manifest_sha256: review.release.manifest_sha256, site_revision: review.release.site_revision, artifact_sha256: review.digest, previous_sha256: null, authorized_by: 'Reviewer', authorized_at: '2026-01-01T00:00:00Z' };
  return { receipt, authorization };
};

test('receipt emitted only as unique private handoff after successful live checks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hf-receipt-'));
  const c = setup();
  checkDeploymentAuthorization(c.authorization, c.receipt, 'production');
  const first = emitReceipt(dir, c.receipt, c.authorization);
  const second = emitReceipt(dir, c.receipt, c.authorization);
  assert.notEqual(first, second);
  assert.equal(readdirSync(dir).length, 2);
  assert.deepEqual(JSON.parse(readFileSync(first, 'utf8')), c);
});

test('failed upload or live checks cannot produce a receipt', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hf-receipt-fail-'));
  const c = setup();
  for (const receipt of [{ ...c.receipt, upload: 'fail' }, { ...c.receipt, live_checks: 'fail' }]) assert.throws(() => emitReceipt(dir, receipt, c.authorization));
  assert.equal(readdirSync(dir).length, 0);
});

test('deploy authorization is action, target, artifact and parent specific', () => {
  const c = setup();
  checkDeploymentAuthorization(c.authorization, c.receipt, 'production');
  for (const key of ['action', 'target', 'release_id', 'manifest_sha256', 'site_revision', 'artifact_sha256', 'previous_sha256']) assert.throws(() => checkDeploymentAuthorization({ ...c.authorization, [key]: 'wrong' }, c.receipt, 'production'));
});

test('rollback requires an explicitly selected previously verified artifact and rollback authorization', () => {
  const c = setup('rollback');
  checkDeploymentAuthorization(c.authorization, c.receipt, 'production');
  const history = [{ release_id: 'newer' }, { ...c.receipt }];
  checkRollbackSelection(review, history);
  assert.throws(() => checkRollbackSelection(review, []), /history/);
  assert.throws(() => checkRollbackSelection(review, [c.receipt]), /history/);
  assert.throws(() => checkDeploymentAuthorization({ ...c.authorization, action: 'deploy' }, c.receipt, 'production'));
});

test('only successful uploads with matching live bodies and headers emit a rollback handoff', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'hf-worker-review-'));
  const source = mkdtempSync(join(tmpdir(), 'hf-worker-site-'));
  writeFileSync(join(source, 'index.html'), 'reviewed');
  writeFileSync(join(source, '404.html'), 'missing');
  writeFileSync(join(source, '_headers'), "/*\n  Content-Security-Policy: default-src 'self'\n\n");
  const retained = retainReview({ ...review, ...destination('production'), digest: fingerprint(source) }, source, dir);
  writeFileSync(join(source, 'index.html'), 'new build');
  const assets = join(retained.retained, 'assets');
  const grant = { ...setup('rollback').authorization, artifact_sha256: retained.digest };
  const invoke = (run, auth = grant) => deployProduction(retained, assets, 'rollback', auth, run);
  const upload = () => 'Current Version ID: 12345678-1234-1234-1234-123456789abc';
  let failure;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    const missing = url.pathname !== '/';
    return new Response(missing ? 'missing' : failure === 'bytes' ? 'stale' : 'reviewed', {
      status: missing ? 404 : 200,
      headers: failure === 'headers' ? {} : { 'content-security-policy': "default-src 'self'" },
    });
  });
  await assert.rejects(invoke(() => assert.fail('unauthorized'), { ...grant, action: 'deploy' }), /authorization/);
  await assert.rejects(invoke(() => { throw new Error('Wrangler failed'); }), /Wrangler failed/);
  await assert.rejects(invoke(() => 'unknown'), /version/);
  failure = 'bytes';
  await assert.rejects(invoke(upload), /bytes differ/);
  failure = 'headers';
  await assert.rejects(invoke(upload), /header/);
  assert.deepEqual(readdirSync(retained.retained).sort(), ['assets', 'review.json']);
  failure = null;
  const { receipt, authorization } = JSON.parse(readFileSync(await invoke(upload)));
  assert.deepEqual(authorization, grant);
  assert.equal(receipt.artifact_sha256, retained.digest);
  assert.equal(receipt.action, 'rollback');
  const first = { ...grant, action: 'deploy', previous_sha256: null };
  const path = await deployProduction(retained, assets, 'deploy', first, upload);
  const deployment = JSON.parse(readFileSync(path));
  assert.equal(deployment.receipt.action, 'deploy');
  assert.equal(deployment.receipt.previous_sha256, null);
  assert.deepEqual(deployment.authorization, first);
});
