import test from 'node:test';
import assert from 'node:assert/strict';
import { independentReviewInstructions } from '../src/lib/independent-review.ts';

const origin = 'https://homelessnessfacts.org';
const single = { slug: 'one-study', title: 'A study', question: 'Does the estimate hold?', publishedAt: '2026-12-20', runId: 'run-one' };
const paired = { slug: 'two-study', title: 'B study', question: 'Does the comparison hold?', publishedAt: '2026-12-19', runId: 'run-two' };

test('single instructions include portable citation, canonical URLs, date and run', () => {
  const instructions = independentReviewInstructions([single], origin);
  assert.match(instructions, /Review scope \(one finding\)/);
  assert.match(instructions, /https:\/\/homelessnessfacts\.org\/findings\/one-study\//);
  assert.match(instructions, /Evidence: https:\/\/homelessnessfacts\.org\/findings\/one-study\/evidence\.json/);
  assert.match(instructions, /Published 2026-12-20\. Run run-one\./);
  assert.match(instructions, /Please cite this review scope:/);
  assert.match(instructions, /Separate verified claims from unresolved claims/);
});

test('paired instructions cite each finding and use general review guidance', () => {
  const instructions = independentReviewInstructions([single, paired], origin);
  assert.match(instructions, /Review scope \(2 findings\)/);
  assert.match(instructions, /https:\/\/homelessnessfacts\.org\/findings\/one-study\/evidence\.json/);
  assert.match(instructions, /https:\/\/homelessnessfacts\.org\/findings\/two-study\/evidence\.json/);
  assert.match(instructions, /Published 2026-12-19\. Run run-two\./);
  assert.match(instructions, /cite this review scope/);
  assert.doesNotMatch(instructions, /shelter/i);
  assert.match(instructions, /sample overlap/);
  assert.match(instructions, /source limits/);
  assert.match(instructions, /plausible alternative explanations/);
  assert.match(instructions, /Explain disagreements/);
});

test('rejects empty review scope', () => {
  assert.throws(() => independentReviewInstructions([], origin), /at least one finding/);
});
