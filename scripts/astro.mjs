import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { resolveSourceMode } from './source-mode.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [command, ...args] = process.argv.slice(2);
const { source, forwardedArgs } = resolveSourceMode({ command, args, root });
const astroBin = resolve(root, 'node_modules/astro/bin/astro.mjs');
const result = spawnSync(process.execPath, [astroBin, command, ...forwardedArgs], {
  cwd: root,
  env: { ...process.env, FINDINGS_SOURCE: source },
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
