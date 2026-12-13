import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkReview, destination, fingerprint } from '../scripts/pages.mjs';

const config = { CLOUDFLARE_PAGES_PROJECT: 'lab', PUBLIC_SITE_ORIGIN: 'https://lab.example.org' };
const production = destination('production', config);
const preview = destination('preview', config);
const review = { ...production, digest: 'abc', source: 'content', count: 2 };

test('preview is separate from production and can run locally without credentials', () => {
  assert.equal(destination('preview', {}).origin, 'http://127.0.0.1:4321');
  assert.equal(preview.origin, 'https://local-review.lab.pages.dev');
  assert.equal(production.branch, 'main');
  assert.throws(() => destination('production', {}));
  assert.throws(() => destination('production', { ...config, PUBLIC_SITE_ORIGIN: 'http://localhost' }));
  checkReview({ ...preview, source: 'fixtures', digest: 'abc' }, preview, 'abc', 'topic');
  checkReview(review, production, 'abc', 'main');
});

for (const [name, patch, branch = 'main'] of [
  ['fixture source', { source: 'fixtures' }],
  ['empty production', { count: 0 }],
  ['changed project', { project: 'other' }],
  ['changed output', { digest: 'def' }],
  ['changed origin', { origin: preview.origin }],
  ['preview receipt', preview],
  ['non-main checkout', {}, 'topic'],
]) {
  test('refuse ' + name, () => {
    assert.throws(() => checkReview({ ...review, ...patch }, production, 'abc', branch));
  });
}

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
