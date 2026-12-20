import { z } from 'astro/zod';
import { defaultVerdictSentences } from './verdicts.ts';

// Publication package contract: docs/results-publication-spec.md §4.4 and §8.
export const publicationStatus = z.enum(['active', 'superseded', 'retracted']);
export const publicVerdict = z.enum([
  'supports_claim',
  'partly_supports_claim',
  'no_meaningful_effect',
  'contradicts_claim',
  'inconclusive',
]);
export const headlineVerdict = z.enum([
  'supports_claim',
  'partly_supports_claim',
  'no_meaningful_effect',
  'contradicts_claim',
  'inconclusive',
  'mixed',
]);

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a canonical slug');
const nonblank = z.string().refine((value) => value.trim().length > 0, 'must not be blank');
const timestamp = z.iso.datetime({ offset: true });
const sha256 = z.string().regex(/^[a-f0-9]{64}$/, 'must be a lowercase SHA-256 digest');

// PS §4.4: nested findings, variants, and lock state also reject unknown keys.
const lockStatusSchema = z.object({
  status: z.enum(['matched', 'modified', 'unlocked']),
  components: z.array(nonblank).default([]),
}).strict().superRefine((lock, context) => {
  if (lock.status === 'modified' && lock.components.length === 0) {
    context.addIssue({ code: 'custom', path: ['components'], message: 'modified lock status requires components' });
  }
  if (lock.status !== 'modified' && lock.components.length > 0) {
    context.addIssue({ code: 'custom', path: ['components'], message: 'only modified lock status may list components' });
  }
  if (new Set(lock.components).size !== lock.components.length) {
    context.addIssue({ code: 'custom', path: ['components'], message: 'lock components must be unique' });
  }
});

const variantSchema = z.object({
  id: nonblank,
  description: nonblank.refine((value) => !/[\r\n]/.test(value), 'must fit on one line'),
  evaluation_status: nonblank,
  verdict: publicVerdict.nullable().default(null),
  agrees: z.boolean().nullable().default(null),
  unavailable_reason: z.enum([
    'The alternative analysis was not available.',
    'The alternative analysis did not complete.',
    'The alternative did not produce all values needed for this finding.',
    'This check could not be evaluated from the available results.',
  ]).nullable().default(null),
}).strict().superRefine((variant, context) => {
  if (variant.evaluation_status === 'not_evaluated') {
    if (variant.verdict !== null || variant.agrees !== null || variant.unavailable_reason === null) {
      context.addIssue({ code: 'custom', message: 'not_evaluated variant requires a safe reason and null verdict/agrees' });
    }
  } else if (variant.verdict === null || variant.agrees === null || variant.unavailable_reason !== null) {
    context.addIssue({ code: 'custom', message: 'evaluated variant requires a verdict and agrees value, with no unavailable reason' });
  }
});

const pageFindingSchema = z.object({
  id: nonblank,
  claim: nonblank,
  base_verdict: publicVerdict,
  compatible_with: z.array(z.number()).nullable().default(null),
  variants: z.array(variantSchema).default([]),
}).strict().superRefine((finding, context) => {
  if (finding.base_verdict === 'inconclusive' && finding.compatible_with === null) {
    context.addIssue({ code: 'custom', path: ['compatible_with'], message: 'inconclusive finding requires a list, including an empty list' });
  }
  if (finding.base_verdict !== 'inconclusive' && finding.compatible_with !== null) {
    context.addIssue({ code: 'custom', path: ['compatible_with'], message: 'compatible_with is only valid for inconclusive findings' });
  }
  const ids = finding.variants.map((variant) => variant.id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: 'custom', path: ['variants'], message: 'variant IDs must be unique' });
  }
});

// PS §8: retracted history is a safe dated status projection; other history
// rows retain a complete result identity.
const historyEntrySchema = z.object({
  published_at: timestamp,
  run_id: nonblank.nullable().optional(),
  manifest_sha256: sha256.nullable().optional(),
  headline_verdict: headlineVerdict.nullable().optional(),
  lock_status: lockStatusSchema.nullable().optional(),
  status: publicationStatus,
  change_note: z.string().nullable().optional(),
}).strict().superRefine((entry, context) => {
  if (entry.change_note != null && !entry.change_note.trim()) {
    context.addIssue({ code: 'custom', path: ['change_note'], message: 'must not be blank when provided' });
  }
  const identity = [entry.run_id, entry.manifest_sha256, entry.headline_verdict, entry.lock_status];
  if (identity.some((value) => value != null) && (entry.status === 'retracted' || identity.some((value) => value == null))) {
    context.addIssue({ code: 'custom', message: 'release history requires a complete identity and cannot expose it after retraction' });
  }
});

