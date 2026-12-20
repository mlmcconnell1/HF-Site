import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { publicationSchema } from '../src/lib/publication-schema.ts';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

async function validFixture() {
  const source = await readFile(resolve(projectRoot, 'fixtures/findings/fixture-supports/index.md'), 'utf8');
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  assert.ok(match, 'fixture has frontmatter');
  return parseAllDocuments(match[1])[0].toJS();
}

test('unsupported publication format version fails on its field', async () => {
  const fixture = await validFixture();
  fixture.publication_format_version = 2;
  const result = publicationSchema.safeParse(fixture);
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((issue) => issue.path.includes('publication_format_version')));
});

test('unknown frontmatter field fails strict schema validation', async () => {
  const fixture = await validFixture();
  fixture.unknown_publisher_field = 'must be reviewed';
  const result = publicationSchema.safeParse(fixture);
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((issue) => issue.message.includes('unknown_publisher_field')));
});

test('invalid verdict fails on its field', async () => {
  const fixture = await validFixture();
  fixture.headline_verdict = 'unrecognized_verdict';
  const result = publicationSchema.safeParse(fixture);
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((issue) => issue.path.includes('headline_verdict')));
});

test('a default verdict sentence is rejected as the authored headline', async () => {
  const fixture = await validFixture();
  fixture.headline_text = "The data can't settle this.";
  const result = publicationSchema.safeParse(fixture);
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((issue) => issue.path.includes('headline_text') && issue.message.includes('authored')));
});
