import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, validatePackageRewrite } from '../scripts/check-content-pr.mjs';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const changedPair = (slug) => [`content/findings/${slug}/index.md`, `content/findings/${slug}/provenance.json`];

async function fixture(slug) {
  const source = await readFile(resolve(projectRoot, `fixtures/findings/${slug}/index.md`), 'utf8');
  return parseFrontmatter(source, `${slug} index.md`);
}

test('allows a complete new publication with the required coupled files', async () => {
  const next = await fixture('fixture-supports');
  assert.doesNotThrow(() => validatePackageRewrite({
    slug: next.slug,
    previous: null,
    next,
    changedPaths: changedPair(next.slug),
  }));
});

test('allows an existing publication whose history preserves and extends the previous events', async () => {
  const previous = await fixture('fixture-supports');
  const next = structuredClone(previous);
  next.published_at = '2026-12-01T18:00:00Z';
  next.history.push({
    published_at: next.published_at,
    run_id: 'synthetic-fixture-supports-run-002',
    manifest_sha256: 'd'.repeat(64),
    headline_verdict: next.headline_verdict,
    lock_status: next.lock_status,
    status: next.status,
    change_note: null,
  });
  assert.doesNotThrow(() => validatePackageRewrite({
    slug: next.slug,
    previous,
    next,
    changedPaths: changedPair(next.slug),
  }));
});

test('allows complete redaction with asset removal and only the dated status projection', async () => {
  const previous = await fixture('fixture-supports');
  const next = {
    publication_format_version: 1,
    slug: previous.slug,
    status: 'retracted',
    published_at: '2026-12-01T18:00:00Z',
    change_note: 'Distribution permission was withdrawn.',
    history: [
      ...previous.history.map(({ published_at, status }) => ({ published_at, status })),
      { published_at: '2026-12-01T18:00:00Z', status: 'retracted', change_note: 'Distribution permission was withdrawn.' },
    ],
  };
  assert.doesNotThrow(() => validatePackageRewrite({
    slug: next.slug,
    previous,
    next,
    changedPaths: changedPair(next.slug),
    deletedPaths: ['data/old.csv', 'figures/old.svg'],
  }));
});

test('rejects partial package edits without index/provenance coupling', async () => {
  const next = await fixture('fixture-supports');
  const previous = await fixture('fixture-supports');
  assert.throws(() => validatePackageRewrite({
    slug: next.slug,
    previous,
    next,
    changedPaths: [`content/findings/${next.slug}/index.md`],
  }), /provenance\.json must be rewritten/);
});

test('allows a regenerated package to omit an obsolete asset and include multiple new publication events', async () => {
  const previous = await fixture('fixture-supports');
  const next = structuredClone(previous);
  next.published_at = '2026-12-01T18:00:00Z';
  next.history.push(
    { ...next.history.at(-1), published_at: '2026-11-30T18:00:00Z' },
    { ...next.history.at(-1), published_at: next.published_at },
  );
  assert.doesNotThrow(() => validatePackageRewrite({
    slug: next.slug,
    previous,
    next,
    changedPaths: changedPair(next.slug),
    deletedPaths: ['figures/old.svg'],
  }));
});

test('rejects a tombstone that drops or changes a prior safe history projection', async () => {
  const previous = await fixture('fixture-supports');
  const next = {
    slug: previous.slug,
    status: 'retracted',
    published_at: '2026-12-01T18:00:00Z',
    change_note: 'Distribution permission was withdrawn.',
    history: [{ published_at: '2026-12-01T18:00:00Z', status: 'retracted', change_note: 'Distribution permission was withdrawn.' }],
  };
  assert.throws(() => validatePackageRewrite({
    slug: next.slug,
    previous,
    next,
    changedPaths: changedPair(next.slug),
    deletedPaths: ['data/old.csv'],
  }), /preserve the prior projection/);
});
