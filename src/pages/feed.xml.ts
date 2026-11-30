import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { canonicalOrigin, collectPublicHistory, xmlEscape } from '../lib/site-routes';
import { getVerdict } from '../lib/verdicts';

export const GET: APIRoute = async () => {
  const origin = canonicalOrigin();
  const entries = await getCollection('findings');
  const events = collectPublicHistory(entries);
  const updated = events[0]?.publishedAt ?? '1970-01-01T00:00:00.000Z';
  const items = events.map((event) => {
    const id = `${origin}/findings/${event.slug}/#event-${encodeURIComponent(event.publishedAt)}-${event.index + 1}`;
    const verdictLabel = event.verdict ? ` — ${getVerdict(event.verdict).label}` : '';
    const title = `${event.title}: ${event.status}${verdictLabel}`;
    const summary = [event.note, event.verdict ? `Verdict: ${getVerdict(event.verdict).label}.` : null].filter(Boolean).join(' ');
    return `  <entry>\n    <id>${xmlEscape(id)}</id>\n    <title>${xmlEscape(title)}</title>\n    <updated>${xmlEscape(event.publishedAt)}</updated>\n    <link href="${xmlEscape(`${origin}/findings/${event.slug}/`)}" />\n    <summary>${xmlEscape(summary || `Publication status: ${event.status}.`)}</summary>\n  </entry>`;
  }).join('\n');
  const body = `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n  <id>${xmlEscape(`${origin}/changes/`)}</id>\n  <title>HHP-Lab Findings publication history</title>\n  <updated>${xmlEscape(updated)}</updated>\n  <author><name>HHP-Lab</name></author>\n  <link href="${xmlEscape(`${origin}/feed.xml`)}" rel="self" />\n  <link href="${xmlEscape(`${origin}/changes/`)}" />\n${items}\n</feed>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } });
};
