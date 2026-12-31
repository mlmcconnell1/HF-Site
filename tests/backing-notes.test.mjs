import test from 'node:test';
import assert from 'node:assert/strict';
import { activePublicBackingNotes, backingNoteTitle, renderBackingNote } from '../src/lib/backing-notes.ts';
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

test('multi-note titles use verified question text and preserve authored heading fragments', async () => {
  const first = {
    ...note,
    note_id: 'question-one',
    path: 'backing-notes/question-one/r1.md',
    revision: 1,
    investigations: [],
    investigation_records: [],
    assets: [],
  };
  const source = `---\nschema: hhp-backing-notes/v1\nfinding: question-one\nrevision: 1\nquestion: Does the estimate survive the alternate fit?\ninvestigations: []\n---\n\n## Does the estimate survive the alternate fit?\n\nThis account checks whether the result depends on the fitted specification.\n\n## Comparison\n\nThe alternate fit is included for context.\n\n[Return to the question](#does-the-estimate-survive-the-alternate-fit)\n`;
  const files = new Map([[first.path, bytes(source)]]);
  assert.equal(backingNoteTitle(first, files), 'Does the estimate survive the alternate fit?');
  const result = await renderBackingNote('sample-finding', first, files, '0');
  assert.match(result.html, /<h2 id="user-content-question-one-1-0-does-the-estimate-survive-the-alternate-fit">/);
  assert.match(result.html, /href="#user-content-question-one-1-0-does-the-estimate-survive-the-alternate-fit"/);
  assert.deepEqual(result.investigations, []);
  assert.deepEqual(result.attachments, []);
});

test('renders preliminary investigation records without inventing empty replay details', async () => {
  const preliminary = {
    ...note,
    note_id: 'preliminary-account',
    path: 'backing-notes/preliminary-account/r1.md',
    revision: 1,
    investigations: ['initial-review@1'],
    investigation_records: [{ kind: 'preliminary', id: 'initial-review', revision: 1, method: 'A concise preliminary review.' }],
    assets: [],
  };
  const source = `---\nschema: hhp-backing-notes/v1\nfinding: preliminary-account\nrevision: 1\ninvestigations:\n  - initial-review@1\nquestion: What does the preliminary review tell us?\n---\n\nA short account of the preliminary assessment.\n`;
  const result = await renderBackingNote('sample-finding', preliminary, new Map([[preliminary.path, bytes(source)]]));
  assert.equal(result.title, 'What does the preliminary review tell us?');
  assert.equal(result.investigations[0].kind, 'preliminary');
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
