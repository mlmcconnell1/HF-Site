import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Loader } from 'astro/loaders';
import { resolveFindingsDirectory } from '../../scripts/source-mode.mjs';
import { findingsIndexSchema, publicationSchema, type FindingsIndex, type Publication } from './publication-schema';
import { defaultTopicAssignments, resolveTopicMap, type TopicAssignment } from './topic-map';

export { EDITORIAL_TOPIC_ASSIGNMENTS, resolveTopicMap } from './topic-map';

// Exercise the same routes in synthetic builds without adding trial slugs to the editorial map.
const fixtureTopics: Record<string, TopicAssignment> = {
  'fixture-inconclusive': { primary: 'shelter-and-temporary-housing', related: ['fixture-mixed', 'fixture-verdict-change'] },
  'fixture-mixed': { primary: 'shelter-and-temporary-housing', other: ['understanding-the-numbers'], related: ['fixture-inconclusive'] },
  'fixture-verdict-change': { primary: 'shelter-and-temporary-housing', related: ['fixture-inconclusive'] },
};

/** Resolve approved editorial topics and related question projections for a selected inventory. */
export function editorialTopics(entries: readonly { data: Publication }[], assignments?: Readonly<Record<string, TopicAssignment>>) {
  const inventory = entries.map(({ data }) => data);
  const defaults = process.env.FINDINGS_SOURCE === 'fixtures' ? fixtureTopics : undefined;
  return resolveTopicMap(inventory, assignments ?? defaultTopicAssignments(inventory, defaults));
}

const indexName = 'findings-index.json';

export function latestPublicationFirst(a: { data: Publication }, b: { data: Publication }): number {
  const time = ({ history }: Publication) => Date.parse(history[history.length - 1].published_at);
  return time(b.data) - time(a.data) || a.data.slug.localeCompare(b.data.slug);
}

function findingsDirectory(root: string): string {
  return resolveFindingsDirectory(root, process.env.FINDINGS_SOURCE ?? 'content', process.env.FINDINGS_DIR);
}

