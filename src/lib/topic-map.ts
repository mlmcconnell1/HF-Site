export const TOPIC_SLUGS = [
  'housing-affordability',
  'shelter-and-temporary-housing',
  'public-spending-and-effectiveness',
  'mental-health-and-substance-use',
  'geography-and-migration',
  'policy-and-interventions',
  'understanding-the-numbers',
  'research-reviews-and-audits',
] as const;

export type TopicSlug = typeof TOPIC_SLUGS[number];
export type TopicFinding = {
  slug: string;
  question: string;
  headline_text?: string | null;
  limitations?: unknown[] | null;
  status: 'active' | 'superseded' | 'retracted';
  distribution_status?: 'full' | 'withheld' | 'private' | null;
};
export type TopicAssignment = { primary: TopicSlug; other?: TopicSlug[]; related: string[] };
export type ResolvedTopicFinding<T extends TopicFinding = TopicFinding> = {
  finding: T;
  primary: TopicSlug;
  other: TopicSlug[];
  related: Array<{ slug: string; question: string; answer: string; qualifications: string[] }>;
};

export const EDITORIAL_TOPIC_ASSIGNMENTS: Readonly<Record<string, TopicAssignment>> = {
  'sheltered-count-same-year': { primary: 'shelter-and-temporary-housing', related: ['sheltered-count-one-year-lag'] },
  'sheltered-count-one-year-lag': { primary: 'shelter-and-temporary-housing', related: ['sheltered-count-same-year'] },
  'shelter-beds-same-year': { primary: 'shelter-and-temporary-housing', other: ['understanding-the-numbers', 'geography-and-migration'], related: ['shelter-beds-one-year-lag', 'shelter-capacity-after-prior-unsheltered-rise'] },
  'shelter-beds-one-year-lag': { primary: 'shelter-and-temporary-housing', other: ['understanding-the-numbers', 'geography-and-migration'], related: ['shelter-beds-same-year', 'shelter-capacity-after-prior-unsheltered-rise'] },
  'shelter-capacity-after-prior-unsheltered-rise': { primary: 'shelter-and-temporary-housing', other: ['understanding-the-numbers', 'geography-and-migration'], related: ['shelter-beds-same-year', 'shelter-beds-one-year-lag'] },
};

const validTopics = new Set<string>(TOPIC_SLUGS);
const publicTarget = (finding: TopicFinding) => finding.status === 'active' && finding.distribution_status !== 'private';

/** Select the present, eligible portion of the built-in map for an inventory. */
export function defaultTopicAssignments<T extends TopicFinding>(
  inventory: readonly T[], assignments: Readonly<Record<string, TopicAssignment>> = EDITORIAL_TOPIC_ASSIGNMENTS,
): Record<string, TopicAssignment> {
  const eligible = new Set(inventory.filter(publicTarget).map(({ slug }) => slug));
  return Object.fromEntries(Object.entries(assignments)
    .filter(([slug]) => eligible.has(slug))
    .map(([slug, assignment]) => [slug, { ...assignment, related: assignment.related.filter((target) => eligible.has(target)) }]));
}

/** Resolve editorial relationships against the selected publication inventory. */
export function resolveTopicMap<T extends TopicFinding>(
  inventory: readonly T[], assignments: Readonly<Record<string, TopicAssignment>>,
): Map<string, ResolvedTopicFinding<T>> {
  const bySlug = new Map<string, T>();
  for (const finding of inventory) {
    if (bySlug.has(finding.slug)) throw new Error(`duplicate inventory slug "${finding.slug}"`);
    bySlug.set(finding.slug, finding);
  }
  for (const [slug, assignment] of Object.entries(assignments)) {
    const source = bySlug.get(slug);
    if (!source || !publicTarget(source)) throw new Error(`topic mapping source "${slug}" is missing, inactive, or private`);
    if (!source.headline_text?.trim()) throw new Error(`finding "${slug}" has no approved answer`);
    if (!validTopics.has(assignment.primary)) throw new Error(`finding "${slug}" has invalid primary topic "${assignment.primary}"`);
    const other = assignment.other ?? [];
    for (const topic of other) if (!validTopics.has(topic)) throw new Error(`finding "${slug}" has invalid topic "${topic}"`);
    if (other.includes(assignment.primary) || new Set(other).size !== other.length) throw new Error(`finding "${slug}" has duplicate topics`);
    if (new Set(assignment.related).size !== assignment.related.length) throw new Error(`finding "${slug}" has duplicate related targets`);
    if (assignment.related.includes(slug)) throw new Error(`finding "${slug}" cannot relate to itself`);
    for (const targetSlug of assignment.related) {
      const target = bySlug.get(targetSlug);
      if (!target || !publicTarget(target)) throw new Error(`finding "${slug}" related target "${targetSlug}" is missing, inactive, or private`);
      if (!target.headline_text?.trim()) throw new Error(`finding "${targetSlug}" has no approved answer`);
    }
  }
  return new Map(Object.entries(assignments).map(([slug, assignment]) => {
    const finding = bySlug.get(slug)!;
    return [slug, {
      finding,
      primary: assignment.primary,
      other: [...(assignment.other ?? [])],
      related: assignment.related.map((targetSlug) => {
        const target = bySlug.get(targetSlug)!;
        return { slug: target.slug, question: target.question, answer: target.headline_text!, qualifications: (target.limitations ?? []).filter((item): item is string => typeof item === 'string') };
      }),
    }];
  }));
}
