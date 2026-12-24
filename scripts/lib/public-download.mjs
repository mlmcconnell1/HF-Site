import { createHash } from 'node:crypto';
import dns from 'node:dns';
import { isIP } from 'node:net';
import https from 'node:https';

const timeoutMs = 20_000;
const maxRedirects = 5;
const digestPattern = /^[a-f0-9]{64}$/i;

function ipv4Number(address) {
  return address.split('.').reduce((value, part) => (value << 8n) | BigInt(part), 0n);
}

function ipv4Public(address) {
  const n = ipv4Number(address);
  const ranges = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
    ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
    ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  ];
  return !ranges.some(([base, bits]) => (n >> BigInt(32 - bits)) === (ipv4Number(base) >> BigInt(32 - bits)));
}

function ipv6Number(address) {
  let input = address.toLowerCase().split('%')[0];
  if (input.includes('.')) {
    const cut = input.lastIndexOf(':');
    const parts = input.slice(cut + 1).split('.').map(Number);
    input = `${input.slice(0, cut)}:${((parts[0] << 8) | parts[1]).toString(16)}:${((parts[2] << 8) | parts[3]).toString(16)}`;
  }
  const halves = input.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const groups = halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  if (groups.length !== 8) throw new Error('Invalid IPv6 address');
  return groups.reduce((value, part) => (value << 16n) | BigInt(`0x${part || '0'}`), 0n);
}

function ipv6Public(address) {
  const n = ipv6Number(address);
  // Publicly routable IPv6 is global unicast (2000::/3); exclude documentation and protocol ranges.
  if ((n >> 125n) !== 1n) return false;
  if ((n >> 108n) === 0x3fff0n) return false;
  if ((n >> 96n) === 0x20010db8n) return false;
  const first = n >> 112n;
  const second = (n >> 96n) & 0xffffn;
  if ((first === 0x2001n && second <= 0x01ffn) || first === 0x2002n) return false;
  return true;
}

function publicAddress(address) {
  const version = isIP(address);
  if (version === 4) return ipv4Public(address);
  if (version === 6) {
    const n = ipv6Number(address);
    // IPv4-mapped addresses must be assessed using their embedded IPv4 address.
    if ((n >> 32n) === 0xffffn) {
      const v4 = n & 0xffffffffn;
      return ipv4Public([24n, 16n, 8n, 0n].map((shift) => Number((v4 >> shift) & 255n)).join('.'));
    }
    return ipv6Public(address);
  }
  return false;
}

/** Validate an anonymous public HTTPS URL and return its normalized URL object. */
export function validatePublicUrl(value) {
  let url;
  try { url = value instanceof URL ? new URL(value.href) : new URL(value); } catch { throw new Error('URL must be valid'); }
  if (url.protocol !== 'https:') throw new Error('URL must use HTTPS');
  if (url.username || url.password) throw new Error('URL credentials are not allowed');
  if (!url.hostname || url.hostname.endsWith('.') || /[\u0000-\u0020\u007f]/.test(url.hostname)) throw new Error('Unsafe URL host');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (host === 'localhost' || (!version && !host.includes('.')) || host.endsWith('.localhost') || host.endsWith('.local')
    || host.endsWith('.lan') || host.endsWith('.ts.net') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    throw new Error('Local or private host is not allowed');
  }
  if (version && !publicAddress(host)) throw new Error('Local or private IP address is not allowed');
  if (!version && (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i.test(host))) {
    throw new Error('Unsafe URL host');
  }
  return url;
}

async function resolvePinned(url) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return { address: host, family: isIP(host) };
  const records = await new Promise((resolve, reject) => {
    dns.lookup(host, { all: true, verbatim: true }, (error, addresses) => error ? reject(error) : resolve(addresses));
  });
  if (!records.length || records.some((record) => !publicAddress(record.address))) throw new Error('Host resolves to a local or private address');
  return records[0];
}

function requestOnce(url, pinned, active) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'GET',
      headers: { accept: '*/*', connection: 'close' },
      agent: false,
      lookup: (_hostname, options, callback) => options.all
        ? callback(null, [pinned])
        : callback(null, pinned.address, pinned.family),
      timeout: Math.max(1, active.deadline - Date.now()),
    }, (response) => {
      active.resources.add(response);
      resolve(response);
    });
    active.resources.add(req);
    req.once('close', () => active.resources.delete(req));
    req.once('timeout', () => req.destroy(new Error('Download timed out')));
    req.once('error', reject);
    req.end();
  });
}

/** Download an approved public file anonymously and verify its exact size and SHA-256. */
export async function verifyDownload(value, expected) {
  if (!expected || !digestPattern.test(expected.sha256 ?? '') || !Number.isSafeInteger(expected.size_bytes) || expected.size_bytes < 0) {
    throw new Error('Expected SHA-256 and non-negative safe size_bytes are required');
  }
  let url = validatePublicUrl(value);
  if (/(?:token|secret|password|auth|credential|api[_-]?key|signature|\bsig\b)/i.test([...url.searchParams.keys()].join('&'))) {
    throw new Error('Token-bearing initial URLs are not allowed');
  }
  const active = { deadline: Date.now() + timeoutMs, resources: new Set() };
  let timer;
  try {
    return await Promise.race([
      (async () => {
        for (let redirects = 0; ; redirects += 1) {
          const pinned = await resolvePinned(url);
          if (Date.now() >= active.deadline) throw new Error('Download timed out');
          const response = await requestOnce(url, pinned, active);
          if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
            response.destroy();
            active.resources.delete(response);
            if (redirects >= maxRedirects) throw new Error('Too many redirects');
            const location = response.headers.location;
            if (!location) throw new Error('Redirect has no Location header');
            url = validatePublicUrl(new URL(location, url));
            continue;
          }
          if (response.statusCode !== 200) {
            response.destroy();
            active.resources.delete(response);
            throw new Error(`Unexpected HTTP status ${response.statusCode}`);
          }
          const hash = createHash('sha256');
          let size = 0;
          await new Promise((resolve, reject) => {
            response.on('data', (chunk) => {
              size += chunk.length;
              if (size > expected.size_bytes) response.destroy(new Error('Download exceeds approved size'));
              else hash.update(chunk);
            });
            response.once('end', resolve);
            response.once('error', reject);
            response.once('aborted', () => reject(new Error('Download was interrupted')));
          });
          active.resources.delete(response);
          if (size !== expected.size_bytes) throw new Error('Downloaded size does not match approval');
          if (hash.digest('hex') !== expected.sha256.toLowerCase()) throw new Error('Downloaded SHA-256 does not match approval');
          return { url, size_bytes: size, sha256: expected.sha256.toLowerCase() };
        }
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Download timed out')), timeoutMs); }),
    ]);
  } catch (error) {
    for (const resource of active.resources) resource.destroy?.();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
