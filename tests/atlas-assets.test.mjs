import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { stageAtlas, verifyAtlas } from '../scripts/lib/atlas-assets.mjs';
import { groupLocalities } from '../src/lib/localities.ts';

const AREA_COUNT = 108;

test('localities sort by state and metro and share one map across state lines', () => {
  const washington = { id:'augmented-47900', name:'Washington-Arlington-Alexandria, DC-VA-MD-WV' };
  const baltimore = { id:'augmented-12580', name:'Baltimore-Columbia-Towson, MD' };
  const groups = groupLocalities([washington, baltimore]);
  assert.deepEqual(groups.map(group => group.name), ['District of Columbia','Maryland','Virginia','West Virginia']);
  assert.deepEqual(groups.find(group => group.code === 'MD').areas, [baltimore, washington]);
  for (const group of groups) assert.ok(group.areas.includes(washington));
  for (const name of ['Denver', 'Denver, XX']) {
    assert.throws(() => groupLocalities([{id:'augmented-19740', name}]), /state code/);
  }
});
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function createAtlas() {
  const directory = await mkdtemp(join(tmpdir(), 'hhp-study-atlas-'));
  const firstAreaId = 'augmented-89987';
  const index = Buffer.from(`<!doctype html><a href="${firstAreaId}.html">Area 1</a>`);
  const js = Buffer.from('document.documentElement.dataset.ready = "true";');
  const css = Buffer.from('body { color: #111; }');
  const areas = [];
  await writeFile(join(directory, 'index.html'), index);
  await writeFile(join(directory, 'atlas.js'), js);
  await writeFile(join(directory, 'atlas.css'), css);
  for (let number = 1; number <= AREA_COUNT; number += 1) {
    const cbsa = String(90000 - (number * 13));
    const areaId = `augmented-${cbsa}`;
    const filename = `${areaId}.html`;
    const bytes = Buffer.from(`<!doctype html><a href="index.html">Atlas</a><h1 id="area">Area ${number}</h1>`);
    await writeFile(join(directory, filename), bytes);
    areas.push({ area_id: areaId, area_name: `Area ${number}`, anchor_cbsa: cbsa, sha256: sha256(bytes),
      in_annual_sample: number !== 1, biennial_coverage: number === 1, footnote: number === 1 ? 'Release note' : '' });
  }
  const manifest = {
    schema_version: 2,
    area_count: AREA_COUNT,
    annual_sample_count: AREA_COUNT - 1,
    areas,
    index_sha256: sha256(index),
    assets: { 'atlas.js': sha256(js), 'atlas.css': sha256(css) },
  };
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
  return { directory, manifest };
}

test('verifies all manifest pages and forwards producer notes to the directory', async () => {
  const { directory } = await createAtlas();
  const { files, areas } = await verifyAtlas(directory);
  assert.equal(areas.length, AREA_COUNT);
  assert.deepEqual(areas[0], { id: 'augmented-89987', name: 'Area 1', inSample: false, footnote: 'Release note' });
  assert.equal(files.size, AREA_COUNT + 3);
  assert.ok(files.has('index.html'));
  assert.ok(files.has('atlas.js'));
  assert.ok(files.has('atlas.css'));
  assert.ok(files.has('augmented-88726.html'));
});

test('map footnotes keep the supplied reason once, including for areas in the annual sample', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hhp-map-notes-'));
  const footnote = 'Counts < 3 & gaps';
  const escaped = 'Counts &lt; 3 &amp; gaps';
  const areas = [
    {id:'augmented-11111', inSample:false, footnote},
    {id:'augmented-22222', inSample:true, footnote},
    {id:'augmented-33333', inSample:true, footnote:''},
  ];
  const files = new Map(areas.map(area => [area.id + '.html', Buffer.from(
    `<h1>Metro</h1><section class="card map-card"><svg></svg></section><aside><span class="sample">${area.inSample ? 'In' : 'Outside'} annual sample</span>${area.footnote ? '<small>' + escaped + '</small>' : ''}</aside>`
  )]));
  await stageAtlas({root, files, areas});
  for (const area of areas) {
    const name = area.id + '.html';
    const html = await readFile(join(root, 'dist/study-areas', name), 'utf8');
    if (!area.footnote) {
      assert.equal(html, files.get(name).toString());
      continue;
    }
    assert.equal(html.split(escaped).length, 2);
    assert.match(html, /href="#coverage-note"/);
    assert.match(html, /<\/svg><footer .*id="coverage-note".*<\/footer><\/section>/);
    assert.doesNotMatch(html, /<small>/);
    assert.ok(files.get(name).toString().includes('<small>'));
  }
});

test('rejects incomplete sample metadata', async () => {
  const { directory, manifest } = await createAtlas();
  manifest.areas[0].footnote = '';
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifyAtlas(directory), /missing footnote/);
  manifest.area_count++;
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifyAtlas(directory), /area_count/);
});

test('rejects a bad file digest, unexpected files, and non-relative page links', async () => {
  const { directory, manifest } = await createAtlas();
  manifest.areas[0].sha256 = '0'.repeat(64);
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifyAtlas(directory), /SHA-256 does not match/);

  const extraDirectory = await mkdtemp(join(tmpdir(), 'hhp-study-atlas-extra-'));
  const extra = await createAtlas();
  await cp(extra.directory, extraDirectory, { recursive: true });
  await writeFile(join(extraDirectory, 'unlisted.txt'), 'not part of the atlas');
  await assert.rejects(verifyAtlas(extraDirectory), /unexpected: unlisted.txt/);

  const linked = await createAtlas();
  const index = Buffer.from('<!doctype html><a href="https://example.com/">external</a>');
  await writeFile(join(linked.directory, 'index.html'), index);
  linked.manifest.index_sha256 = sha256(index);
  await writeFile(join(linked.directory, 'manifest.json'), JSON.stringify(linked.manifest));
  await assert.rejects(verifyAtlas(linked.directory), /non-relative link/);
});
