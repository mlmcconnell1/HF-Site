import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveFindingsDirectory } from './source-mode.mjs';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const source = process.argv[2] ?? process.env.FINDINGS_SOURCE ?? 'content';
const output = resolve(projectRoot, process.argv[3] ?? 'dist');
if (!['content', 'fixtures'].includes(source)) throw new Error('Usage: check-source-build.mjs <content|fixtures> [output-dir]');

const indexHtml = await readFile(resolve(output, 'findings/index.html'), 'utf8');
const findingSlugs = (await readdir(resolve(output, 'findings'), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && !['status', 'verdict'].includes(entry.name))
  .map((entry) => entry.name);
const fixtureSlugs = (await readdir(resolve(projectRoot, 'fixtures/findings'), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const fixtureIndex = JSON.parse(await readFile(resolve(projectRoot, 'fixtures/findings/findings-index.json'), 'utf8'));
const expectedFixtureSlugs = fixtureIndex.findings.map((finding) => finding.slug).sort();
const renderedText = indexHtml
  .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&middot;|&#183;|&#x0*b7;/gi, '·')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/\s+/g, ' ')
  .trim();

if (expectedFixtureSlugs.length !== 11 || fixtureSlugs.length !== 11) {
  throw new Error(`expected the 11 committed fixture routes; index has ${expectedFixtureSlugs.length}, packages have ${fixtureSlugs.length}`);
}
if (JSON.stringify([...fixtureSlugs].sort()) !== JSON.stringify(expectedFixtureSlugs)) {
  throw new Error('fixture directories do not match the publication index');
}

if (source === 'fixtures') {
  const missing = expectedFixtureSlugs.filter((slug) => !findingSlugs.includes(slug));
  const unexpected = findingSlugs.filter((slug) => !expectedFixtureSlugs.includes(slug));
  if (missing.length || unexpected.length) throw new Error(`fixture route mismatch; missing: ${missing.join(', ') || 'none'}; unexpected: ${unexpected.join(', ') || 'none'}`);
  if (!renderedText.includes('Preview build · Fixture findings are synthetic development and test content.')) {
    throw new Error('fixture build is missing its synthetic preview banner');
  }
} else {
  const leaked = fixtureSlugs.filter((slug) => findingSlugs.includes(slug));
  if (leaked.length) throw new Error(`content build includes fixture routes: ${leaked.join(', ')}`);
  const sourceDir = resolveFindingsDirectory(projectRoot, source, process.env.FINDINGS_DIR);
  let contentCount = 0;
  try {
    contentCount = (await readdir(sourceDir, { withFileTypes: true })).filter((entry) => entry.isDirectory()).length;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (contentCount === 0 && !indexHtml.includes('No published findings are available here yet.')) {
    throw new Error('empty content build did not render the empty publication state');
  }
  if (contentCount === 0 && /synthetic fixture|synthetic preview/i.test(indexHtml)) {
    throw new Error('empty content build presented fixture output as production content');
  }
}

console.log(`${source} output check passed (${findingSlugs.length} finding route(s)).`);
