import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { topicCards, topicPaths } from '../src/lib/editorial-topics.ts';
import { defaultTopicAssignments, resolveTopicMap } from '../src/lib/topic-map.ts';

const fixture = JSON.parse(await readFile(new URL('./fixtures/topic-map.synthetic.json', import.meta.url), 'utf8'));

test('topic pages list only populated topics and group each finding once', () => {
  const resolved = resolveTopicMap(fixture.inventory, fixture.assignments);
  assert.deepEqual(topicPaths(resolved), ['shelter-and-temporary-housing', 'geography-and-migration', 'understanding-the-numbers']);
  const shelter = topicCards(resolved, 'shelter-and-temporary-housing');
  assert.deepEqual(shelter.map(({ finding }) => finding.slug), ['beds-outdoors', 'beds-total', 'shelter-capacity']);
  assert.equal(topicCards(resolved, 'understanding-the-numbers').length, 2);
});

test('sparse and empty mappings do not create empty topic destinations', () => {
  const single = fixture.inventory.filter(({ slug }) => slug === 'beds-outdoors');
  const sparse = resolveTopicMap(single, defaultTopicAssignments(single, fixture.assignments));
  assert.deepEqual(topicPaths(sparse), ['shelter-and-temporary-housing', 'understanding-the-numbers']);
  assert.deepEqual(topicCards(sparse, 'shelter-and-temporary-housing').map(({ finding }) => finding.slug), ['beds-outdoors']);
  assert.deepEqual(topicPaths(resolveTopicMap(fixture.inventory, {})), []);
});
