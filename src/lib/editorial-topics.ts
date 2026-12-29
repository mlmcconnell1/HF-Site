import { TOPIC_SLUGS, type TopicSlug } from './topic-map.ts';

// These labels describe the comparison window, not the publication date.
const shelterWindows = [
  ['shelter-beds-same-year', 'Same year'],
  ['shelter-beds-one-year-lag', 'Following year'],
  ['shelter-capacity-after-prior-unsheltered-rise', 'After a prior rise'],
  ['sheltered-count-same-year', 'Same year'],
  ['sheltered-count-one-year-lag', 'Following year'],
] as const;

export function studyWindows(current: string, related: readonly { slug: string }[]) {
  const selected = new Set([current, ...related.map(item => item.slug)]);
  const windows = shelterWindows.filter(([slug]) => selected.has(slug));
  return windows.length > 1 && windows.some(([slug]) => slug === current) ? windows : [];
}

export const topicTitles: Record<TopicSlug, string> = {
  'housing-affordability': 'Housing affordability',
  'shelter-and-temporary-housing': 'Shelter and temporary housing',
  'public-spending-and-effectiveness': 'Public spending and effectiveness',
  'mental-health-and-substance-use': 'Mental health and substance use',
  'geography-and-migration': 'Geography and migration',
  'policy-and-interventions': 'Policy and interventions',
  'understanding-the-numbers': 'Understanding the numbers',
  'research-reviews-and-audits': 'Research reviews and audits',
};

export const topicIntroductions: Record<TopicSlug, string> = {
  'housing-affordability': 'Research on housing costs, access, and the conditions that shape housing stability.',
  'shelter-and-temporary-housing': 'Evidence about shelter capacity, temporary housing, and what changes in shelter availability mean for homelessness counts.',
  'public-spending-and-effectiveness': 'Research on public resources and the outcomes associated with their use.',
  'mental-health-and-substance-use': 'Evidence about mental health, substance use, and homelessness, with care to distinguish association from cause.',
  'geography-and-migration': 'Research about place, movement, and how local conditions shape homelessness evidence.',
  'policy-and-interventions': 'Evidence about policies and interventions intended to prevent or address homelessness.',
  'understanding-the-numbers': 'Questions about what homelessness measures count, what they leave out, and how to interpret them.',
  'research-reviews-and-audits': 'Reviews and audits that assess the quality, coverage, and limits of homelessness research.',
};

export function topicCards<T extends { finding: { slug: string }; primary: TopicSlug; other: TopicSlug[] }>(resolved: ReadonlyMap<string, T>, topic: TopicSlug) {
  const seen = new Set<string>();
  return [...resolved.values()].filter((item) => {
    if (item.primary !== topic && !item.other.includes(topic)) return false;
    if (seen.has(item.finding.slug)) return false;
    seen.add(item.finding.slug);
    return true;
  });
}

export function topicPaths<T extends { primary: TopicSlug; other: TopicSlug[] }>(resolved: ReadonlyMap<string, T>) {
  const populated = new Set([...resolved.values()].flatMap(({ primary, other }) => [primary, ...other]));
  return TOPIC_SLUGS.filter((slug) => populated.has(slug));
}
