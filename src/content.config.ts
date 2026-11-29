import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

const source = process.env.FINDINGS_SOURCE ?? 'content';
const base = source === 'fixtures' ? './fixtures/findings' : './content/findings';

export const collections = {
  findings: defineCollection({
    loader: glob({ pattern: '*/index.md', base }),
  }),
};
