import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { Server } from 'node:http';
import { identifySource, rewritePreviewLinks, roles, serve, startServer } from '../scripts/isolated-preview.mjs';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const origin = ({ server }) => `http://127.0.0.1:${server.address().port}`;

// Assert the requested addresses without taking ports from an active editorial preview.
function useTestPorts(t, ports) {
  const listen = Server.prototype.listen;
  t.mock.method(Server.prototype, 'listen', function (port, host) {
    assert.equal(port, ports.shift());
    assert.equal(host, '127.0.0.1');
    return listen.call(this, 0, host);
  });
}
async function makeInput(role) {
  const root = await mkdtemp(join(tmpdir(), 'hf-preview-roundtrip-'));
  await mkdir(join(root, 'site-findings', 'sample'), { recursive: true });
  await mkdir(join(root, 'evidence'));
  const page = Buffer.from('---\nslug: sample\nstatus: active\n---\n# Synthetic example\n');
  const bundle = { public_url: 'https://example.test/evidence/sample.dat', run_id: 'run', manifest_sha256: digest('manifest') };
  const provenance = Buffer.from(JSON.stringify({ bundle }));
  const index = Buffer.from(JSON.stringify({ publication_format_version: 1, findings: [{ slug: 'sample' }] }));
  const evidence = Buffer.from('synthetic evidence bytes');
  await writeFile(join(root, 'site-findings', 'sample', 'index.md'), page);
  await writeFile(join(root, 'site-findings', 'sample', 'provenance.json'), provenance);
  await writeFile(join(root, 'site-findings', 'findings-index.json'), index);
  await writeFile(join(root, 'evidence', 'sample.dat'), evidence);
  if (role === 'research') {
    await mkdir(join(root, 'inputs'));
    const files = {
      'site-findings/findings-index.json': digest(index),
      'site-findings/sample/index.md': digest(page),
      'site-findings/sample/provenance.json': digest(provenance),
      'evidence/sample.dat': digest(evidence),
    };
    const candidate = { slug: 'sample', run_id: bundle.run_id, manifest_sha256: bundle.manifest_sha256, urls: [bundle.public_url], evidence: ['evidence/sample.dat'] };
    await writeFile(join(root, 'collection.json'), JSON.stringify({ candidates: { 'study/variant': candidate }, files, routes: { [bundle.public_url]: 'evidence/sample.dat' } }));
  } else {
    const records = (items) => Object.entries(items).map(([path, value]) => ({ path, sha256: digest(value), size_bytes: value.length }));
    const plan_sha256 = digest('synthetic');
    await writeFile(join(root, 'release-manifest.json'), JSON.stringify({ workflow_version: '1', release_format_version: 1, plan_sha256, release_id: 'r-' + plan_sha256.slice(0, 20), finding_slugs: ['sample'], findings: records({ 'findings-index.json': index, 'sample/index.md': page, 'sample/provenance.json': provenance }), evidence: records({ 'sample.dat': evidence }) }));
  }
  return root;
}

