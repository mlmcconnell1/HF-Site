import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVerification, stageVerifiedAssets } from './lib/package-assets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.env.FINDINGS_SOURCE ?? 'content';
const packages = await runVerification({ root, source, directory: process.env.FINDINGS_DIR });
await stageVerifiedAssets({ root, packages });
console.log(`Asset sync complete: staged verified assets for ${packages.length} ${source} package(s) into fresh dist/.`);
