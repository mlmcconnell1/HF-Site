import { getCollection } from 'astro:content';
import { runVerification } from '../../scripts/lib/package-assets.mjs';
import { projectEvidenceRecord } from './discovery-projection.mjs';
import { editorialTopics } from './findings';

export async function discoveryDocuments() {
  const packages = await runVerification({
    root: process.cwd(),
    source: process.env.FINDINGS_SOURCE === 'fixtures' ? 'fixtures' : 'content',
    directory: process.env.FINDINGS_DIR,
  });
  const bySlug = new Map(packages.map((record) => [record.slug, record] as const));
  const entries = (await getCollection('findings')).filter(({data}) =>
    data.distribution_status !== 'private' && bySlug.get(data.slug)?.provenance?.bundle?.distribution_status !== 'private');
  const topics = editorialTopics(entries);
  const predecessors = new Map<string, string[]>();
  for (const { data } of entries) {
    if (data.status === 'superseded' && data.superseded_by) {
      const target = data.superseded_by;
      predecessors.set(target, [...(predecessors.get(target) ?? []), data.slug]);
    }
  }
  const records = entries.map(({data: page}) => {
    const record = bySlug.get(page.slug);
    if (!record) throw new Error(`[${page.slug}] Missing verified publication package.`);
    return projectEvidenceRecord(record, page, topics.get(page.slug), predecessors.get(page.slug)?.sort());
  }).sort((a, b) => a.slug.localeCompare(b.slug));
  return {
    portfolio: { schema_version: 1, records },
  };
}