async function makeSixDownloadInput(urlOverrides = {}) {
  const root = await mkdtemp(join(tmpdir(), 'hf-preview-six-downloads-'));
  await mkdir(join(root, 'site-findings', 'alpha'), { recursive: true });
  await mkdir(join(root, 'site-findings', 'beta'), { recursive: true });
  await mkdir(join(root, 'evidence', 'alpha'), { recursive: true });
  await mkdir(join(root, 'evidence', 'beta'), { recursive: true });
  await mkdir(join(root, 'inputs'));
  const downloads = [
    { slug: 'alpha', name: 'same-year.tar.gz', url: 'https://archive.example.org/records/1717/files/same-year.tar.gz?download=1&version=2026' },
    { slug: 'alpha', name: 'annual-modules.tar.gz', url: 'https://archive.example.org/records/1717/files/annual-modules.tar.gz?download=1' },
    { slug: 'alpha', name: 'annual.py', url: 'https://archive.example.org/records/1717/files/annual.py?download=1' },
    { slug: 'alpha', name: 'same-year-wcr.svg', url: 'https://archive.example.org/records/1717/files/same-year-wcr.svg?download=1' },
    { slug: 'alpha', name: 'same-year-wcr.csv', url: 'https://archive.example.org/records/1717/files/same-year-wcr.csv?download=1' },
    { slug: 'alpha', name: 'same-year-comparisons.csv', url: 'https://archive.example.org/records/1717/files/same-year-comparisons.csv?download=1' },
    { slug: 'beta', name: 'same-year.tar.gz', url: 'https://archive.example.org/records/2828/files/same-year.tar.gz?download=1&version=2026' },
  ].map(item => ({ ...item, url: urlOverrides[`${item.slug}/${item.name}`] ?? item.url }));
  const files = Object.create(null);
  const routes = Object.create(null);
  const candidates = Object.create(null);
  const findings = [{ slug: 'alpha' }, { slug: 'beta' }];
  const index = Buffer.from(JSON.stringify({ publication_format_version: 1, findings }));
  files['site-findings/findings-index.json'] = digest(index);
  await writeFile(join(root, 'site-findings/findings-index.json'), index);
  for (const slug of ['alpha', 'beta']) {
    const own = downloads.filter(item => item.slug === slug);
    const bundleDownload = own[0];
    const bundle = { public_url: bundleDownload.url, run_id: `run-${slug}`, manifest_sha256: digest(`manifest-${slug}`) };
    const page = Buffer.from(`---\nslug: ${slug}\nstatus: active\n---\n# Synthetic ${slug}\n\n${own.map(item => `[download](${item.url})`).join('\n')}\n`);
    const provenance = Buffer.from(JSON.stringify({ bundle }));
    await writeFile(join(root, 'site-findings', slug, 'index.md'), page);
    await writeFile(join(root, 'site-findings', slug, 'provenance.json'), provenance);
    const narrative = Buffer.from(own.slice(1).map(item => `[download](${item.url})`).join('\n'));
    await mkdir(join(root, 'inputs', slug), { recursive: true });
    await writeFile(join(root, 'inputs', slug, 'narrative.md'), narrative);
    files[`site-findings/${slug}/index.md`] = digest(page);
    files[`site-findings/${slug}/provenance.json`] = digest(provenance);
    files[`inputs/${slug}/narrative.md`] = digest(narrative);
    candidates[`study/${slug}`] = {
      slug, run_id: bundle.run_id, manifest_sha256: bundle.manifest_sha256,
      urls: own.map(item => item.url), evidence: own.map(item => `evidence/${slug}/${item.name}`),
    };
    for (const item of own) {
      const path = `evidence/${slug}/${item.name}`;
      const contents = Buffer.from(`synthetic bytes for ${path}`);
      await writeFile(join(root, path), contents);
      files[path] = digest(contents);
      routes[item.url] = path;
    }
  }
  await writeFile(join(root, 'collection.json'), JSON.stringify({ candidates, files, routes }));
  return { root, downloads, routes };
}

test('validates complete research and publication inventories and rejects mismatches', async () => {
  for (const role of ['research', 'publication']) {
    const root = await makeInput(role);
    assert.equal((await identifySource(role, root)).root, root);
    await assert.rejects(identifySource(role === 'research' ? 'publication' : 'research', root));
    const markerPath = join(root, roles[role].marker);
    const marker = JSON.parse(await readFile(markerPath, 'utf8'));
    if (role === 'research') marker.files['evidence/sample.dat'] = '0'.repeat(64);
    else marker.evidence[0].sha256 = '0'.repeat(64);
    await writeFile(markerPath, JSON.stringify(marker));
    await assert.rejects(identifySource(role, root), /mismatch/);
  }
});