const commonFields = {
  publication_format_version: z.literal(1),
  slug,
  title: nonblank,
  question: nonblank,
  status: publicationStatus,
  published_at: timestamp,
  history: z.array(historyEntrySchema).min(1),
};

const livePublicationSchema = z.object({
  ...commonFields,
  headline_verdict: headlineVerdict,
  base_verdict: publicVerdict,
  robustness_status: z.enum(['robust', 'fragile', 'uninformative', 'incomplete']),
  headline_text: nonblank.refine((value) => !defaultVerdictSentences.has(value.trim()), 'must be an authored headline, not a default verdict sentence'),
  status: z.enum(['active', 'superseded']),
  superseded_by: slug.nullable().default(null),
  retraction_note: z.string().nullable().default(null),
  change_note: z.string().nullable().default(null),
  tags: z.array(nonblank),
  geographies: nonblank,
  lock_status: lockStatusSchema,
  provenance_tier: z.literal('recipe_bundle'),
  reproducibility: z.enum(['pass', 'partial', 'fail', 'not_run']),
  execution_status: z.enum(['complete', 'partial', 'failed']),
  diagnostics_status: z.enum(['pass', 'fail', 'incomplete', 'not_applicable', 'none']),
  findings_status: z.enum(['all_evaluated', 'some_not_evaluated', 'ambiguous']),
  distribution_status: z.enum(['full', 'withheld', 'private']),
  findings: z.array(pageFindingSchema).min(1),
  limitations: z.array(z.string()),
}).strict().superRefine((page, context) => {
  if (page.status === 'active' && page.superseded_by !== null) {
    context.addIssue({ code: 'custom', path: ['superseded_by'], message: 'active publication cannot have a replacement' });
  }
  if (page.status === 'superseded' && (page.superseded_by === null || page.superseded_by === page.slug)) {
    context.addIssue({ code: 'custom', path: ['superseded_by'], message: 'superseded publication requires a distinct replacement slug' });
  }
  if (page.retraction_note !== null) {
    context.addIssue({ code: 'custom', path: ['retraction_note'], message: 'only a retracted publication can have a retraction note' });
  }
  if (page.change_note !== null && !page.change_note.trim()) {
    context.addIssue({ code: 'custom', path: ['change_note'], message: 'must not be blank when provided' });
  }
  if (new Set(page.tags).size !== page.tags.length) {
    context.addIssue({ code: 'custom', path: ['tags'], message: 'tags must be unique' });
  }
  const findingIds = page.findings.map((finding) => finding.id);
  if (new Set(findingIds).size !== findingIds.length) {
    context.addIssue({ code: 'custom', path: ['findings'], message: 'finding IDs must be unique' });
  }
  if (page.robustness_status === 'fragile' ? page.headline_verdict !== 'mixed' : page.headline_verdict !== page.base_verdict) {
    context.addIssue({ code: 'custom', path: ['headline_verdict'], message: 'headline verdict must reflect base verdict and robustness status' });
  }
  if (page.findings.length === 1 && page.findings[0].base_verdict !== page.base_verdict) {
    context.addIssue({ code: 'custom', path: ['base_verdict'], message: 'must match the sole published finding' });
  }

  const history = page.history;
  if (history.some((entry) => entry.run_id == null || entry.manifest_sha256 == null || entry.headline_verdict == null || entry.lock_status == null)) {
    context.addIssue({ code: 'custom', path: ['history'], message: 'active and superseded history requires complete release identities' });
  }
  for (let index = 1; index < history.length; index += 1) {
    if (Date.parse(history[index].published_at) < Date.parse(history[index - 1].published_at)) {
      context.addIssue({ code: 'custom', path: ['history', index, 'published_at'], message: 'history must be ordered by published_at' });
    }
    if ((history[index].status !== history[index - 1].status || history[index].headline_verdict !== history[index - 1].headline_verdict) && !history[index].change_note) {
      context.addIssue({ code: 'custom', path: ['history', index, 'change_note'], message: 'verdict or lifecycle changes require a change note' });
    }
  }
  const latest = history.at(-1);
  if (latest && (latest.status !== page.status || latest.published_at !== page.published_at)) {
    context.addIssue({ code: 'custom', path: ['history'], message: 'latest history row must match current status and published_at' });
  }
  if (latest && latest.headline_verdict !== page.headline_verdict) {
    context.addIssue({ code: 'custom', path: ['history', history.length - 1, 'headline_verdict'], message: 'latest history verdict must match headline_verdict' });
  }
  if (page.status === 'superseded' && !page.change_note?.trim()) {
    context.addIssue({ code: 'custom', path: ['change_note'], message: 'supersession requires a change note' });
  }
});

