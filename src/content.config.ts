import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { createFindingsLoader } from './lib/findings';
import { publicationSchema } from './lib/publication-schema';

const source = process.env.FINDINGS_SOURCE ?? 'content';
const base = source === 'fixtures' ? './fixtures/findings' : './content/findings';

export const collections = {
  findings: defineCollection({
    loader: createFindingsLoader(glob({ pattern: '*/index.md', base })),
    schema: publicationSchema,
  }),
};
