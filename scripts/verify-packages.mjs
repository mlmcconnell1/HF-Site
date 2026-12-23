import { runVerification } from './lib/package-assets.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.env.FINDINGS_SOURCE ?? 'content';

try {
  const packages = await runVerification({ root, source, directory: process.env.FINDINGS_DIR, release: true });
  console.log(`Package verification passed: ${packages.length} ${source} package(s).`);
} catch (error) {
  console.error(`Package verification failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
