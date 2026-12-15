import { studyArt } from '../src/lib/study-art.ts';
import mission from '../editorial/home.json' with { type: 'json' };

function studyCard(item,href,takeaway) {
  return `<article><a href="${href}">
    <div class="brief-label">${item.label}</div>
    <h2>${item.title}</h2>
    <svg viewBox="-80 0 480 172" aria-hidden="true">${studyArt(item.id)}</svg>
    <div class="bottom-line"><h3>The bottom line</h3><p>${takeaway}</p></div>
    <small>${item.scope}</small>
    <strong>Read the finding →</strong>
  </a></article>`;
}

export function frontPage(stories,url,cardTakeaway) {
  const latest = [...stories].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0];
  const cards = cardTakeaway ? `<div class="study-cards">${stories.map(item=>
    studyCard(item,url('finding',item.id),cardTakeaway(item))).join('')}</div>` : '';
  return `<div class="brief-wrap front">
    <h1>${mission.heading}</h1>
    <p>${mission.tagline}</p>
    <div class="front-grid${cards?' card-layout':''}" id="timing">
      ${cards || stories.map(item=>`<article><a href="${url('finding',item.id)}">
        <svg viewBox="0 0 320 172" aria-hidden="true">${studyArt(item.id,false)}</svg>
        <div class="brief-label">${item.label}</div>
        <h2>${item.title}</h2>
        <small>${item.scope}</small>
        <strong>Read the finding →</strong>
      </a></article>`).join('')}
      <aside aria-label="Latest updates">
        <h2>What’s new</h2>
        <time>${latest.date}</time>
        ${latest.sheltered?`<a href="${url('finding',latest.id)}">Shelter beds and the sheltered count ↗</a>
        <p>Our latest study looks at people counted in shelter across 107 metro areas.</p>
        <time>${stories[0].date}</time>`:''}
        <a href="${url('topic')}">Shelter beds and unsheltered counts ↗</a>
        <p>Three studies look at the year beds were added, the following year and places where homelessness had already risen.</p>
        <details><summary>Get findings by email</summary>
          <p>Preview only. Signups are closed.</p>
          <b>Sample email</b>
          <p>Did fewer people sleep outside after shelters added beds? The counts showed no clear direction. A one-night count can’t tell us who moved indoors.</p>
          <a href="${url('finding',stories[0].id)}">Read the study →</a>
        </details>
      </aside>
    </div>
    <p class="context">${latest.sheltered?'The first three studies count people without shelter. The fourth counts people in shelter.':'The first two studies share some data. The third compares groups of places.'} <a href="${url('topic')}">Compare the studies →</a></p>
  </div>`;
}

export const frontCss = `
.public .front{padding:36px 0 28px}
.public .front h1{margin:0 0 10px;max-width:none;font-size:clamp(34px,4vw,56px);text-wrap:balance}
.front>p{font:18px/1.5 Arial;color:#334962}
.front-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,.94fr);gap:22px;margin:28px 0 20px}
.front-grid article{background:white;box-shadow:0 2px 10px #102f4b10}
.front-grid article a{height:100%;display:flex;flex-direction:column;text-decoration:none}
.front-grid svg{display:block;width:100%;margin-bottom:20px}
.front-grid article a>*:not(svg){margin-inline:18px}
.front-grid article:nth-child(2) .brief-label{color:#12695d}
.front-grid article:nth-child(3) .brief-label{color:#98501e}
.public .front-grid h2{font:600 clamp(22px,1.75vw,26px)/1.16 Georgia;letter-spacing:-.025em;margin-block:10px 16px}
.front-grid article a:hover h2{text-decoration:underline}
.front-grid small{font:14px/1.45 Arial;color:#42566c;margin-bottom:20px}
.front-grid strong{margin-top:auto;padding:15px 0 18px;border-top:1px solid #d6dfea;font:700 15px Arial;color:#195291}
.front-grid aside{border-top:5px solid #f0c45b;padding:0 0 0 4px}
.public .front-grid aside h2{font-size:30px}
.front-grid time{display:block;font:700 14px Arial;color:#42566c;margin-bottom:10px}
.front-grid aside a,.front .context a{font-weight:bold;color:#195291;text-decoration:none}
.front-grid aside a:hover,.front .context a:hover{text-decoration:underline}
.front-grid aside a{font-size:18px;line-height:1.35}
.front-grid aside p,.front .context{font:16px/1.5 Arial;color:#334962}
.front-grid aside p{margin:8px 0 16px}
.front-grid details{background:#e2ebf6;padding:16px}
.front-grid summary{cursor:pointer;font-weight:bold}
.front-grid details a{font-size:16px}
.front-grid.card-layout{grid-template-columns:minmax(0,3.5fr) minmax(218px,1fr);gap:28px}
.study-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
.study-cards article,.study-cards article a{display:grid;grid-template-rows:subgrid;grid-row:span 6;row-gap:0}
.study-cards article a{height:auto}
.study-cards .brief-label{padding-top:20px}
.public .study-cards h2{font-size:clamp(23px,2vw,30px)}
.study-cards svg{aspect-ratio:480/172;margin-bottom:16px}
.study-cards .bottom-line{padding:14px 16px}
.study-cards .bottom-line p{font:16px/1.45 Arial}
.study-cards small{margin-block:14px}
.study-cards article:hover{box-shadow:0 3px 16px #102f4b25}
.study-cards a:focus-visible h2{text-decoration:underline}
@media(max-width:1040px){.front-grid.card-layout{grid-template-columns:1fr}}
@media(max-width:720px){.study-cards{grid-template-columns:1fr}}
@media(max-width:1040px){.front-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.front-grid{grid-template-columns:1fr}.public .front{padding-top:24px}}
`;
