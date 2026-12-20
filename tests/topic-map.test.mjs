import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaultTopicAssignments, resolveTopicMap } from '../src/lib/topic-map.ts';

const fixture = JSON.parse(await readFile(new URL('./fixtures/topic-map.synthetic.json', import.meta.url), 'utf8'));
const relatedQuestionsSource = await readFile(new URL('../src/components/RelatedQuestions.astro', import.meta.url), 'utf8');

test('adds the shared-sample qualification only for the actual same-year and lag pair', () => {
  assert.match(relatedQuestionsSource, /selectedSlugs\.has\('shelter-beds-same-year'\) && selectedSlugs\.has\('shelter-beds-one-year-lag'\)/);
  assert.match(relatedQuestionsSource, /samples vary and can overlap\. They are not independent replications\./);
  assert.match(relatedQuestionsSource, /selected\.length > 0/);
  assert.match(relatedQuestionsSource, /overflow-wrap: anywhere/);
});

test('resolves one finding and ordered approved related questions with qualifications', () => {
  const result = resolveTopicMap(fixture.inventory, { 'beds-outdoors': fixture.assignments['beds-outdoors'] });
  assert.equal(result.size, 1);
  assert.deepEqual(result.get('beds-outdoors').related.map(({ slug }) => slug), ['beds-total', 'prior-living', 'shelter-capacity']);
  assert.equal(result.get('beds-outdoors').related[0].question, 'What happens to total homelessness counts?');
  assert.match(result.get('beds-outdoors').related[0].qualifications[0], /annual prevalence/);
});

test('allows partial and complete mappings, shared topics, reciprocal ordered links and unmapped older findings', () => {
  assert.equal(resolveTopicMap(fixture.inventory, fixture.assignments).size, 4);
  assert.equal(resolveTopicMap(fixture.inventory, {}).size, 0);
  assert.equal(resolveTopicMap(fixture.inventory, fixture.assignments).get('beds-total').primary, 'shelter-and-temporary-housing');
  assert.deepEqual(resolveTopicMap(fixture.inventory, fixture.assignments).get('beds-total').related.map(({ slug }) => slug), ['beds-outdoors', 'shelter-capacity']);
  assert.deepEqual(resolveTopicMap(fixture.inventory, fixture.assignments).get('shelter-capacity').related.map(({ slug }) => slug), ['beds-outdoors', 'beds-total', 'prior-living']);
  assert.ok(fixture.inventory.some(({ slug }) => slug === 'older-unmapped'));
});

test('rejects invalid topics, duplicate topics or targets, self-links, missing, inactive and private targets', () => {
  const bad = (assignment) => assert.throws(() => resolveTopicMap(fixture.inventory, { 'beds-outdoors': assignment }));
  bad({ primary: 'made-up', related: [] });
  bad({ primary: 'shelter-and-temporary-housing', other: ['made-up'], related: [] });
  bad({ primary: 'shelter-and-temporary-housing', other: ['understanding-the-numbers', 'understanding-the-numbers'], related: [] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['beds-total', 'beds-total'] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['beds-outdoors'] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['absent'] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['replaced'] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['withdrawn'] });
  bad({ primary: 'shelter-and-temporary-housing', related: ['preview'] });
});

test('does not allow retracted, superseded or private mapping sources', () => {
  for (const slug of ['replaced', 'withdrawn', 'preview']) {
    assert.throws(() => resolveTopicMap(fixture.inventory, { [slug]: { primary: 'shelter-and-temporary-housing', related: [] } }));
  }
});

test('default selection fits single and partial inventories and prunes retired relationships', () => {
  const defaults = (inventory) => defaultTopicAssignments(inventory, fixture.assignments);
  const single = fixture.inventory.filter(({ slug }) => slug === 'beds-outdoors');
  assert.deepEqual([...resolveTopicMap(single, defaults(single)).keys()], ['beds-outdoors']);
  assert.deepEqual(resolveTopicMap(single, defaults(single)).get('beds-outdoors').related, []);

  const partial = fixture.inventory.filter(({ slug }) => ['beds-outdoors', 'beds-total', 'replaced', 'withdrawn', 'preview'].includes(slug));
  const result = resolveTopicMap(partial, defaults(partial));
  assert.deepEqual([...result.keys()], ['beds-outdoors', 'beds-total']);
  assert.deepEqual(result.get('beds-outdoors').related.map(({ slug }) => slug), ['beds-total']);
  assert.deepEqual(result.get('beds-total').related.map(({ slug }) => slug), ['beds-outdoors']);
});

test('rejects blank approved answers instead of returning empty related copy', () => {
  const inventory = fixture.inventory.map((finding) => finding.slug === 'beds-total' ? { ...finding, headline_text: '  ' } : finding);
  assert.throws(() => resolveTopicMap(inventory, { 'beds-outdoors': fixture.assignments['beds-outdoors'] }), /no approved answer/);
});
