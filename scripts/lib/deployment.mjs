import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fields = ['action', 'release_id', 'manifest_sha256', 'artifact_sha256', 'site_revision', 'worker_version', 'deployed_at', 'upload', 'live_checks', 'previous_sha256'];
const pin = /^[a-f0-9]{64}$/;

export function deploymentHistory(store) {
  const pointerPath = join(store, 'current.json');
  if (!existsSync(pointerPath)) return [];
  const marker = lstatSync(pointerPath);
  if (!marker.isFile() || marker.isSymbolicLink()) throw new Error('Unsafe deployment pointer');
  const currentBytes = readFileSync(pointerPath);
  let digest = hash(currentBytes);
  const result = [];
  const seen = new Set();
  while (digest !== null) {
    if (!pin.test(digest) || seen.has(digest)) throw new Error('Invalid receipt history link');
    seen.add(digest);
    const path = join(store, 'history', digest + '.json');
    if (!lstatSync(path).isFile()) throw new Error('Unsafe receipt history link');
    const bytes = readFileSync(path);
    if (hash(bytes) !== digest) throw new Error('Missing or altered receipt');
    const entry = JSON.parse(bytes);
    result.push(entry);
    digest = entry.previous_sha256;
  }
  return result;
}

export function buildReceipt({ action, review, workerVersion, previousSha256, deployedAt = new Date().toISOString() }) {
  if (!['deploy', 'rollback'].includes(action) || !review?.release || !pin.test(review.digest ?? '') || !pin.test(review.release.manifest_sha256 ?? '') || !review.release.release_id || !review.release.site_revision || !workerVersion?.trim?.()) throw new Error('Incomplete verified deployment identity');
  return { action, release_id: review.release.release_id, manifest_sha256: review.release.manifest_sha256, artifact_sha256: review.digest, site_revision: review.release.site_revision, worker_version: workerVersion, deployed_at: deployedAt, upload: 'pass', live_checks: 'pass', previous_sha256: previousSha256 };
}

export function checkDeploymentAuthorization(authorization, receipt, target) {
  const date = Date.parse(authorization?.authorized_at);
  const deployed = Date.parse(receipt.deployed_at);
  const keys = [...fields.filter(key => key !== 'worker_version' && key !== 'deployed_at' && key !== 'upload' && key !== 'live_checks')];
  if (authorization?.decision !== 'authorize' || authorization.target !== target || authorization.action !== receipt.action || !authorization.authorized_by?.trim?.() || !Number.isFinite(date) || date > deployed || !Number.isFinite(deployed) || !/(?:Z|[+-]\d\d:\d\d)$/.test(authorization.authorized_at) || keys.some(key => authorization[key] !== receipt[key])) throw new Error('Missing or stale deployment authorization');
}

/** Emit a unique private handoff. HF-Publish deployment.py owns pointer updates. */
export function emitReceipt(directory, receipt, authorization) {
  if (Object.keys(receipt).sort().join() !== [...fields].sort().join() || receipt.upload !== 'pass' || receipt.live_checks !== 'pass') throw new Error('Expected a complete live-verified receipt');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!lstatSync(directory).isDirectory()) throw new Error('Unsafe receipt directory');
  const path = join(resolve(directory), `receipt-${receipt.action}-${randomUUID()}.json`);
  writeFileSync(path, JSON.stringify({ receipt, authorization }, null, 2), { flag: 'wx', mode: 0o600 });
  return path;
}

export function checkRollbackSelection(review, history) {
  if (review.target !== 'production' || !Array.isArray(history) ||
      history[0]?.release_id === review.release?.release_id ||
      !history.slice(1).some(item => item.upload === 'pass' && item.live_checks === 'pass' &&
        item.release_id === review.release?.release_id && item.manifest_sha256 === review.release?.manifest_sha256 &&
        item.artifact_sha256 === review.digest && item.site_revision === review.release?.site_revision)) {
    throw new Error('Rollback artifact is not in verified deployment history');
  }
}

export function artifactFingerprint(directory) {
  const entries = [];
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue;
    if (!file.isFile()) throw new Error('Unexpected link or special file: ' + file.name);
    const path = join(file.parentPath, file.name);
    entries.push(JSON.stringify([relative(directory, path), hash(readFileSync(path))]));
  }
  return hash(entries.sort().join('\n'));
}
