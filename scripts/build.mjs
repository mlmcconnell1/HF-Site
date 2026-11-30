import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { resolveSourceMode } from './source-mode.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { source, forwardedArgs } = resolveSourceMode({
  command: 'build',
  args: process.argv.slice(2),
  root,
});
if (forwardedArgs.length > 0) {
  throw new Error(`Unexpected build arguments: ${forwardedArgs.join(' ')}`);
}

const run = (label, entry, ...args) => {
  const result = spawnSync(process.execPath, [resolve(root, entry), ...args], {
    cwd: root,
    env: { ...process.env, FINDINGS_SOURCE: source },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
};

run('Package verification hook', 'scripts/verify-packages.mjs');
run('Astro build', 'node_modules/astro/bin/astro.mjs', 'build');
run('Asset sync hook', 'scripts/sync-assets.mjs');
run('Pagefind indexing', 'node_modules/pagefind/lib/runner/bin.cjs', '--site', 'dist');
