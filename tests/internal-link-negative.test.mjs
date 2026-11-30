import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('internal link checker resolves nested relative links but rejects escapes from output root', async () => {
  const scratch = await mkdtemp(resolve(tmpdir(), 'hhp-internal-links-'));
  const output = resolve(scratch, 'dist');
  const nested = resolve(output, 'findings/a');
  await mkdir(nested, { recursive: true });
  await mkdir(resolve(output, 'assets'), { recursive: true });
  await writeFile(resolve(output, 'assets/logo.svg'), '<svg></svg>');
  await writeFile(resolve(nested, 'index.html'), '<a href="../../assets/logo.svg">logo</a>');

  const valid = spawnSync('python3', ['scripts/check-internal-links.py', output], { cwd: projectRoot, encoding: 'utf8' });
  assert.equal(valid.status, 0, valid.stderr);

  await writeFile(resolve(scratch, 'outside.html'), '<html></html>');
  await writeFile(resolve(nested, 'index.html'), '<a href="../../../outside.html">escape</a>');
  const escaped = spawnSync('python3', ['scripts/check-internal-links.py', output], { cwd: projectRoot, encoding: 'utf8' });
  assert.notEqual(escaped.status, 0);
  assert.match(escaped.stderr, /path escapes output directory/);
});
