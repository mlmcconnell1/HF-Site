import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const digestPattern = /^[a-f0-9]{64}$/;

function fail(message) {
  throw new Error(`HF_SITE_ATLAS_DIR: ${message}`);
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function regularFile(directory, name) {
  const path = join(directory, name);
  const info = await lstat(path).catch((error) => {
    if (error.code === 'ENOENT') fail(`missing ${name}`);
    throw error;
  });
  if (!info.isFile() || info.isSymbolicLink()) fail(`${name} must be a regular file`);
  return path;
}

function validateLinks(name, bytes, allowedFiles) {
  let html;
  try {
    html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail(`${name} must be UTF-8 HTML`);
  }

  for (const match of html.matchAll(/\b(?:href|src|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+))/gi)) {
    const target = match[1] ?? match[2] ?? match[3] ?? '';
    if (!target || target.startsWith('#') || target.startsWith('data:')) continue;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(target)) fail(`${name} contains a non-relative link: ${target}`);
    let pathname;
    try {
      pathname = decodeURIComponent(target.split(/[?#]/, 1)[0]);
    } catch {
      fail(`${name} contains a malformed link: ${target}`);
    }
    if (!pathname || pathname.split('/').some((part) => part === '.' || part === '..' || part === '')) fail(`${name} contains an unsafe relative link: ${target}`);
    if (!allowedFiles.has(pathname)) fail(`${name} references a file outside the atlas: ${target}`);
  }
}

/** Read and verify the exact, self-contained atlas handoff before a site build. */
export async function verifyAtlas(directory) {
  const source = resolve(directory);
  const sourceInfo = await lstat(source).catch((error) => {
    if (error.code === 'ENOENT') fail(`directory does not exist: ${source}`);
    throw error;
  });
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) fail('must be a real directory');

  const manifestPath = await regularFile(source, 'manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    fail(`manifest.json is invalid JSON: ${error.message}`);
  }
  if (!manifest || manifest.schema_version !== 2 || !Array.isArray(manifest.areas)
      || !manifest.areas.length || manifest.areas.length !== manifest.area_count) {
    fail('Expected a version 2 atlas with a nonempty areas array matching area_count');
  }
  if (manifest.areas.filter(area => area?.in_annual_sample === true).length !== manifest.annual_sample_count) {
    fail('Atlas membership disagrees with annual_sample_count');
  }
  if (!digestPattern.test(manifest.index_sha256 ?? '')) fail('manifest.json index_sha256 must be a lowercase SHA-256 digest');
  if (!manifest.assets || Array.isArray(manifest.assets) || typeof manifest.assets !== 'object'
      || JSON.stringify(Object.keys(manifest.assets).sort()) !== JSON.stringify(['atlas.css', 'atlas.js'])) {
    fail('manifest.json assets must contain exactly atlas.js and atlas.css');
  }
  const areaNames = [];
  const areaIds = new Set();
  const anchorCbsas = new Set();
  for (const [index, area] of manifest.areas.entries()) {
    if (!area || typeof area.area_id !== 'string' || !/^augmented-\d{5}$/.test(area.area_id)) fail(`areas[${index}].area_id must be augmented- followed by a five-digit CBSA`);
    if (areaIds.has(area.area_id)) fail(`manifest.json contains duplicate area_id ${area.area_id}`);
    areaIds.add(area.area_id);
    if (typeof area.anchor_cbsa !== 'string' || !/^\d{5}$/.test(area.anchor_cbsa)) fail(`areas[${index}].anchor_cbsa must be a five-digit CBSA string`);
    if (area.area_id !== `augmented-${area.anchor_cbsa}`) fail(`areas[${index}].area_id must match augmented-${area.anchor_cbsa}`);
    if (anchorCbsas.has(area.anchor_cbsa)) fail(`manifest.json contains duplicate anchor_cbsa ${area.anchor_cbsa}`);
    anchorCbsas.add(area.anchor_cbsa);
    if (typeof area.area_name !== 'string' || !area.area_name.trim()) fail(`areas[${index}].area_name must be a non-empty string`);
    if (typeof area.in_annual_sample !== 'boolean' || typeof area.footnote !== 'string'
        || typeof area.biennial_coverage !== 'boolean'
        || ((!area.in_annual_sample || area.biennial_coverage) && !area.footnote.trim())) {
      fail(`Invalid sample metadata or missing footnote for ${area.area_id}`);
    }
    areaNames.push(`${area.area_id}.html`);
  }
  const names = (await readdir(source)).sort();
  const expectedNames = ['index.html', 'manifest.json', 'atlas.js', 'atlas.css', ...areaNames].sort();
  if (JSON.stringify(names) !== JSON.stringify(expectedNames)) {
    const extras = names.filter((name) => !expectedNames.includes(name));
    const missing = expectedNames.filter((name) => !names.includes(name));
    fail(`expected index.html, manifest.json, atlas.js, atlas.css, and exactly ${manifest.area_count} manifest-listed augmented-NNNNN.html files${extras.length ? `; unexpected: ${extras.join(', ')}` : ''}${missing.length ? `; missing: ${missing.join(', ')}` : ''}`);
  }

  const files = new Map();
  const indexPath = await regularFile(source, 'index.html');
  const indexBytes = await readFile(indexPath);
  if (digest(indexBytes) !== manifest.index_sha256) fail('index.html SHA-256 does not match manifest.json index_sha256');
  files.set('index.html', indexBytes);

  for (const name of ['atlas.js', 'atlas.css']) {
    if (!digestPattern.test(manifest.assets[name] ?? '')) fail(`manifest.json assets.${name} must be a lowercase SHA-256 digest`);
    const path = await regularFile(source, name);
    const bytes = await readFile(path);
    if (digest(bytes) !== manifest.assets[name]) fail(`${name} SHA-256 does not match manifest.json assets.${name}`);
    files.set(name, bytes);
  }

  for (const [index, area] of manifest.areas.entries()) {
    if (!digestPattern.test(area.sha256 ?? '')) fail(`areas[${index}].sha256 must be a lowercase SHA-256 digest`);
    const name = `${area.area_id}.html`;
    const path = await regularFile(source, name);
    const bytes = await readFile(path);
    if (digest(bytes) !== area.sha256) fail(`${name} SHA-256 does not match areas[${index}].sha256`);
    files.set(name, bytes);
  }

  const allowedFiles = new Set(files.keys());
  for (const [name, bytes] of files) validateLinks(name, bytes, allowedFiles);
  // Use the same verified snapshot for navigation and the staged map files.
  const areas = manifest.areas.map(area => ({
    id: area.area_id, name: area.area_name, inSample: area.in_annual_sample, footnote: area.footnote,
  }));
  return { files, areas };
}

// The v2 map already carries the escaped producer note beside its sample label.
// Move it below the interactive figure without changing the source handoff.
function withMapFootnote(bytes, area) {
  const html = bytes.toString('utf8');
  const note = area.footnote.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
  const inline = `<small>${note}</small>`;
  const start = html.indexOf('<section class="card map-card"');
  const end = html.indexOf('</section>', start);
  const sidebar = html.slice(end);
  if (start < 0 || end < start || !html.includes('</h1>') || !sidebar.includes(`</span>${inline}`)) {
    fail(`Unexpected map layout or mismatched coverage note for ${area.id}`);
  }
  const footer = `<footer class="hint" id="coverage-note"><strong>* Less complete data.</strong> ${note}</footer>`;
  const marked = html.slice(0, end) + footer + sidebar.replace(inline, '');
  return Buffer.from(marked.replace('</h1>', '<sup><a href="#coverage-note" aria-label="Less complete data">*</a></sup></h1>'));
}

/** Stage verified atlas files and format the map notes in the fresh Astro output. */
export async function stageAtlas({ root, files, areas }) {
  const destination = resolve(root, 'dist/study-areas');
  const info = await lstat(destination).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (info) fail('dist/study-areas already exists; refusing to overwrite built output');
  await mkdir(destination, { recursive: true });
  const notes = new Map(areas.filter(area => area.footnote.trim()).map(area => [area.id + '.html', area]));
  for (const [name, bytes] of files) {
    const area = notes.get(name);
    await writeFile(join(destination, name), area ? withMapFootnote(bytes, area) : bytes, { flag: 'wx' });
  }
}
