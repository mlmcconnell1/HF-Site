import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { resolveSourceMode } from './source-mode.mjs';
import { snapshotExternalFindings } from './lib/package-assets.mjs';
import { stageAtlas, verifyAtlas } from './lib/atlas-assets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { source, directory, forwardedArgs } = resolveSourceMode({
  command: 'build',
  args: process.argv.slice(2),
  root,
});
// Only the throwaway preview checkout and offline rehearsal render unapproved inputs.
const isolated = forwardedArgs.length === 1 && forwardedArgs[0] === '--isolated-preview'
  && directory === resolve(root, 'content/findings') && !existsSync(resolve(root, '.git'))
  && existsSync(resolve(root, 'public/evidence'));
if (forwardedArgs.length > 0 && !isolated) {
  throw new Error(`Unexpected build arguments: ${forwardedArgs.join(' ')}`);
}

const env = { ...process.env, FINDINGS_SOURCE: source };
delete env.HF_SITE_ATLAS_AVAILABLE;
delete env.HF_SITE_ATLAS_AREAS;
if (directory) env.FINDINGS_DIR = await snapshotExternalFindings(root, directory, { release: !isolated });
const atlasDirectory = process.env.HF_SITE_ATLAS_DIR?.trim();
if (atlasDirectory && !atlasDirectory.startsWith('/')) {
  throw new Error('HF_SITE_ATLAS_DIR must be an absolute path to the verified local atlas directory');
}
const atlas = atlasDirectory ? await verifyAtlas(atlasDirectory) : null;
if (atlas) {
  env.HF_SITE_ATLAS_AVAILABLE = '1';
  env.HF_SITE_ATLAS_AREAS = JSON.stringify(atlas.areas);
}

const run = (label, entry, ...args) => {
  const result = spawnSync(process.execPath, [resolve(root, entry), ...args], {
    cwd: root,
    env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
};

if (!directory) run('Package verification hook', 'scripts/verify-packages.mjs');
run('Astro build', 'node_modules/astro/bin/astro.mjs', 'build');
if (atlas) await stageAtlas({ root, ...atlas });
run('Asset sync hook', 'scripts/sync-assets.mjs');
run('Pagefind indexing', 'node_modules/pagefind/lib/runner/bin.cjs', '--site', 'dist');
