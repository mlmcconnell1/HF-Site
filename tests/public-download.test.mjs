import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import dns from 'node:dns';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import https from 'node:https';
import { afterEach, test } from 'node:test';
import { validatePublicUrl, verifyDownload } from '../scripts/lib/public-download.mjs';

const mocks = [];
afterEach(() => { while (mocks.length) mocks.pop().mock.restore(); });

function stub(name, object, method, implementation) {
  const mock = name.mock.method(object, method, implementation);
  mocks.push(mock);
  return mock;
}

function response(statusCode, body = '', headers = {}) {
  const stream = new PassThrough();
  stream.statusCode = statusCode;
  stream.headers = headers;
  queueMicrotask(() => { if (body) stream.end(body); else stream.end(); });
  return stream;
}

function mockTransport(name, outcomes, records = [{ address: '8.8.8.8', family: 4 }]) {
  stub(name, dns, 'lookup', (host, options, callback) => {
    mockTransport.lookup = { host, options };
    callback(null, records);
  });
  let index = 0;
  stub(name, https, 'request', (url, options, callback) => {
    assert.equal(url.protocol, 'https:');
    assert.equal(url.hostname, mockTransport.lookup.host);
    const req = new EventEmitter();
    req.setTimeout = () => req;
    req.destroy = (error) => { if (error) req.emit('error', error); };
    req.end = () => callback(outcomes[index++]);
    mockTransport.lastOptions = options;
    return req;
  });
}

test('normalizes safe HTTPS URLs and rejects unsafe schemes, credentials, hosts and addresses', () => {
  assert.equal(validatePublicUrl('https://EXAMPLE.org/archive.zip').hostname, 'example.org');
  for (const url of [
    'http://example.org/file', 'https://user:pass@example.org/file', 'https://localhost/file',
    'https://a.local/file', 'https://127.0.0.1/file', 'https://10.1.2.3/file',
    'https://169.254.1.2/file', 'https://[::1]/file', 'https://[fc00::1]/file',
    'https://[fe80::1]/file', 'https://[2001:db8::1]/file', 'https://singlelabel/file',
    'https://printer.lan/file', 'https://host.ts.net/file', 'https://[3fff::1]/file',
  ]) assert.throws(() => validatePublicUrl(url));
});

test('pins requests to checked public DNS and verifies exact bytes', async (context) => {
  const body = Buffer.from('approved evidence');
  mockTransport(context, [response(200, body)]);
  const result = await verifyDownload('https://files.example.org/a.zip', {
    sha256: createHash('sha256').update(body).digest('hex'), size_bytes: body.length,
  });
  assert.equal(result.size_bytes, body.length);
  assert.deepEqual(mockTransport.lookup, { host: 'files.example.org', options: { all: true, verbatim: true } });
  let pinned;
  mockTransport.lastOptions.lookup('ignored', {}, (_error, address, family) => { pinned = { address, family }; });
  assert.deepEqual(pinned, { address: '8.8.8.8', family: 4 });
  mockTransport.lastOptions.lookup('ignored', { all: true }, (_error, addresses) => {
    assert.deepEqual(addresses, [pinned]);
  });
});

test('rejects a DNS answer set containing any private address', async (context) => {
  stub(context, dns, 'lookup', (_host, _options, callback) => callback(null, [
    { address: '8.8.8.8', family: 4 }, { address: '192.168.1.8', family: 4 },
  ]));
  stub(context, https, 'request', () => assert.fail('request must not start'));
  await assert.rejects(verifyDownload('https://files.example.org/a.zip', { sha256: 'a'.repeat(64), size_bytes: 1 }), /local or private address/);
});

test('follows only safe HTTPS redirects and blocks a redirect to a private host', async (context) => {
  mockTransport(context, [response(302, '', { location: 'https://127.0.0.1/file' })]);
  await assert.rejects(verifyDownload('https://files.example.org/a.zip', { sha256: 'a'.repeat(64), size_bytes: 1 }), /private IP/);
});

test('follows a safe public HTTPS redirect and pins each hop', async (context) => {
  const bytes = Buffer.from('stored');
  mockTransport(context, [response(302, 'unused body', { location: 'https://cdn.example.net/file' }), response(200, bytes)]);
  const result = await verifyDownload('https://files.example.org/file', {
    sha256: createHash('sha256').update(bytes).digest('hex'), size_bytes: bytes.length,
  });
  assert.equal(result.url.href, 'https://cdn.example.net/file');
});

test('rejects token-bearing initial URLs and unsafe DNS results before requesting', async (context) => {
  stub(context, dns, 'lookup', (_host, _options, callback) => callback(null, [
    { address: '8.8.8.8', family: 4 }, { address: '::ffff:192.168.0.2', family: 6 },
  ]));
  stub(context, https, 'request', () => assert.fail('request must not start'));
  const expected = { sha256: 'a'.repeat(64), size_bytes: 1 };
  await assert.rejects(verifyDownload('https://files.example.org/file?access_token=secret', expected), /Token-bearing/);
  await assert.rejects(verifyDownload('https://files.example.org/file', expected), /local or private address/);
});

test('rejects bad status, stale digest and size mismatch', async (context) => {
  const expected = { sha256: createHash('sha256').update('ok').digest('hex'), size_bytes: 2 };
  mockTransport(context, [response(404, 'ok')]);
  await assert.rejects(verifyDownload('https://files.example.org/a', expected), /status 404/);
  mockTransport(context, [response(200, 'no')]);
  await assert.rejects(verifyDownload('https://files.example.org/a', expected), /SHA-256/);
  mockTransport(context, [response(200, 'x')]);
  await assert.rejects(verifyDownload('https://files.example.org/a', expected), /size/);
});
