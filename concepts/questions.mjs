import { css as base } from './policy.mjs';
import { frontPage, frontCss } from './front-page.mjs';
import glossary from '../editorial/glossary.json' with {type:'json'};

const answers = {
  'shelter-beds-same-year': 'In the year shelters added beds, the number of people counted without shelter showed no clear pattern. A small drop and a small rise both fit the data.',
  'shelter-beds-one-year-lag': 'Even a year after shelters added beds, the counts left room for a small drop or a small rise in the number of people without shelter. We can’t tell whether adding beds caused a change.',
  'shelter-capacity-after-prior-unsheltered-rise': 'After the number of people counted without shelter rose, we couldn’t tell whether the next count changed more in places that added beds than in places where bed numbers stayed roughly the same. The comparison can’t establish cause and effect.',
};

function masthead(inGlossary = false) {
  return `<header class="brief-head"><div class="brief-wrap">
      <a class="brief-logo" href="/d/cards/"><svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><path fill="#215aa0" d="M1 15 18 1l17 14v20H1z"/><path fill="white" d="M9 16h5v5h8v-5h5v14h-5v-5h-8v5H9z"/></svg>HHP-Lab</a>
      <span>Homelessness<br>in your community</span>
      <nav aria-label="Explore"><a href="/d/shelter/">Shelter questions</a><a href="${inGlossary?'/d/shelter/':''}#timing">Compare years ↓</a><a href="/d/glossary/" ${inGlossary?'aria-current="page"':''}>Glossary</a></nav>
    </div></header>`;
}

export function glossaryPage() {
  return {css, html:`<div class="brief public">${masthead(true)}
    <main id="main" class="brief-wrap glossary">
      <div class="brief-label">Reader guide</div>
      <h1>${glossary.title}</h1><p>${glossary.intro}</p>
      <nav id="terms" aria-label="Jump to a term">${glossary.terms.map(t=>`<a href="#${t.id}">${t.label}</a>`).join('')}</nav>
      ${glossary.terms.map(t=>`<section id="${t.id}" tabindex="-1">
        <h2>${t.name}${t.label===t.label.toUpperCase()?' ('+t.label+')':''}</h2>
        <p>${t.text}</p><a href="#terms">All terms ↑</a></section>`).join('')}
      <p>Definitions adapted from <a href="${glossary.source}" rel="noreferrer">${glossary.citation}</a>.</p>
    </main></div>`};
}

function studyTakeaway(s) {
  if (s.sheltered) return s.answer;
  if (s.response) return answers[s.id];
  return `The count showed no clear rise or fall ${s.label === 'Same year' ? 'that year' : 'the following year'}. For every 100 additional beds, the 95% confidence interval ranged from ${Math.abs(s.low)} fewer to ${s.high} more people counted without shelter.`;
}