test('six annual downloads isolate same-basename candidates and reject unsafe or misbound routes', async () => {
  const fixture = await makeSixDownloadInput();
  const source = await identifySource('research', fixture.root);
  assert.deepEqual(source.routes, Object.fromEntries(fixture.downloads.map(item => [item.url, `/${fixture.routes[item.url]}`])));
  const alpha = JSON.parse(await readFile(join(source.findingsRoot, 'alpha', 'provenance.json'), 'utf8'));
  const beta = JSON.parse(await readFile(join(source.findingsRoot, 'beta', 'provenance.json'), 'utf8'));
  assert.equal(source.routes[alpha.bundle.public_url], '/evidence/alpha/same-year.tar.gz');
  assert.equal(source.routes[beta.bundle.public_url], '/evidence/beta/same-year.tar.gz');
  assert.notEqual(source.routes[alpha.bundle.public_url], source.routes[beta.bundle.public_url]);

  const rejectMarker = async (mutate) => {
    const fixtureCase = await makeSixDownloadInput();
    const markerPath = join(fixtureCase.root, roles.research.marker);
    const marker = JSON.parse(await readFile(markerPath, 'utf8'));
    mutate(marker, fixtureCase.downloads);
    await writeFile(markerPath, JSON.stringify(marker));
    await assert.rejects(identifySource('research', fixtureCase.root));
  };
  await rejectMarker(({ routes }, [, modules]) => { delete routes[modules.url]; });
  await rejectMarker(({ routes }, [bundle]) => { routes[bundle.url] = 'evidence/beta/same-year.tar.gz'; });
  await rejectMarker(({ routes }, [, modules]) => { routes[modules.url] = 'evidence/alpha/annual.py'; });
  await rejectMarker(({ routes }, [, modules]) => { routes[modules.url] = '../evidence/alpha/annual-modules.tar.gz'; });
  await rejectMarker(({ routes }, [, modules]) => { routes[modules.url + '&extra=1'] = routes[modules.url]; });
  await rejectMarker(({ routes, candidates }, [, modules]) => {
    const changed = modules.url.replace('download=1', 'download=0');
    candidates['study/alpha'].urls[1] = changed;
    routes[changed] = routes[modules.url];
    delete routes[modules.url];
  });
  await rejectMarker(({ candidates }) => { candidates['study/alpha'].manifest_sha256 = '0'.repeat(64); });
  await writeFile(join(fixture.root, 'evidence-map.json'), JSON.stringify(fixture.routes));
  await identifySource('research', fixture.root);
  await writeFile(join(fixture.root, 'evidence-map.json'), '{}');
  await assert.rejects(identifySource('research', fixture.root), /conflicts/);
});

test('rejects unsafe download URLs even when every declaration agrees', async () => {
  for (const prefix of ['https://user@archive.example.org', 'https://localhost', 'http://archive.example.org',
    'https://archive.example.org/..', 'https://archive.example.org/%2e%2e']) {
    const { root } = await makeSixDownloadInput({ 'alpha/same-year.tar.gz': prefix + '/records/1717/files/same-year.tar.gz' });
    await assert.rejects(identifySource('research', root), /Unsafe research evidence URL/);
  }
});

test('legacy URL lists may repeat an exact local link', async () => {
  const root = await makeInput('research');
  const path = join(root, 'collection.json');
  const marker = JSON.parse(await readFile(path, 'utf8'));
  const { urls } = marker.candidates['study/variant'];
  urls.push(urls[0]);
  await writeFile(path, JSON.stringify(marker));
  assert.equal((await identifySource('research', root)).routes[urls[0]], '/evidence/sample.dat');
});

test('a verified evidence file still needs a route', async () => {
  const { root } = await makeSixDownloadInput();
  const path = join(root, 'collection.json');
  const marker = JSON.parse(await readFile(path, 'utf8'));
  const unlinked = 'evidence/alpha/unlinked.csv';
  const bytes = Buffer.from('unlinked');
  await writeFile(join(root, unlinked), bytes);
  marker.files[unlinked] = digest(bytes);
  marker.candidates['study/alpha'].evidence.push(unlinked);
  await writeFile(path, JSON.stringify(marker));
  await assert.rejects(identifySource('research', root), /incomplete/);
});

