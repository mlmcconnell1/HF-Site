import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runVerification } from '../scripts/lib/package-assets.mjs';
import { projectEvidenceRecord } from '../src/lib/discovery-projection.mjs';
import { citationSource } from '../src/lib/site-routes.ts';

test('citation addresses distinguish public releases from local and hosted previews', t => {
  const original = process.env;
  t.after(() => { process.env = original; });
  const path = '/findings/study/';
  for (const [source, role, origin, published] of [
    ['content', '', 'https://research.example.org', true],
    ['content', '', '', false],
    ['content', '', 'http://localhost:4321', false],
    ['content', 'research', 'https://research.example.org', false],
    ['content', 'publication', 'https://research.example.org', false],
    ['fixtures', '', 'https://research.example.org', false],
  ]) {
    process.env = { ...original, PUBLIC_SITE_ORIGIN: origin, SITE_URL: '', HF_SITE_PREVIEW_ROLE: role, FINDINGS_SOURCE: source };
    const { url, warning } = citationSource('study');
    assert.equal(url, published ? origin + path : path);
    assert.equal(Boolean(warning), !published);
  }
});

const schema = JSON.parse(await readFile(new URL('../docs/site-evidence-discovery.schema.json', import.meta.url)));
const packages = await runVerification({ root: process.cwd(), source: 'fixtures' });
const sample = packages.find(item => item.slug === 'fixture-verdict-change');

test('all records preserve the released identity, history and claim links', () => {
  for (const item of packages) {
    const page = item.frontmatter;
    const doc = projectEvidenceRecord(item, page);
    assert.deepEqual(Object.keys(doc).sort(), [...schema.$defs.record.required].sort());
    assert.deepEqual(doc.revision, doc.history.at(-1));
    assert.equal(doc.status, page.status);
    if (page.status === 'retracted') {
      assert.equal(doc.evidence, null);
      assert.deepEqual(doc.claims, []);
      assert.deepEqual(doc.backing_notes, []);
      continue;
    }
    assert.equal(doc.evidence.release.run_id, doc.revision.run_id);
    assert.equal(doc.evidence.release.manifest_sha256, doc.revision.manifest_sha256);
    assert.deepEqual(doc.claims.map(c => c.claim), page.findings.map(f => f.claim));
    for (const claim of doc.claims) for (const {figure, data} of claim.evidence) {
      assert.equal(data.selector.finding_id, claim.id);
      for (const asset of [figure, data]) {
        assert.equal(asset.sha256, item.provenance.asset_sha256[asset.url.slice(doc.canonical_url.length)]);
      }
    }
    assert.doesNotMatch(JSON.stringify(doc), /publications\//);
  }
});

test('multiple notes for one claim have distinct revision links in publication order', () => {
  const item = packages.find(record => record.slug === 'fixture-mixed');
  const doc = projectEvidenceRecord(item, item.frontmatter);
  const notes = item.provenance.backing_notes;
  assert.equal(notes.length, 3);
  assert.deepEqual(doc.backing_notes.map(note => note.url),
    notes.map(note => `/backing-notes/fixture-mixed/#note-${note.note_id}-${note.revision}`));
  for (const note of doc.backing_notes) {
    assert.equal(note.finding, 'synthetic-effect');
    assert.match(note.url, new RegExp(schema.$defs.note.properties.url.pattern));
  }
  assert.deepEqual(projectEvidenceRecord(item, {...item.frontmatter, status: 'superseded'}).backing_notes, []);
});

test('note identity is distinct from publication and claim IDs', () => {
  const doc = projectEvidenceRecord(sample, sample.frontmatter);
  assert.deepEqual(doc.backing_notes, [{finding: 'synthetic-effect', note_id: 'referral-timing', revision: 2, url: '/backing-notes/fixture-verdict-change/'}]);
  assert.equal(doc.history.length, 2);
  assert.match(doc.revision.change_note, /changed/);
});

test('rejects private and inconsistent release data', () => {
  assert.throws(() => projectEvidenceRecord(sample, {...sample.frontmatter, distribution_status: 'private'}), /Private/);
  const page = structuredClone(sample.frontmatter);
  page.history.at(-1).run_id = 'other';
  assert.throws(() => projectEvidenceRecord(sample, page), /Release identity/);
});
