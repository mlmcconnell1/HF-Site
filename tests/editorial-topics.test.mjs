import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { studyWindows, topicCards, topicPaths } from '../src/lib/editorial-topics.ts';
import { defaultTopicAssignments, resolveTopicMap } from '../src/lib/topic-map.ts';
import { cardInterpretation } from '../src/lib/markdown.ts';

const fixture = JSON.parse(await readFile(new URL('./fixtures/topic-map.synthetic.json', import.meta.url), 'utf8'));

test('cards keep the entire authored interpretation or defer to the full record', () => {
  const body = '## Our interpretation\n\nFirst judgment.\n\nAnother view.';
  assert.deepEqual(cardInterpretation(body + '\n\n## Methods\n\nData.'), ['First judgment.', 'Another view.']);
  assert.deepEqual(cardInterpretation(body + '\n\n- A qualification'), []);
  assert.deepEqual(cardInterpretation('## For researchers\n\n' + body), []);
  assert.deepEqual(cardInterpretation('## Results\n\nUncertain.'), []);
});

test('study timing follows the comparison windows and only links available peers', () => {
  const current = 'shelter-beds-one-year-lag';
  const peers = [{ slug: 'shelter-capacity-after-prior-unsheltered-rise' }, { slug: 'shelter-beds-same-year' }];
  assert.deepEqual(studyWindows(current, peers).map(([, label]) => label),
    ['Same year', 'Following year', 'After a prior rise']);
  assert.deepEqual(studyWindows(current, []), []);
  assert.deepEqual(studyWindows('unmapped', peers), []);
});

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