export function render({page, stories, story: s, url, chart, evidence, cards = false}) {
  const finding = page === 'finding';
  const home = page === 'home';
  const selected = finding ? [s] : stories;
  const title = finding ? s.title : 'How long after shelters add beds should we look for a change?';
  const takeaway = !finding
    ? 'When shelters added beds, the number of people counted without shelter showed no clear rise or fall that year or the next. For every 100 additional beds, both studies’ 95% confidence intervals stayed within five people in either direction.'
    : studyTakeaway(s);
  const bottomLine = `<section class="bottom-line${finding?'':' brief-wrap'}" aria-labelledby="bottom-line">
    <h2 id="bottom-line">The bottom line</h2><p>${takeaway}</p>
  </section>`;
  const timeline = `<section class="brief-wrap windows" id="timing">
    <h2>What did each study count?</h2>
    <div class="timing">${stories.map((item,i) => `<a href="${url('finding',item.id)}" ${finding && s===item?'aria-current="page"':''}>
      <span class="brief-label">0${i+1}　${item.label}</span><b>${item.title} <span aria-hidden="true">→</span></b></a>`).join('')}</div>
    <p>The first two studies use some of the same data. The third starts with places where the count had already risen.${stories.some(item=>item.sheltered)?' The fourth counts people in shelter. A rise in that count does not tell us how many people stopped sleeping outside.':''}</p>
  </section>`;
  const resources = [
    ['quote','For the press','Quotes and sources','Keep the qualification and source with each quote. These drafts are for review only.',
      item => `<blockquote>“${answers[item.id] ?? item.answer} ${item.caveat}”

HHP-Lab · ${item.question}
${item.scope} · ${item.date} · Draft for review
Study run ${item.run}</blockquote>`],
    ['agents','For agents','Independent review guide','Copy the instructions and study text into your AI assistant. This preview has no public data archive.',
      item => `<blockquote>Check whether the numbers support the answer to this question. Explain the uncertainty and identify other possible explanations. Separate what you can verify from what would require the data and code. Cite the study run.

HHP-Lab · ${item.question}
${item.scope} · ${item.date} · Run ${item.run}
${item.summary}

${answers[item.id] ?? item.answer} ${item.caveat}</blockquote>`],
    ['researchers','For researchers','Methods and evidence','Open a study record to see the original estimate, study limits, citation and reproduction status.',
      item => evidence(item, finding ? 'evidence' : 'evidence-' + item.id)],
  ];
  const audiences = `<nav class="brief-wrap audiences" id="resources" aria-label="More resources">
    ${resources.map(([id,label,description]) => `<a href="#${id}"><strong>${label} <span aria-hidden="true">↗</span></strong>${description}</a>`).join('')}
    </nav>
    ${resources.map(([id,,heading,intro,content]) => `<section class="brief-wrap resource" id="${id}" tabindex="-1">
      <h2>${heading}</h2><p>${intro}</p>
      ${selected.map(item => `<h3>${item.label}</h3>${content(item)}`).join('')}
      <a href="#resources">Back to resources ↑</a>
    </section>`).join('')}`;
  return {css, html:`<div class="brief public">
    ${masthead()}
    <main id="main">${home ? frontPage(stories,url,cards ? studyTakeaway : undefined) : `<section class="brief-focus"><div class="brief-wrap ${finding?'brief-grid':'brief-topic'}">
      <div><div class="brief-label">${finding?s.label:'Shelter &amp; homelessness'}</div>
        <h1>${title}</h1>
        ${finding?bottomLine:'<p class="brief-answer">Start with the year the beds were added, then check the next year. If more people were already sleeping outside, ask a different question. How did places that added beds compare with places that didn’t change much?</p>'}
        ${finding?`<p class="limit">${s.caveat}</p>
          <p class="limit">What does ${s.sheltered?'<a href="/d/glossary/#sheltered">sheltered</a>':'<a href="/d/glossary/#unsheltered">unsheltered</a>'} mean in a <a href="/d/glossary/#pit">one-night count</a>?</p>`:''}
      </div>
      ${finding?`<div class="brief-figure"><div class="brief-label">${s.label} · ${s.sheltered?'Higher count':'No clear direction'}</div>
        ${chart(s)}<div class="explain">${s.sheltered?'Places with more beds can accommodate more people on count night. This does not tell us whether total homelessness rose or fell.':
          `The line crosses zero. That means the numbers are consistent with ${s.response?'either group seeing a larger drop':'both a drop and a rise'}.`}</div></div>`:''}
    </div></section>`}
    ${finding||cards?'':bottomLine}
    ${home?'':timeline}${audiences}
    </main></div>`};
}

