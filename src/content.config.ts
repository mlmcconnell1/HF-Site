import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { pathToFileURL } from 'node:url';
import { resolveFindingsDirectory } from '../scripts/source-mode.mjs';
import { createFindingsLoader } from './lib/findings';
import { publicationSchema } from './lib/publication-schema';

const source = process.env.FINDINGS_SOURCE ?? 'content';
const base = pathToFileURL(resolveFindingsDirectory(process.cwd(), source, process.env.FINDINGS_DIR));

export const collections = {
  findings: defineCollection({
    loader: createFindingsLoader(glob({ pattern: '*/index.md', base })),
    schema: publicationSchema,
  }),
};
