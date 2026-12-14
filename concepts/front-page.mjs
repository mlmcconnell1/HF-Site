// Illustrations show the subject of each question, never a measured trend.
const windows = (x,y,cols,rows) => Array.from({length:cols*rows},(_,i) =>
  `<rect x="${x+i%cols*13}" y="${y+Math.floor(i/cols)*16}" width="6" height="9" fill="${i%3?'#fff2ce':'#ffc755'}"/>`).join('');

const block = (x,y,color) => `<g transform="translate(${x} ${y})">
  <path fill="${color}" d="M0 0h57v93H0z"/>${windows(6,9,4,4)}
  <path fill="#143954" d="M-3 0v-5h63v5zM21 93V74h15v19z"/></g>`;

const pictures = {
  'shelter-beds-same-year': `<path fill="#abcce6" d="M0 0h320v172H0z"/>
    <circle cx="257" cy="45" r="30" fill="#ffcb5a"/>
    ${block(239,82,'#5884a7')}${block(178,57,'#38628b')}
    <path fill="#214764" d="M0 136h320v36H0zM0 0h22v150H0zM300 0h20v150h-20z"/>
    <path d="M41 66v82m0-31h230v31m0-48v17" fill="none" stroke="#102f4b" stroke-width="10" stroke-linecap="round"/>
    <rect x="46" y="90" width="220" height="22" rx="6" fill="#fffaf0"/>
    <rect x="49" y="74" width="62" height="16" rx="8" fill="white"/>
    <path fill="#efab42" d="M105 84h138q15 0 15 15v29H105z"/><path fill="#ffdb86" d="M105 84h19v44h-19z"/>`,
  'shelter-beds-one-year-lag': `<path fill="#bce2dc" d="M0 0h320v172H0z"/>
    <circle cx="71" cy="61" r="36" fill="#ffce64"/>
    <path fill="#68ac9a" d="M0 104Q65 53 165 110T320 65V172H0z"/>
    <path fill="#246859" d="M0 123Q69 93 162 131T320 91V172H0z"/>
    <g transform="translate(94 27) rotate(-6 75 60)">
    <rect x="7" y="8" width="149" height="119" rx="9" fill="#134b4e"/>
    <rect width="149" height="119" rx="9" fill="#fffaf0"/>
    <path fill="#167069" d="M0 33V9Q0 0 9 0H140Q149 0 149 9V33Z"/>
    <path d="M30 -6v19m90-19v19" stroke="#102f4b" stroke-width="9" stroke-linecap="round"/>
    <path fill="#e7d9b8" d="M15 49h119v51H15z"/>
    <path d="M15 66h119M15 83h119M32 49v51M49 49v51M66 49v51M83 49v51M100 49v51M117 49v51" stroke="#fffaf0" stroke-width="4"/>
    <circle cx="92" cy="75" r="12" fill="#efaf35" stroke="#174c4a" stroke-width="3"/></g>`,
  'shelter-capacity-after-prior-unsheltered-rise': `<path fill="#f9dfaf" d="M0 0h320v172H0z"/>
    <circle cx="162" cy="69" r="45" fill="#ef9855"/>
    <path fill="#cf8357" d="M0 54L45 28l101 81 87-79 87 66v76H0z"/>
    ${block(14,47,'#38628b')}${block(69,81,'#a54e39')}${block(198,44,'#a54e39')}${block(252,68,'#38628b')}
    <path fill="#214764" d="M0 134h320v38H0z"/>
    <path fill="#559798" d="M129 134h67l47 38H80z"/>
    <path d="M109 134q52-52 106 0" fill="none" stroke="#143954" stroke-width="7"/>`,
};

export function frontPage(stories,url) {
  const latest = [...stories].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0];
  return `<div class="brief-wrap front">
    <h1>Questions about homelessness</h1>
    <p>When a community adds shelter beds, do fewer people sleep outside? Explore what the counts can tell us.</p>
    <div class="front-grid" id="timing">
      ${stories.map(item=>`<article><a href="${url('finding',item.id)}">
        <svg viewBox="0 0 320 172" aria-hidden="true">${pictures[item.id]}</svg>
        <div class="brief-label">${item.label}</div>
        <h2>${item.title}</h2>
        <small>${item.scope}</small>
        <strong>Read the finding →</strong>
      </a></article>`).join('')}
      <aside aria-label="Latest updates">
        <h2>What’s new</h2>
        <time>${latest.date}</time>
        <a href="${url('topic')}">Shelter beds and one-night counts ↗</a>
        <p>Three studies look at the year beds were added, the following year and places where homelessness had already risen.</p>
        <details><summary>Get findings by email</summary>
          <p>Preview only. Signups are closed.</p>
          <b>Sample email</b>
          <p>Did fewer people sleep outside after shelters added beds? The counts showed no clear direction. A one-night count can’t tell us who moved indoors.</p>
          <a href="${url('finding',latest.id)}">Read the study →</a>
        </details>
      </aside>
    </div>
    <p class="context">The first two studies share some data. The third compares groups of places. <a href="${url('topic')}">Why timing matters →</a></p>
  </div>`;
}

export const frontCss = `
.public .front{padding:36px 0 28px}
.public .front h1{margin:0 0 10px;max-width:none;font-size:clamp(34px,4vw,56px)}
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
@media(max-width:1040px){.front-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.front-grid{grid-template-columns:1fr}.public .front{padding-top:24px}}
`;
