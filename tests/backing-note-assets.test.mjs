import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { runVerification } from '../scripts/lib/package-assets.mjs';
import { verifiedBackingNoteAssets } from '../scripts/lib/backing-note-assets.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = async () => (await runVerification({ root, source: 'fixtures' }))
  .find((item) => item.slug === 'fixture-verdict-change');

test('selects only digest-verified attachment bytes for active public notes', async () => {
  const selected = verifiedBackingNoteAssets(await load());
  assert.equal(selected.length, 2);
  assert.ok(selected.every(({ path }) => path.startsWith('backing-notes/referral-timing/assets/')));
  assert.equal(selected.some(({ path }) => path.endsWith('.md') || path.endsWith('.json')), false);
});

test('accepts qualified bundle samples only under the samples directory', async () => {
  const item = await load();
  const note = item.provenance.backing_notes[0];
  const path = note.path.replace(/\.md$/, '.json');
  const original = item.verifiedFiles.get(path).toString();
  const replay = note.investigation_records[0].replay_inputs[0];
  const prior = replay.reference;
  for (const reference of ['samples/subst_fd@base.parquet', 'samples/../x@base.parquet',
    'samples/x@../base.parquet', 'assets/x@base.parquet', 'samples/x@base.csv']) {
    const bytes = Buffer.from(original.replace(JSON.stringify(prior), JSON.stringify(reference)));
    replay.reference = reference;
    item.verifiedFiles.set(path, bytes);
    item.provenance.asset_sha256[path] = createHash('sha256').update(bytes).digest('hex');
    if (reference === 'samples/subst_fd@base.parquet') assert.equal(verifiedBackingNoteAssets(item).length, 2);
    else assert.throws(() => verifiedBackingNoteAssets(item), /invalid path or digest/);
  }
});

test('does not select notes for inactive or private distributions', async () => {
  const inactive = await load();
  inactive.frontmatter.status = 'superseded';
  assert.deepEqual(verifiedBackingNoteAssets(inactive), []);
  const privateItem = await load();
  privateItem.provenance.bundle.distribution_status = 'private';
  assert.deepEqual(verifiedBackingNoteAssets(privateItem), []);
  const privatePage = await load();
  privatePage.frontmatter.distribution_status = 'private';
  assert.deepEqual(verifiedBackingNoteAssets(privatePage), []);
});

test('shared investigation pins must agree even when both note digests are valid', async () => {
  const item = await load();
  const put = (path, bytes) => {
    item.verifiedFiles.set(path, bytes);
    const digest = createHash('sha256').update(bytes).digest('hex');
    item.provenance.asset_sha256[path] = digest;
    return digest;
  };
  const original = item.provenance.backing_notes[0];
  const metadataPath = original.path.replace('.md', '.json');
  // Read the canonical bytes to preserve their key order.
  const copy = JSON.parse(item.verifiedFiles.get(metadataPath));
  const rename = path => path.replace('referral-timing', 'timing-check');
  copy.note_id = 'timing-check';
  copy.path = rename(original.path);
  copy.sha256 = put(copy.path, Buffer.from(rename(item.verifiedFiles.get(original.path).toString())));
  copy.assets = original.assets.map(path => {
    put(rename(path), item.verifiedFiles.get(path));
    return rename(path);
  });
  item.provenance.backing_notes.push(copy);
  put(rename(metadataPath), Buffer.from(JSON.stringify(copy)));
  assert.equal(verifiedBackingNoteAssets(item).length, 4);
  copy.investigation_records[0].method = 'Another method';
  put(rename(metadataPath), Buffer.from(JSON.stringify(copy)));
  assert.throws(() => verifiedBackingNoteAssets(item), /conflicting shared investigation/);
});

test('rejects an attachment whose retained bytes do not match the provenance digest', async () => {
  const item = await load();
  const attachment = item.provenance.backing_notes[0].assets[0];
  item.verifiedFiles.set(attachment, Buffer.from('changed'));
  assert.throws(() => verifiedBackingNoteAssets(item), /source changed after verification/);
});

test('rejects note record edits that do not match canonical metadata', async () => {
  const item = await load();
  item.provenance.backing_notes[0].assets = ['backing-notes/referral-timing/r2.md'];
  assert.throws(() => verifiedBackingNoteAssets(item), /canonical metadata mismatch/);
});
