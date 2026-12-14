import { css as base } from './policy.mjs';

// Plain HTTP on the Tailnet may lack the Clipboard API. Leave the text
// selected for manual copying if the browser also blocks legacy copy.
export const copyScript = `
const button = document.querySelector('#copy');
const block = document.querySelector('#excerpt');
button.hidden = false;
button.addEventListener('click', async () => {
  let copied = false;
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(block.textContent);
      copied = true;
    }
  } catch {}
  if (!copied) {
    window.getSelection().selectAllChildren(block);
    try { copied = document.execCommand('copy'); } catch {}
  }
  document.querySelector('#result').textContent = copied
    ? 'Quote and source copied.' : 'Text selected. Use your device’s Copy command.';
});`;

const answers = {
  'shelter-beds-same-year': 'In the year shelters added beds, the number of people counted without shelter showed no clear pattern. A small drop and a small rise both fit the data.',
  'shelter-beds-one-year-lag': 'Even a year after shelters added beds, the counts left room for a small drop or a small rise in the number of people without shelter. We can’t tell whether adding beds caused a change.',
  'shelter-capacity-after-prior-unsheltered-rise': 'After the number of people counted without shelter rose, we couldn’t tell whether the next count changed more in places that added beds than in places where bed numbers stayed roughly the same. The comparison can’t establish cause and effect.',
};

export function render({page, stories, story: s, url, chart, evidence}) {
  const finding = page === 'finding';
  const home = page === 'home';
  const path = url('finding',s.id);
  const press = finding ? '#quote' : path + '#quote';
  const title = home ? 'If our town adds shelter beds, will fewer people sleep outside?' :
    finding ? s.title : 'How long after shelters add beds should we look for a change?';
  const answer = home ? 'We can’t predict that for your town. Where shelters added beds, the counts showed no clear drop or rise that year or the next. Those counts can’t tell us who found a place to stay.' :
    finding ? answers[s.id] : 'Start with the year the beds were added, then check the next year. If more people were already sleeping outside, ask a different question. How did places that added beds compare with places that didn’t change much?';
  const timeline = `<section class="brief-wrap windows">
    <h2>Does the timing matter?</h2>
    <div class="timing">${stories.map((item,i) => `<a href="${url('finding',item.id)}" ${finding && s===item?'aria-current="page"':''}>
      <span class="brief-label">0${i+1}　${item.label}</span><b>${item.title} <span aria-hidden="true">→</span></b></a>`).join('')}</div>
    <p>The first two studies use some of the same data. The third starts with places where the count had already risen.</p>
  </section>`;
  const quote = `<section id="quote" tabindex="-1" class="brief-wrap quote">
    <h2>Quote this finding</h2>
    <p>Preview only. Keep the qualification and source with the quote.</p>
    <blockquote id="excerpt">“${answers[s.id]} ${s.caveat}”

HHP-Lab · ${s.question}
${s.scope} · ${s.date} · Draft for review
Study run ${s.run}</blockquote>
    <button hidden id="copy" type="button">Copy quote and source</button> <span role="status" id="result"></span>
    <h3>Check the numbers</h3>
    ${evidence(s)}
    <script>${copyScript}</script>
  </section>`;
  return {css, html:`<div class="brief public">
    <header class="brief-head"><div class="brief-wrap">
      <a class="brief-logo" href="${url('home')}"><svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><path fill="#215aa0" d="M1 15 18 1l17 14v20H1z"/><path fill="white" d="M9 16h5v5h8v-5h5v14h-5v-5h-8v5H9z"/></svg>HHP-Lab</a>
      <span>Homelessness<br>in your community</span>
      <nav aria-label="Explore"><a href="${url('topic')}">Shelter questions</a><a href="${press}">For the press ↗</a></nav>
    </div></header>
    <main id="main"><section class="brief-focus"><div class="brief-wrap ${home||finding?'brief-grid':'brief-topic'}">
      <div><div class="brief-label">${finding?s.label:'Shelter &amp; homelessness'}</div>
        <h1>${title}</h1><p class="brief-answer">${answer}</p>
        ${finding?`<p class="limit">${s.caveat}</p>`:''}
        ${home||finding?`<a class="brief-link" href="${finding?press:path}">${finding?'Quote this finding':'See what happened that year'} →</a>`:''}
      </div>
      ${home||finding?`<div class="brief-figure"><div class="brief-label">${s.label} · No clear direction</div>
        ${chart(s)}<div class="explain">The line crosses zero. That means the numbers are consistent with ${s.response?'either group seeing a larger drop':'both a drop and a rise'}.</div></div>`:''}
    </div></section>
    <div class="brief-wrap brief-callout"><b>What to ask locally</b><span>${s.response?'Was the number of people sleeping outside already rising before the shelter expanded?':'How many people who used a shelter here moved into lasting housing? A count on one night each year can’t tell us that.'}</span></div>
    ${finding?quote:''}${timeline}
    </main></div>`};
}

const css = base + `
.public,.public .brief-focus{background:#f6f7f8;color:#162e49}
.public .brief-head{background:white}
.public .brief-focus{border-top:3px solid #245694}
.public .brief-label,.public .brief-head nav a:last-child{color:#195291}
.public .brief-answer{color:#334962}
.public .brief-head nav a:hover{box-shadow:0 3px #245694}
.public .limit{margin-top:14px;font:16px/1.5 Arial;color:#42566c}
.public a.brief-link,.public button{background:#195291;color:white;cursor:pointer;border:0;font:700 16px Arial;padding:14px 18px}
.public a.brief-link:hover,.public button:hover{background:#10385e}
.public .brief-figure{--plot-bg:white;--plot-accent:#1c67a1;background:white;border:1px solid #cbd5df;box-shadow:0 4px 14px #182e4510}
.public .brief-figure>.brief-label{background:#e3edf7}
.public .interval-label{font:14px Arial;letter-spacing:0;text-transform:none}
.explain{padding:0 clamp(16px,2vw,32px) 22px;font:16px/1.45 Arial}
.public .brief-callout{border-top:1px solid #b0bfca}
.public .brief-callout b{border-color:#3376af}
.windows,.quote{padding-top:32px}
.timing{display:grid;grid-template-columns:repeat(3,1fr);margin:26px 0 16px}
.timing a{padding:18px 20px 12px 0;border-top:2px solid #94afcd;position:relative;text-decoration:none}
.timing a:before{content:'';position:absolute;top:-7px;left:0;width:12px;height:12px;background:#205990;border-radius:50%}
.timing b{display:block;margin-top:10px;font:600 20px/1.32 Georgia}
.timing a:is(:hover,[aria-current]) b{text-decoration:underline}
.windows p,.quote>p,.quote #result{color:#42566c;font:16px/1.5 Arial;margin-top:10px}
.quote{max-width:780px;padding-bottom:30px;border-bottom:1px solid #afbfcb}
.quote blockquote{margin:18px 0;padding:20px;background:white;border-left:4px solid #195291;white-space:pre-line;overflow-wrap:anywhere;font:17px/1.55 Arial}
.quote h3{margin:24px 0 12px}
.quote details{background:white}
@media(max-width:850px){
.timing{grid-template-columns:1fr}
.timing a{border-left:2px solid #94afcd;border-top:0;padding:0 0 24px 20px}
.timing a:before{left:-7px;top:3px}
.public .brief-grid{gap:24px}
.public .brief-figure{max-width:none}
}
`;
