import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkReview, destination, fingerprint, wranglerArgs } from '../scripts/pages.mjs';

const production = destination('production');
const preview = destination('preview');
const review = { ...production, digest: 'abc', source: 'content', count: 2 };

test('preview is separate from production and can run locally without credentials', () => {
  assert.equal(preview.origin, 'https://hf-site-preview.hhp-lab.workers.dev');
  assert.equal(production.origin, 'https://hf-site.hhp-lab.workers.dev');
  assert.throws(() => destination('prod'));
  checkReview({ ...preview, source: 'fixtures', digest: 'abc' }, preview, 'abc', 'topic');
  checkReview(review, production, 'abc', 'main');
});

for (const [name, patch, branch = 'main'] of [
  ['fixture source', { source: 'fixtures' }],
  ['empty production', { count: 0 }],
  ['changed worker', { name: 'other' }],
  ['changed target', { target: 'preview' }],
  ['changed output', { digest: 'def' }],
  ['changed origin', { origin: preview.origin }],
  ['preview receipt', preview],
  ['non-main checkout', {}, 'topic'],
]) {
  test('refuse ' + name, () => {
    assert.throws(() => checkReview({ ...review, ...patch }, production, 'abc', branch));
  });
}

test('dry run uses the same config and cannot upload', () => {
  const deploy = wranglerArgs('snapshot/wrangler.json', 'deploy');
  assert.deepEqual(deploy.slice(-3), ['deploy', '--config', 'snapshot/wrangler.json']);
  assert.deepEqual(wranglerArgs('snapshot/wrangler.json', 'dry-run'), [...deploy, '--dry-run']);
  assert.throws(() => wranglerArgs('config', 'dryrun'));
});

test('fingerprint covers headers, additional files and rejects links', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pages-test-'));
  const headers = join(dir, '_headers');
  writeFileSync(headers, 'a');
  const initial = fingerprint(dir);
  writeFileSync(headers, 'b');
  const changed = fingerprint(dir);
  assert.notEqual(initial, changed);
  writeFileSync(join(dir, 'extra'), 'b');
  assert.notEqual(changed, fingerprint(dir));
  symlinkSync(headers, join(dir, 'link'));
  assert.throws(() => fingerprint(dir), /link/);
});
