import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CollectionEntry } from 'astro:content';
import type { Publication } from './publication-schema';

export const lifecycleLabels: Record<Publication['status'], string> = {
  active: 'Active',
  superseded: 'Superseded',
  retracted: 'Retracted',
};

export function canonicalOrigin(fallback = 'http://localhost:4321'): string {
  const configured = process.env.PUBLIC_SITE_ORIGIN?.trim() || process.env.SITE_URL?.trim();
  if (!configured) return fallback;
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error('PUBLIC_SITE_ORIGIN or SITE_URL must be an absolute HTTP(S) URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('PUBLIC_SITE_ORIGIN or SITE_URL must use HTTP or HTTPS');
  }
  return url.origin;
}

/** Only cite an absolute address when this build has a public destination. */
export function citationSource(slug: string) {
  const path = `/findings/${slug}/`;
  const origin = canonicalOrigin('');
  if (process.env.FINDINGS_SOURCE === 'fixtures') {
    return { url: path, warning: 'Synthetic fixture · for demonstration only.' };
  }
  if (process.env.HF_SITE_PREVIEW_ROLE) {
    const label = process.env.HF_SITE_PREVIEW_ROLE === 'research' ? 'Research draft' : 'Publication review';
    return { url: path, warning: `${label} · preview only. Do not cite as a public release.` };
  }
  if (!origin || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) {
    return { url: path, warning: 'Local preview · no public citation URL.' };
  }
  return { url: new URL(path, origin).href, warning: null };
}

export function xmlEscape(value: string): string {
  return value.replace(/[<>&"']/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]!);
}

export function isoDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) throw new Error(`Invalid publication date: ${value}`);
  return date.toISOString();
}

export type PublicHistoryEvent = {
  slug: string;
  title: string;
  status: Publication['status'];
  verdict: Publication['headline_verdict'];
  publishedAt: string;
  note: string | null;
  index: number;
};

export function collectPublicHistory(entries: CollectionEntry<'findings'>[]): PublicHistoryEvent[] {
  return entries.flatMap(({ data }) => data.history.map((event, index) => ({
    slug: data.slug,
    title: data.title,
    status: event.status,
    verdict: event.headline_verdict ?? null,
    publishedAt: event.published_at,
    note: event.change_note ?? (data.status === 'retracted' && index === data.history.length - 1 ? data.retraction_note : null),
    index,
  }))).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.slug.localeCompare(b.slug) || b.index - a.index);
}

type SourceEvidence = { url: string; reviewed_on: string; scope: string };
type SourceContext = { findingSlug: string; findingTitle: string; artifact: string };
type SourceRecord = {
  row_level: string;
  aggregate: string;
  terms_origin: string;
  evidence: SourceEvidence[];
};
export type PublicSource = {
  id: string;
  terms: Array<{ row_level: string; aggregate: string; terms_origin: string }>;
  evidence: Array<SourceEvidence & { contexts: SourceContext[] }>;
};

export function httpEvidenceUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSourceRecord(sourceId: string, value: unknown): SourceRecord | null {
  if (!isRecord(value) || typeof value.row_level !== 'string' || typeof value.aggregate !== 'string' ||
      typeof value.terms_origin !== 'string' || !Array.isArray(value.evidence)) return null;
  const evidence = value.evidence.flatMap((item) => {
    if (!isRecord(item) || typeof item.url !== 'string' || typeof item.reviewed_on !== 'string' || typeof item.scope !== 'string') return [];
    return [{ url: item.url, reviewed_on: item.reviewed_on, scope: item.scope }];
  });
  if (!sourceId.trim()) return null;
  return { row_level: value.row_level, aggregate: value.aggregate, terms_origin: value.terms_origin, evidence };
}

export async function collectPublicSources(entries: CollectionEntry<'findings'>[]): Promise<PublicSource[]> {
  const sources = new Map<string, PublicSource>();
  for (const entry of entries) {
    const page = entry.data;
    if (page.status === 'retracted' || !entry.filePath) continue;
    const provenancePath = resolve(entry.filePath, '..', 'provenance.json');
    let provenance: unknown;
    try {
      provenance = JSON.parse(await readFile(provenancePath, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    if (!isRecord(provenance) || !Array.isArray(provenance.permission_decisions)) continue;
    for (const decision of provenance.permission_decisions) {
      if (!isRecord(decision) || !isRecord(decision.sources)) continue;
      const artifact = typeof decision.path === 'string' ? decision.path : 'Unspecified artifact';
      for (const [sourceId, rawSource] of Object.entries(decision.sources)) {
        const source = parseSourceRecord(sourceId, rawSource);
        if (!source) continue;
        const record = sources.get(sourceId) ?? { id: sourceId, terms: [], evidence: [] };
        const terms = { row_level: source.row_level, aggregate: source.aggregate, terms_origin: source.terms_origin };
        if (!record.terms.some((item) => JSON.stringify(item) === JSON.stringify(terms))) record.terms.push(terms);
        for (const evidence of source.evidence) {
          let item = record.evidence.find((existing) => existing.url === evidence.url && existing.reviewed_on === evidence.reviewed_on && existing.scope === evidence.scope);
          if (!item) {
            item = { ...evidence, contexts: [] };
            record.evidence.push(item);
          }
          const context = { findingSlug: page.slug, findingTitle: page.title, artifact };
          if (!item.contexts.some((existing) => JSON.stringify(existing) === JSON.stringify(context))) item.contexts.push(context);
        }
        sources.set(sourceId, record);
      }
    }
  }
  return [...sources.values()].sort((a, b) => a.id.localeCompare(b.id)).map((source) => ({
    ...source,
    terms: source.terms.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    evidence: source.evidence.sort((a, b) => a.reviewed_on.localeCompare(b.reviewed_on) || a.url.localeCompare(b.url) || a.scope.localeCompare(b.scope)).map((evidence) => ({
      ...evidence,
      contexts: evidence.contexts.sort((a, b) => a.findingSlug.localeCompare(b.findingSlug) || a.artifact.localeCompare(b.artifact)),
    })),
  }));
}
