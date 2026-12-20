import test from 'node:test';
import assert from 'node:assert/strict';
import { activePublicBackingNotes, renderBackingNote } from '../src/lib/backing-notes.ts';
import { runVerification } from '../scripts/lib/package-assets.mjs';

const note = {
  finding: 'sample-finding', note_id: 'analysis-note', revision: 2,
  path: 'backing-notes/analysis-note/r2.md', sha256: 'a'.repeat(64),
  investigations: ['replay-check@1'], assets: ['backing-notes/analysis-note/assets/results.csv'],
  investigation_records: [{ id: 'replay-check', revision: 1, method: 'Test replay', software: { runner: '1' }, replay_inputs: [{ reference: 'inputs.csv', sha256: 'b'.repeat(64) }], results: [], evidence: [] }],
};
const bytes = (value) => new TextEncoder().encode(value);
const markdown = `---\nschema: hhp-backing-notes/v1\nfinding: analysis-note\nrevision: 2\ninvestigations:\n  - replay-check@1\n---\n\n# Investigation\n\n| Step | Result |\n| --- | --- |\n| Replay | Matched |\n\n[Download results](assets/results.csv)\n`;

test('renders verified note contents, tables, stable headings, and verified attachment URLs', async () => {
  const files = new Map([[note.path, bytes(markdown)], [note.assets[0], bytes('step,result\nreplay,matched\n')]]);
  const result = await renderBackingNote('sample-finding', note, files);
  assert.match(result.html, /id="user-content-analysis-note-2-0-investigation"/);
  assert.match(result.html, /<table>/);
  assert.match(result.html, /href="\/findings\/sample-finding\/backing-notes\/analysis-note\/assets\/results.csv"/);
  const secondCopy = await renderBackingNote('sample-finding', note, files, '1');
  assert.match(secondCopy.html, /id="user-content-analysis-note-2-1-investigation"/);
});

test('local fragment links resolve within the pinned note', async () => {
  const files = new Map([[note.path, bytes(markdown + '\n[Back](#investigation)')], [note.assets[0], bytes('value')]]);
  assert.match((await renderBackingNote('sample', note, files)).html, /href="#user-content-analysis-note-2-0-investigation"/);
  files.set(note.path, bytes(markdown + '\n[Broken](#missing)'));
  await assert.rejects(renderBackingNote('sample', note, files), /target does not exist/);
});

test('rejects missing, mismatched, and unverified attachment files', async () => {
  await assert.rejects(renderBackingNote('sample-finding', note, new Map()), /file is missing/);
  const mismatch = bytes(markdown.replace('revision: 2', 'revision: 3'));
  await assert.rejects(renderBackingNote('sample-finding', note, new Map([
    [note.path, mismatch], [note.assets[0], bytes('step,result\nreplay,matched\n')],
  ])), /does not match/);
  const missingAsset = new Map([[note.path, bytes(markdown)]]);
  await assert.rejects(renderBackingNote('sample-finding', note, missingAsset), /safe asset/);
});

test('renders the on-disk fixture with pinned investigation evidence and verified local image', async () => {
  const fixture = (await runVerification({ root: process.cwd(), source: 'fixtures' })).find((item) => item.slug === 'fixture-verdict-change');
  assert.ok(fixture);
  const fixtureNote = fixture.provenance.backing_notes[0];
  assert.equal(fixtureNote.finding, 'synthetic-effect');
  const result = await renderBackingNote('fixture-verdict-change', fixtureNote, fixture.verifiedFiles);
  assert.match(result.html, /<img[^>]+\/findings\/fixture-verdict-change\/backing-notes\/referral-timing\/assets\/interval\.svg/);
  assert.match(result.html, /href="\/findings\/fixture-verdict-change\/backing-notes\/referral-timing\/assets\/estimate\.csv"/);
  assert.match(result.investigations[0].method, /regression/);
  assert.equal(result.investigations[0].replay_inputs[0].sha256, 'ec8fe14196a83396824fd3fb0a384d917e263f575beac0808adf9fa6fabddb6d');
  assert.equal(result.investigations[0].results[0].row_selector.term, 'synthetic_measure');
});

test('rejects note links outside the verified attachment set', async () => {
  const files = new Map([
    [note.path, bytes(markdown.replace('assets/results.csv', '../provenance.json'))],
    [note.assets[0], bytes('step,result\nreplay,matched\n')],
  ]);
  await assert.rejects(renderBackingNote('sample-finding', note, files), /escapes its allowed root|target does not exist/);
});

test('only active, nonprivate findings expose notes', () => {
  assert.deepEqual(activePublicBackingNotes([note], 'retracted'), []);
  assert.deepEqual(activePublicBackingNotes([note], 'superseded'), []);
  assert.deepEqual(activePublicBackingNotes([note], 'active', 'private'), []);
  assert.deepEqual(activePublicBackingNotes([note], 'active'), [note]);
});