const retractedPublicationSchema = z.object({
  ...commonFields,
  status: z.literal('retracted'),
  headline_verdict: z.null().default(null),
  superseded_by: z.null().optional(),
  retraction_note: nonblank,
  change_note: z.string().nullable().optional(),
  base_verdict: z.null().optional(),
  robustness_status: z.null().optional(),
  headline_text: z.null().optional(),
  tags: z.array(z.string()).max(0).nullable().optional(),
  geographies: z.null().optional(),
  lock_status: z.null().optional(),
  provenance_tier: z.null().optional(),
  reproducibility: z.null().optional(),
  execution_status: z.null().optional(),
  diagnostics_status: z.null().optional(),
  findings_status: z.null().optional(),
  distribution_status: z.null().optional(),
  findings: z.array(z.unknown()).max(0).nullable().optional(),
  limitations: z.array(z.unknown()).max(0).nullable().optional(),
}).strict().superRefine((page, context) => {
  if (page.change_note !== undefined && page.change_note !== null && !page.change_note.trim()) {
    context.addIssue({ code: 'custom', path: ['change_note'], message: 'must not be blank when provided' });
  }
  if (page.history.some((entry) => entry.run_id != null || entry.manifest_sha256 != null || entry.headline_verdict != null || entry.lock_status != null)) {
    context.addIssue({ code: 'custom', path: ['history'], message: 'retracted history may contain only safe retraction status entries' });
  }
  for (let index = 1; index < page.history.length; index += 1) {
    if (Date.parse(page.history[index].published_at) < Date.parse(page.history[index - 1].published_at)) {
      context.addIssue({ code: 'custom', path: ['history', index, 'published_at'], message: 'history must be ordered by published_at' });
    }
    if (page.history[index - 1].change_note != null) {
      context.addIssue({ code: 'custom', path: ['history', index - 1, 'change_note'], message: 'projected pre-retraction history cannot retain change notes' });
    }
  }
  if (page.history.slice(0, -1).some((entry) => entry.status === 'retracted')) {
    context.addIssue({ code: 'custom', path: ['history'], message: 'retraction must be the terminal history event' });
  }
  const latest = page.history.at(-1);
  if (latest && (latest.status !== 'retracted' || latest.published_at !== page.published_at)) {
    context.addIssue({ code: 'custom', path: ['history'], message: 'latest history row must match current retraction date and status' });
  }
  if (latest && (!latest.change_note?.trim() || page.change_note !== latest.change_note)) {
    context.addIssue({ code: 'custom', path: ['history', page.history.length - 1, 'change_note'], message: 'the current retraction transition requires the matching change_note' });
  }
});

// Strict format-1 page contract. Tombstone fields are intentionally restricted.
export const publicationSchema = z.discriminatedUnion('status', [
  livePublicationSchema,
  retractedPublicationSchema,
]);

export type Publication = z.infer<typeof publicationSchema>;

// PS §9: exact, strict shape emitted by `hhplab results publish-index`.
export const findingsIndexSchema = z.object({
  publication_format_version: z.literal(1),
  findings: z.array(z.object({
    slug,
    title: nonblank,
    question: nonblank,
    headline_verdict: headlineVerdict.nullable(),
    status: publicationStatus,
    tags: z.array(z.string()),
    published_at: timestamp,
    superseded_by: slug.nullable(),
    replacement_status: publicationStatus.nullable(),
    supersedes: z.array(slug),
  }).strict()),
}).strict();

export type FindingsIndex = z.infer<typeof findingsIndexSchema>;
