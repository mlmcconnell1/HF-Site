import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { studies, chart, evidence } from './studies.mjs';
import { render as editorial } from './editorial.mjs';
import { render as journalism } from './journalism.mjs';
import { render as policy } from './policy.mjs';
import { render as questions, glossaryPage } from './questions.mjs';

const concepts = [
  ['a', 'Editorial Research', editorial],
  ['b', 'Data Journalism', journalism],
  ['c', 'Public Policy Review', policy],
  ['d', 'Your questions', questions],
];
const shared = readFileSync(new URL('./review.css', import.meta.url), 'utf8');
const route = (key, page, id) => '/' + key + '/' + (page === 'home' ? '' : page === 'topic' ? 'shelter/' : id + '/');

function layout(title, bar, html, css = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex,nofollow"><title>${title} · HHP-Lab design review</title>
    <style>${css}\n${shared}</style></head><body>
    <a class="skip" href="#main">Skip to content</a>
    <nav aria-label="Compare design concepts" class="trial">${bar}</nav>
    ${html}</body></html>`;
}

export function pages(allStudies) {
  const stories = allStudies.filter(s=>!s.sheltered);
  const output = new Map();
  const glossary = glossaryPage();
  output.set('/d/glossary/', layout('Glossary', '<span>Design trial</span><a href="/d/">D · Home</a><a href="/compare/" target="_top">Compare</a>', glossary.html, glossary.css));
  for (const [page, story] of [['home', stories[0]], ['topic', stories[0]], ...allStudies.map(s => ['finding',s])]) {
    const compare = route('compare', page, story.id);
    const current = page === 'home' ? 'Home' : page === 'topic' ? 'Shelter' : story.label;
    const bar = selected => `<span>Design trial · Illustrative copy</span>` +
      [...concepts, ['compare', 'Compare']].map(([key, name]) =>
        `<a href="${route(key,page,story.id)}" target="_top" ${key === selected ? 'aria-current="page"' : ''}>${key === 'compare' ? name :
          key.toUpperCase() + '<span> · ' + name + '</span>'}</a>`).join('');
    for (const [key, name, render] of concepts) {
      if (story.sheltered && key!=='d') continue;
      const url = (section, id = story.id) => route(key, section, id);
      if (key === 'd' && page === 'home') {
        const cards = render({page,stories:allStudies,story,url,chart,evidence,cards:true});
        output.set('/d/cards/', layout('Study cards', '<span>Design trial · Illustrative copy</span><a href="/d/">Original D</a><a href="/d/cards/" aria-current="page">Study cards</a>', cards.html,cards.css));
      }
      const {css,html} = render({ page, stories:key==='d' && page!=='home'?allStudies:stories, story, url, chart, evidence });
      const trial = key==='d' ? '<a href="/d/cards/" target="_top">Cards</a>' : '';
      const links = story.sheltered ? '<span>Design trial · Illustrative copy</span>' : bar(key);
      output.set(url(page), layout(name + ' · ' + current, links + trial, html, css));
    }
    if (story.sheltered) continue;
    const sections = [['Home', '/compare/'], ['Topic', '/compare/shelter/'],
      ...stories.map(s => [s.label, route('compare','finding',s.id)])];
    output.set(compare, layout('Compare · ' + current, bar('compare'), `<main id="main" class="comparison">
      <h1>One story, four designs</h1>
      <p><a href="${route('d',page,story.id)}">Open the revised design (D) →</a> Or compare the same page at narrow widths below.</p>
      <nav aria-label="Page to compare">${sections.map(([label,path]) => `<a href="${path}" ${path===compare?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
      <div>${concepts.map(([key,name]) => {
        const path = route(key,page,story.id);
        return `<section><h2><a href="${path}">${key.toUpperCase()} · ${name} ↗</a></h2>
          <iframe title="${name} · ${current}" src="${path}"></iframe></section>`;
      }).join('')}</div></main>`));
  }
  return output;
}

export function serve(output) {
  // Only rendered pages are reachable. Never serve the package tree or dist/.
  return createServer((request, response) => {
    const path = request.url.split('?')[0];
    if (path === '/') return response.writeHead(302, { Location: '/d/cards/' }).end();
    const html = output.get(path);
    response.writeHead(html ? 200 : 404, {
      'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
      'X-Robots-Tag':'noindex, nofollow',
    });
    response.end(html ?? 'Unknown design trial page');
  });
}

export async function reviewPages(directory, args) {
  if (args.length === 0) return pages(await studies(directory));
  if (args.length === 1 && args[0] === '--matched') {
    // Keep the original three studies even when the optional D input is installed.
    return pages(await studies(directory, null));
  }
  throw new Error('Usage: pnpm concepts [--matched]');
}

if (import.meta.main) {
  const host = process.env.CONCEPT_HOST || '127.0.0.1';
  const port = Number(process.env.CONCEPT_PORT || 4360);
  const directory = process.env.FINDINGS_DIR || resolve('.astro/design-input');
  const output = await reviewPages(directory, process.argv.slice(2));
  serve(output).listen(port, host, () => console.log('Local design review at http://' + host + ':' + port + '/'));
}
