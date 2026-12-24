import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkAuthorization, checkStagedAssets, evidenceDownloads, frozenRelease, verifyWorkerUpload } from '../scripts/lib/upload-evidence.mjs';

const base = 'https://zenodo.org/records/123/files/';
const scratch = () => mkdtempSync(join(tmpdir(), 'hf-evidence-'));
const file = (path, body = '') => ({
  path, size_bytes: Buffer.byteLength(body), sha256: createHash('sha256').update(body).digest('hex'),
});
const bundle = file('result.tar.gz');
const finding = (body = '') => ({
  slug: 'example',
  frontmatter: { status: 'active', reproducibility: 'pass', distribution_status: 'full' },
  provenance: {
    reproducibility: { status: 'pass' },
    bundle: { execution_status: 'complete', distribution_status: 'full', public_url: base + bundle.path },
  },
  verifiedFiles: new Map([['index.md', Buffer.from(body)]]),
});

test('all guide siblings need approval, even when only linked from HTML', () => {
  const dir = scratch();
  const entries = [bundle];
  for (const [name, body] of [['guide.md', '[details](details.html)'], ['details.html', '<a href="run.py">run</a>']]) {
    writeFileSync(join(dir, name), body);
    entries.push(file(name, body));
  }
  const item = finding('[guide](' + base + 'guide.md?download=1)');
  assert.throws(() => evidenceDownloads([item], entries, dir), /Missing approved/);
  entries.push(file('run.py'));
  assert.equal(evidenceDownloads([item], entries, dir).get(base + 'run.py'), entries[3]);
  assert.throws(() => evidenceDownloads([item], [...entries, file('other/run.py')], dir), /Ambiguous/);
  assert.throws(() => evidenceDownloads([item], [...entries, file('extra')], dir), /Unlinked/);
  assert.throws(() => evidenceDownloads([item], [bundle, file('guide.md')], dir), /Changed evidence/);
});

test('private, incomplete, mutable and failed evidence cannot be uploaded', () => {
  for (const change of [
    item => item.provenance.reproducibility.status = 'fail',
    item => item.frontmatter.reproducibility = 'partial',
    item => item.provenance.bundle.execution_status = 'failed',
    item => item.provenance.bundle.distribution_status = 'private',
    item => item.frontmatter.distribution_status = 'private',
    item => item.provenance.bundle.public_url = 'https://sandbox.zenodo.org/files/result.tar.gz',
    item => item.provenance.bundle.public_url = 'https://zenodo.org/latest/result.tar.gz',
  ]) {
    const item = finding();
    change(item);
    assert.throws(() => evidenceDownloads([item], [bundle]), /private|versioned/);
  }
  for (const href of ['http://localhost/run.py', '/evidence/run.py', base + 'unapproved.csv']) {
    assert.throws(() => evidenceDownloads([finding('[file](' + href + ')')], [bundle]));
  }
});

test('a retraction can carry only a notice and no remaining evidence', () => {
  const item = finding();
  item.frontmatter.status = 'retracted';
  assert.throws(() => evidenceDownloads([item], []), /retraction/);
  item.provenance = { asset_sha256: {} };
  assert.equal(evidenceDownloads([item], []).size, 0);
  assert.throws(() => evidenceDownloads([item], [bundle]), /withdrawn/);
  const dir = scratch();
  const folder = join(dir, 'findings/example');
  mkdirSync(folder, { recursive: true });
  item.verifiedFiles.set('provenance.json', Buffer.from('{}'));
  writeFileSync(join(folder, 'provenance.json'), '{}');
  checkStagedAssets(dir, [item]);
  writeFileSync(join(folder, 'old.csv'), 'x');
  assert.throws(() => checkStagedAssets(dir, [item]), /Unexpected/);
  mkdirSync(join(dir, 'evidence'));
  assert.throws(() => checkStagedAssets(dir, [item]), /Raw evidence/);
});

for (const target of ['preview', 'production']) {
  test(target + ' requires authorization tied to the exact reviewed release', async () => {
    const release = { release_id: 'r-123', manifest_sha256: 'a'.repeat(64), site_revision: 'b'.repeat(40) };
    const review = { target, source: 'content', digest: 'c'.repeat(64), release };
    const auth = { ...release, action: 'deploy', decision: 'authorize', authorized_by: 'Reviewer',
      authorized_at: '2026-01-01T00:00:00Z', artifact_sha256: review.digest, previous_sha256: null, target };
    checkAuthorization(auth, review, null);
    for (const key of Object.keys(auth)) {
      assert.throws(() => checkAuthorization({ ...auth, [key]: '' }, review, null), /stale/);
    }
    assert.throws(() => checkAuthorization(auth, review, 'd'.repeat(64)), /stale/);
    await assert.rejects(verifyWorkerUpload(review, '.', undefined), /AUTHORIZATION/);
    await assert.rejects(verifyWorkerUpload({ ...review, source: 'fixtures' }, '.'), /fixture/);
    const dir = scratch();
    const authFile = join(dir, 'grant.json');
    writeFileSync(authFile, JSON.stringify(auth));
    writeFileSync(join(dir, 'versions.json'), JSON.stringify({
      request: { current_sha256: 'd'.repeat(64) }, parent_release_id: 'old',
    }));
    release.directory = join(dir, 'site-findings');
    await assert.rejects(verifyWorkerUpload(review, dir, authFile), /different deployment/);
  });
}
test('unfrozen content and production fixtures fail before network access', async () => {
  assert.throws(() => frozenRelease('content/findings', 'a'.repeat(64)), /frozen/);
  await assert.rejects(verifyWorkerUpload({ source: 'fixtures', target: 'production' }, '.'), /fixture/);
});

test('fixture preview accepts only verified fixture assets without a release', async () => {
  const dir = scratch();
  const { runVerification, stageVerifiedAssets } = await import('../scripts/lib/package-assets.mjs');
  const packages = await runVerification({ root: process.cwd(), source: 'fixtures' });
  const output = join(dir, 'dist');
  mkdirSync(join(output, 'findings'), { recursive: true });
  copyFileSync('fixtures/findings/findings-index.json', join(output, 'findings-index.json'));
  await stageVerifiedAssets({ root: dir, packages });
  const review = { target: 'preview', source: 'fixtures' };
  await verifyWorkerUpload(review, output);
  writeFileSync(join(output, 'findings/private.csv'), 'unexpected');
  await assert.rejects(verifyWorkerUpload(review, output), /Unexpected/);
});
