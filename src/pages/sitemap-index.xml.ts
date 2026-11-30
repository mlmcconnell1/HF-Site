import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { canonicalOrigin, xmlEscape } from '../lib/site-routes';

export const GET: APIRoute = async () => {
  const origin = canonicalOrigin();
  const entries = await getCollection('findings');
  const urls = entries.map(({ data }) => {
    const lastmod = data.history.at(-1)!.published_at;
    return `  <url>\n    <loc>${xmlEscape(`${origin}/findings/${data.slug}/`)}</loc>\n    <lastmod>${xmlEscape(lastmod)}</lastmod>\n  </url>`;
  }).sort((a, b) => a.localeCompare(b));
  const body = `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