test('the rendered page must use the same query as the input narrative', async () => {
  const { root, downloads } = await makeSixDownloadInput();
  const path = join(root, 'collection.json');
  const marker = JSON.parse(await readFile(path, 'utf8'));
  const pagePath = 'site-findings/alpha/index.md';
  const page = await readFile(join(root, pagePath), 'utf8');
  const revised = Buffer.from(page.replace(downloads[1].url, downloads[1].url + '&changed=1'));
  await writeFile(join(root, pagePath), revised);
  marker.files[pagePath] = digest(revised);
  await writeFile(path, JSON.stringify(marker));
  await assert.rejects(identifySource('research', root), /narrative route mismatch/);
});

test('rewrites mapped downloads in rendered HTML and index and finding discovery JSON', async () => {
  const fixture = await makeSixDownloadInput();
  const source = await identifySource('research', fixture.root);
  const dist = await mkdtemp(join(tmpdir(), 'hf-preview-rewrite-'));
  await mkdir(join(dist, 'findings', 'alpha'), { recursive: true });
  const annual = fixture.downloads.filter(item => item.slug === 'alpha');
  const hrefs = annual.map(item => `<a href="${item.url.replaceAll('&', '&amp;')}">${item.name}</a>`).join('')
    + `<a href="${annual[0].url.replaceAll('&', '&#x26;')}">Markdown bundle</a>`;
  const nearMatch = annual[0].url.replace('version=2026', 'version=2027');
  await writeFile(join(dist, 'findings', 'alpha', 'index.html'), `${hrefs}<a href="${nearMatch}">near match</a>`);
  await writeFile(join(dist, 'evidence.json'), JSON.stringify({ records: [{ evidence: { release: { bundle_url: annual[0].url } } }] }));
  await writeFile(join(dist, 'findings', 'alpha', 'evidence.json'), JSON.stringify({ evidence: { release: { bundle_url: annual[0].url } } }));

  await rewritePreviewLinks(dist, source.routes);

  const html = await readFile(join(dist, 'findings', 'alpha', 'index.html'), 'utf8');
  for (const item of annual) assert.ok(html.includes(`href="/evidence/alpha/${item.name}"`), `rewrites ${item.name}`);
  assert.ok(html.includes('href="/evidence/alpha/same-year.tar.gz">Markdown bundle'));
  assert.ok(html.includes(`href="${nearMatch}"`), 'leaves a query near-match intact');
  assert.deepEqual(JSON.parse(await readFile(join(dist, 'evidence.json'), 'utf8')).records[0].evidence.release.bundle_url, '/evidence/alpha/same-year.tar.gz');
  assert.deepEqual(JSON.parse(await readFile(join(dist, 'findings', 'alpha', 'evidence.json'), 'utf8')).evidence.release.bundle_url, '/evidence/alpha/same-year.tar.gz');
});

