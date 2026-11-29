import { existsSync, lstatSync, readdirSync } from 'node:fs';

const publicFindings = new URL('../public/findings', import.meta.url);
if (existsSync(publicFindings) &&
    (!lstatSync(publicFindings).isDirectory() || readdirSync(publicFindings).length > 0)) {
  throw new Error('public/findings must be empty until verified asset staging is implemented');
}

console.log('Asset sync hook: verified asset staging is pending.');
