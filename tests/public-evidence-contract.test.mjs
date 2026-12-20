import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../docs/', import.meta.url);
const types = ['finding', 'related-set', 'unavailable-source', 'correction', 'retraction'];
const digest = /^[a-f0-9]{64}$/;

test('v1 schema is valid JSON and declares a closed versioned envelope', async () => {
  const schema = JSON.parse(await readFile(new URL('public-evidence-contract-v1.schema.json', root), 'utf8'));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.properties.public_evidence_contract_version.const, 1);
  assert.deepEqual(schema.required, ['public_evidence_contract_version', 'record_type', 'record']);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.record_type.enum, ['finding', 'related_set', 'unavailable_source', 'correction', 'retraction']);
});

for (const [filename, recordType] of types.map((name) => [`public-evidence-contract-v1/${name}.json`, name.replaceAll('-', '_')])) {
  test(`${recordType} example has the v1 envelope and required identity`, async () => {
    const example = JSON.parse(await readFile(new URL(filename, root), 'utf8'));
    assert.equal(example.public_evidence_contract_version, 1);
    assert.equal(example.record_type, recordType);
    assert.ok(example.record && typeof example.record === 'object');
    if (recordType === 'finding') {
      const finding = example.record;
      assert.equal(finding.finding_id, finding.backing_note.finding);
      assert.equal(finding.run.run_id.length > 0, true);
      assert.ok(finding.claim_address.row_ids.length > 0);
      assert.match(finding.run.manifest_sha256, digest);
      assert.match(finding.data_refs[0].sha256, digest);
      assert.match(finding.method_ref.sha256, digest);
      const note = finding.backing_note;
      assert.match(note.sha256, digest);
      assert.deepEqual(note.investigations, note.investigation_records.map(({ id, revision }) => `${id}@${revision}`));
      assert.equal(note.revision, 2);
      assert.equal(note.investigations[0], 'shelter-intervals@1');
      assert.equal(note.investigations[1], 'shelter-placebo@3');
      for (const item of note.investigation_records) assert.ok(item.results?.length || item.evidence?.length);
      const [row] = note.investigation_records[0].results;
      assert.equal(row.run_id, finding.run.run_id);
      assert.equal(row.variant, finding.claim_address.variant_id);
      assert.ok(finding.claim_address.row_ids.includes(row.row_selector.result_row_id));
      const markdownDigest = createHash('sha256').update(note.markdown, 'utf8').digest('hex');
      assert.equal(note.sha256, markdownDigest);
    }
    if (recordType === 'retraction') {
      assert.equal(example.record.status, 'retracted');
      assert.equal('claim' in example.record, false);
      assert.equal('row_ids' in example.record, false);
    }
  });
}

test('contract documentation names responsibilities and append-only note lifecycle', async () => {
  const markdown = await readFile(new URL('public-evidence-contract-v1.md', root), 'utf8');
  for (const phrase of ['HF-Analysis', 'HF-Publish', 'HF-Site', 'shelter-beds-same-year', 'id@revision', 'claim_address', 'row_ids', 'method_ref']) {
    assert.ok(markdown.includes(phrase), `missing contract topic: ${phrase}`);
  }
});