test('research notices require a pinned prior package and cannot carry the withdrawn bundle', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hf-retracted-preview-'));
  const folder = join(root, 'site-findings/sample');
  await mkdir(folder, { recursive: true });
  await mkdir(join(root, 'inputs'));
  await mkdir(join(root, 'evidence'));
  const page = '---\nslug: sample\nstatus: retracted\nretraction_note: Withdrawn\n---\nWithdrawn\n';
  const provenance = JSON.stringify({ publication_format_version: 1, asset_sha256: { 'index.md': digest(page) } });
  const index = JSON.stringify({ publication_format_version: 1, findings: [{ slug: 'sample', status: 'retracted' }] });
  const files = {
    'site-findings/findings-index.json': digest(index),
    'site-findings/sample/index.md': digest(page),
    'site-findings/sample/provenance.json': digest(provenance),
  };
  await writeFile(join(folder, 'index.md'), page);
  await writeFile(join(folder, 'provenance.json'), provenance);
  await writeFile(join(root, 'site-findings/findings-index.json'), index);
  const notice = { slug: 'sample', status: 'retracted', prior_provenance_sha256: digest('prior'), urls: [], evidence: [] };
  const write = candidate => writeFile(join(root, 'collection.json'),
    JSON.stringify({ candidates: { 'sample/notice': candidate }, files, routes: {} }));
  await write(notice);
  assert.deepEqual((await identifySource('research', root)).routes, {});
  for (const change of [{ status: 'active' }, { prior_provenance_sha256: '' }, { run_id: 'old' },
    { urls: ['https://example.org/old'] }, { evidence: ['evidence/old.tar.gz'] }]) {
    await write({ ...notice, ...change });
    await assert.rejects(identifySource('research', root), /Invalid research retraction/);
  }
});

test('publication refresh retains the last good page until a complete wording update', async t => {
  useTestPorts(t, [4322]);
  const input = await makeInput('publication');
  const preview = await serve('publication', input, async (role, root) => {
    const source = await identifySource(role, root);
    const dist = await mkdtemp(join(tmpdir(), 'hf-preview-page-'));
    await writeFile(join(dist, 'index.html'), await readFile(join(source.findingsRoot, 'sample/index.md')));
    return { dist, version: digest(source.markerBytes) };
  });
  t.after(() => preview.server.close());
  const markerPath = join(input, roles.publication.marker);
  const marker = JSON.parse(await readFile(markerPath, 'utf8'));
  const entry = marker.findings.find(item => item.path === 'sample/index.md');
  const revised = Buffer.from('New editorial wording');
  entry.sha256 = digest(revised);
  entry.size_bytes = revised.length;
  await writeFile(markerPath, JSON.stringify(marker));
  await preview.refresh();
  const retained = await fetch(origin(preview));
  assert.equal(retained.headers.get('x-preview-refresh'), 'failed');
  assert.match(await retained.text(), /Synthetic example/);
  await writeFile(join(input, 'site-findings', entry.path), revised);
  marker.plan_sha256 = digest('regenerated');
  marker.release_id = 'r-' + marker.plan_sha256.slice(0, 20);
  await writeFile(markerPath, JSON.stringify(marker));
  await preview.refresh();
  const refreshed = await fetch(origin(preview));
  assert.equal(refreshed.headers.get('x-preview-refresh'), 'ok');
  assert.equal(refreshed.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(await refreshed.text(), revised.toString());
});

test('serves concurrent roles on fixed loopback ports with independent routes and evidence', async t => {
  useTestPorts(t, [4321, 4322]);
  const build = async (role, port) => {
    const dist = await mkdtemp(join(tmpdir(), `hf-preview-dist-${role}-`));
    await mkdir(join(dist, 'findings'));
    await writeFile(join(dist, 'findings/index.html'), role);
    await mkdir(join(dist, 'evidence'));
    await writeFile(join(dist, 'evidence', 'sample.dat'), role);
    return { dist, port, version: digest(role) };
  };
  const builds = await Promise.all([build('research', 4321), build('publication', 4322)]);
  const research = startServer('research', builds[0]);
  const publication = startServer('publication', builds[1]);
  try {
    await Promise.all([once(research.server, 'listening'), once(publication.server, 'listening')]);
    const [a, b] = await Promise.all([research, publication].map(role => fetch(origin(role) + '/findings/')));
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assert.equal(await a.text(), 'research');
    assert.equal(await b.text(), 'publication');
    assert.equal(await (await fetch(origin(research) + '/evidence/sample.dat')).text(), 'research');
    assert.equal(await (await fetch(origin(publication) + '/evidence/sample.dat')).text(), 'publication');
  } finally { research.server.close(); publication.server.close(); }
});
