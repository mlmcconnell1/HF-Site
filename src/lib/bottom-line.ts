import type { Publication } from './publication-schema';

// Editorial review can withhold a standalone summary for one release.
// Keep the publisher's headline in the full record even when omitted here.
const omissions = [
  {
    source: 'fixtures',
    slug: 'fixture-inconclusive-no-refs',
    publishedAt: '2026-11-29T18:00:00Z',
    reason: 'The supplied headline only restates uncertainty. No standalone explanation of the simulated comparison was provided.',
  },
];

export function bottomLine(data: Pick<Publication, 'slug' | 'status' | 'published_at' | 'headline_text'>): string | null {
  if (data.status === 'retracted' || !data.headline_text?.trim()) return null;
  const source = process.env.FINDINGS_SOURCE ?? 'content';
  const omitted = omissions.some(entry => entry.source === source &&
    entry.slug === data.slug && entry.publishedAt === data.published_at);
  return omitted ? null : data.headline_text;
}
