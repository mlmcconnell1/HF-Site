import assert from 'node:assert/strict';
import { appendFile, cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runVerification, snapshotExternalFindings } from '../scripts/lib/package-assets.mjs';
import { resolveSourceMode } from '../scripts/source-mode.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('an explicit local handoff selects content while fixture mode keeps its own catalog', () => {
  const directory = join(tmpdir(), 'site-findings');
  const env = { FINDINGS_DIR: directory };
  assert.deepEqual(resolveSourceMode({ command: 'dev', root, env }), {
    source: 'content', directory, forwardedArgs: [],
  });
  assert.deepEqual(resolveSourceMode({ command: 'build', args: ['--source=fixtures'], root, env }), {
    source: 'fixtures', directory: undefined, forwardedArgs: [],
  });
  assert.throws(() => resolveSourceMode({ command: 'build', root, env: { FINDINGS_DIR: 'site-findings' } }), /absolute path/);
});

test('the local snapshot preserves verified index and artifact bytes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hhp-handoff-test-'));
  const slug = 'fixture-mixed';
  await cp(join(root, 'fixtures/findings', slug), join(directory, slug), { recursive: true });
  const indexPath = 'findings-index.json';
  const index = JSON.parse(await readFile(join(root, 'fixtures/findings', indexPath), 'utf8'));
  index.findings = index.findings.filter((entry) => entry.slug === slug);
  const indexBytes = Buffer.from(JSON.stringify(index));
  await writeFile(join(directory, indexPath), indexBytes);

  const snapshot = await snapshotExternalFindings(root, directory);
  const asset = join(slug, 'data/fixture-mixed-estimates.csv');
  const expected = await readFile(join(directory, asset));
  await appendFile(join(directory, asset), '\n');

  assert.deepEqual(await readFile(join(snapshot, indexPath)), indexBytes);
  assert.deepEqual(await readFile(join(snapshot, asset)), expected);
  assert.equal((await runVerification({ root, source: 'content', directory: snapshot })).length, 1);
  await assert.rejects(runVerification({ root, source: 'content', directory }), /SHA-256 mismatch/);
});
