import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { Server } from 'node:http';
import { identifySource, roles, serve, startServer } from '../scripts/isolated-preview.mjs';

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