export async function readFindingsIndex(root = process.cwd()): Promise<Uint8Array | null> {
  try {
    return await readFile(resolve(findingsDirectory(root), indexName));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function formattedIssue(issue: { path: PropertyKey[]; message: string; keys?: string[] }): string {
  const field = [
    ...issue.path.map((part) => String(part)),
    ...(issue.keys ?? []),
  ].join('.') || '<frontmatter>';
  return `${field}: ${issue.message}`;
}

function parsePage(id: string, data: Record<string, unknown>): Publication {
  const result = publicationSchema.safeParse(data);
  if (!result.success) {
    throw new Error(`Finding "${id}" has invalid publication frontmatter: ${result.error.issues.map(formattedIssue).join('; ')}`);
  }
  return result.data;
}

function parseIndex(bytes: Uint8Array): FindingsIndex {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error(`/${indexName} is not valid JSON: ${(error as Error).message}`);
  }
  const result = findingsIndexSchema.safeParse(value);
  if (!result.success) {
    throw new Error(`/${indexName} has invalid format-1 data: ${result.error.issues.map(formattedIssue).join('; ')}`);
  }
  return result.data;
}

function checkGraphAndIndex(entries: Array<{ id: string; filePath?: string; data: Record<string, unknown> }>, root: string, sourcePath: string, indexBytes: Uint8Array | null): void {
  const pages = new Map<string, Publication>();
  for (const entry of entries) {
    const page = parsePage(entry.id, entry.data);
    const packageDirectory = entry.filePath
      ? relative(root, resolve(root, entry.filePath)).split(sep).slice(-2, -1)[0]
      : undefined;
    if (entry.id !== page.slug) {
      throw new Error(`Finding "${entry.id}" has slug mismatch: slug must equal the collection entry ID`);
    }
    if (packageDirectory !== page.slug) {
      throw new Error(`Finding "${entry.id}" has slug mismatch: slug must equal package directory "${packageDirectory ?? '<unknown>'}"`);
    }
    pages.set(page.slug, page);
  }

  for (const [slug, page] of pages) {
    if (page.status !== 'superseded') continue;
    const target = page.superseded_by;
    if (target === null || target === slug) {
      throw new Error(`Finding "${slug}" field superseded_by must name a different finding`);
    }
    if (!pages.has(target)) {
      throw new Error(`Finding "${slug}" field superseded_by points to missing replacement "${target}"`);
    }
  }

  const visited = new Set<string>();
  const activePath = new Set<string>();
  const visit = (slug: string): void => {
    if (activePath.has(slug)) throw new Error(`Finding "${slug}" field superseded_by participates in a supersession cycle`);
    if (visited.has(slug)) return;
    activePath.add(slug);
    const page = pages.get(slug);
    if (page?.status === 'superseded' && page.superseded_by !== null) visit(page.superseded_by);
    activePath.delete(slug);
    visited.add(slug);
  };
  for (const slug of pages.keys()) visit(slug);

  if (indexBytes === null) {
    if (pages.size > 0) {
      throw new Error(`/${indexName} is required when ${sourcePath} contains packages`);
    }
    return;
  }
  const index = parseIndex(indexBytes);
  const indexed = new Map<string, FindingsIndex['findings'][number]>();
  for (const entry of index.findings) {
    if (indexed.has(entry.slug)) throw new Error(`/${indexName} field findings contains duplicate slug "${entry.slug}"`);
    indexed.set(entry.slug, entry);
  }
  for (const slug of pages.keys()) {
    if (!indexed.has(slug)) throw new Error(`Finding "${slug}" is missing from /${indexName} field findings`);
  }
  for (const slug of indexed.keys()) {
    if (!pages.has(slug)) throw new Error(`/${indexName} field findings has extra stale entry "${slug}"`);
  }

  for (const [slug, page] of pages) {
    const actual = indexed.get(slug)!;
    const expectedSupersedes = [...pages.entries()]
      .filter(([, candidate]) => candidate.status === 'superseded' && candidate.superseded_by === slug)
      .map(([candidateSlug]) => candidateSlug)
      .sort();
    const replacementStatus = page.status === 'superseded' && page.superseded_by !== null
      ? pages.get(page.superseded_by)!.status
      : null;
    const expected = {
      slug,
      title: page.title,
      question: page.question,
      headline_verdict: page.headline_verdict,
      status: page.status,
      tags: page.status === 'retracted' ? [] : page.tags,
      published_at: page.published_at,
      superseded_by: page.status === 'superseded' ? page.superseded_by : null,
      replacement_status: replacementStatus,
      supersedes: expectedSupersedes,
    };
    for (const field of Object.keys(expected) as Array<keyof typeof expected>) {
      if (JSON.stringify(actual[field]) !== JSON.stringify(expected[field])) {
        throw new Error(`Finding "${slug}" field ${field} does not match /${indexName}`);
      }
    }
  }
}

/** Keep publication Markdown as source for the dedicated renderer and verify the full index. */
export function createFindingsLoader(loader: Loader): Loader {
  const originalLoad = loader.load;
  return {
    ...loader,
    name: 'validated-findings-glob-loader',
    load: async (context) => {
      const root = fileURLToPath(context.config.root);
      const sourcePath = findingsDirectory(root);
      // Clear entries from another source and legacy entries with Astro-managed images.
      for (const entry of context.store.values()) {
        const expected = resolve(sourcePath, entry.id, 'index.md');
        if (!entry.filePath || resolve(root, entry.filePath) !== expected || !existsSync(expected) || entry.assetImports?.length) {
          context.store.delete(entry.id);
        }
      }
      const store = context.store;
      await originalLoad({
        ...context,
        store: {
          ...store,
          set: ({ id, data, body, filePath, digest }) => store.set({ id, data, body, filePath, digest }),
        },
      });
      checkGraphAndIndex(context.store.values(), root, sourcePath, await readFindingsIndex(root));
    },
  };
}