const css = base + frontCss + `
.public,.public .brief-focus{background:#f6f7f8;color:#162e49}
.public .brief-head{background:#102f4b;color:white;border-bottom:5px solid #f0c45b}
.public .brief-logo svg path:first-child{fill:#f0c45b}
.public .brief-logo svg path:last-child{fill:#102f4b}
.public .brief-focus{border:0}
.public .brief-label{color:#195291}
.public .brief-answer{color:#334962}
.public .brief-head nav a:hover{box-shadow:0 3px #f0c45b}
.public .brief-head nav{flex-wrap:wrap;gap:4px 18px}
.public .glossary{max-width:790px;padding-top:40px;overflow-wrap:anywhere}
.glossary nav{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0}
.glossary nav a{background:#dcefea;padding:12px;font-weight:bold}
.glossary section{padding:24px 16px;border-top:1px solid #afbfcb;scroll-margin-top:12px}
.glossary section:target{background:#fff3d9;--bar:#b35c12}
.public .glossary h2{font-size:29px}
.public .glossary p{font:18px/1.55 Arial;margin:12px 0}
.public .limit{margin-top:14px;font:16px/1.5 Arial;color:#42566c}
.public .brief-figure{--plot-bg:white;--plot-accent:#14746b;background:white;box-shadow:0 4px 16px #182e451a}
.public .brief-figure>.brief-label{background:#214764;color:white}
.public .interval-label{font:14px Arial;letter-spacing:0;text-transform:none}
.explain{padding:0 clamp(16px,2vw,32px) 22px;font:16px/1.45 Arial}
.public :is(.bottom-line,.audiences a,.front-grid details,.glossary section:target){
  border-inline-start:8px solid var(--bar,#195291)
}
.bottom-line{--bar:#26704e;background:#e4ebe4;color:#183f30;padding:20px 24px}
.public .bottom-line :is(h2,h3){font:bold 14px/1.4 Arial;letter-spacing:.09em;text-transform:uppercase;margin-bottom:7px}
.bottom-line p{font:18px/1.5 Arial}
.bottom-line.brief-wrap{display:flex;gap:28px;align-items:center}
.public .bottom-line.brief-wrap h2{flex-shrink:0;margin:0}
.windows,.resource{padding-top:32px}
.timing{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin:26px 0 16px}
.timing a{--accent:#195291;padding:18px 20px 12px 0;border-top:3px solid var(--accent);position:relative;text-decoration:none}
.timing a:nth-child(2){--accent:#12695d}
.timing a:nth-child(3){--accent:#98501e}
.timing .brief-label,.timing b span{color:var(--accent)}
.timing a:before{content:'';position:absolute;top:-8px;left:0;width:13px;height:13px;background:var(--accent);border-radius:50%}
.timing b{display:block;margin-top:10px;font:600 20px/1.32 Georgia}
.timing a:is(:hover,[aria-current]) b{text-decoration:underline}
.windows p,.resource>p{color:#42566c;font:16px/1.5 Arial;margin-top:10px}
.audiences{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding-top:32px}
.audiences a{background:#e2ebf6;color:#163f70;padding:20px;text-decoration:none;font:16px/1.4 Arial}
.audiences a:nth-child(2){--bar:#087367;background:#dcefea;color:#15584e}
.audiences a:nth-child(3){--bar:#b35c12;background:#faebce;color:#753f12}
.audiences strong{display:flex;justify-content:space-between;font:600 23px/1.25 Georgia;margin-bottom:6px}
.audiences a:hover strong{text-decoration:underline}
.resource{display:none;max-width:780px;scroll-margin-top:12px}
.resource:target{display:block}
.resource blockquote{margin:18px 0;padding:20px;background:white;border-left:4px solid #195291;white-space:pre-line;overflow-wrap:anywhere;font:17px/1.55 Arial}
.resource h3{margin:24px 0 12px}
.resource details{background:white;margin-bottom:16px}
@media(max-width:850px){
.bottom-line.brief-wrap{display:grid;gap:7px}
.bottom-line{padding:16px}
.bottom-line p{font-size:17px}
.timing,.audiences{grid-template-columns:1fr}
.timing a{border-left:3px solid var(--accent);border-top:0;padding:0 0 24px 20px}
.timing a:before{left:-7px;top:3px}
.public .brief-grid{gap:24px}
.public .brief-figure{max-width:none}
}
`;
