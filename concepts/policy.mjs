// Public Policy Review. Align the time windows, keep unlike measures separate.
export function render({page, stories, story: s, url, chart, evidence}) {
  const home = page === 'home';
  const finding = page === 'finding';
  const mark = `<svg aria-hidden="true" width="38" height="36" viewBox="0 0 38 36" fill="currentColor">
    <path d="M0 11 19 1l19 10v3H0zm3 6h6v13H3zm13 0h6v13h-6zm13 0h6v13h-6zM0 33h38v3H0z"/></svg>`;
  const nav = `<header class="brief-head"><div class="brief-wrap">
    <a class="brief-logo" href="${url('home')}">${mark} HHP-Lab</a>
    <span>Homelessness<br>Policy Review</span>
    <nav aria-label="Research"><a href="${url('home')}" ${home?'aria-current="page"':''}>Briefing</a>
    <a href="${url('topic')}" ${page==='topic'?'aria-current="page"':''}>Shelter studies</a></nav></div></header>`;
  const table = `<section class="brief-wrap brief-list">
    <div class="brief-heading"><h2>${finding ? 'Related research' : 'Shelter and temporary housing'}</h2>
    ${home ? `<a href="${url('topic')}">Compare the studies →</a>` : ''}</div>
    <p>All three studies count people on one night each year. The first two share data and ask about different time periods. The third compares groups of places after a rise in homelessness.</p>
    ${stories.map((item,i) => `<a class="brief-row" href="${url('finding',item.id)}" ${finding && item===s?'aria-current="page"':''}>
      <span>0${i+1}　${item.label}</span>
      <div><h3>${item.title}</h3>${home||finding?'':`<p>${item.answer}</p>`}</div>
      <span>${item.scope}</span><b aria-hidden="true">↗</b></a>`).join('')}
    </section>`;
  const focus = `<section class="brief-focus"><div class="brief-wrap brief-grid">
    <div>
      <div class="brief-label">${home?'Research brief':'Shelter research'}　/　${s.label}</div>
      <h1>${s.title}</h1>
      <p class="brief-answer">${s.answer}</p>
      <div class="brief-meta">${s.scope}　·　<time>${s.date}</time></div>
      ${home ? `<a class="brief-link" href="${url('finding',s.id)}">Read the full brief　→</a>` : ''}
    </div>
    <div class="brief-figure">
      <div class="brief-label">Finding　/　Inconclusive</div>${chart(s)}
    </div>
  </div></section>
  <div class="brief-wrap brief-callout"><b>Policy limits</b><span>${s.caveat}</span></div>`;
  const deeper = `<section class="brief-wrap brief-deeper">
    <div><h2>Before citing this study</h2>
      <p>${s.response ? 'The study compares areas where bed capacity grew by more than 5% with areas where it changed by at most 5% in either direction. Its scale differs from the other two studies.' :
       'This comparison looks at changes within each area. A single-night count cannot measure everyone who used shelter over the year. The study does not track outcomes for individual people.'}</p>
      <p>Include the time period and range when quoting this estimate. The result alone cannot establish the effect of opening a shelter in a particular community.</p></div>
    <aside><div class="brief-label">Study record</div>
      <p>Publisher replay · ${s.reproducibility === 'partial' ? 'Partial' : 'Passed'}<br>Independent review pending</p>
      ${evidence(s)}</aside>
  </section>`;
  const topic = `<section class="brief-focus"><div class="brief-wrap brief-topic">
    <div class="brief-label">Study comparison　/　Shelter capacity</div>
    <h1>When do we look for change?</h1>
    <p class="brief-answer">A community can add beds while homelessness is already rising. The timing matters when interpreting what happens next.</p>
    </div></section>`;
  return {css,html:`<div class="brief">${nav}<main id="main">${home||finding?focus:topic}${finding?deeper:''}${table}</main></div>`};
}

export const css = `
.brief {background:#fffefb;color:#142e46;font-family:Arial,sans-serif;min-height:100vh;padding-bottom:60px}
.brief a{color:inherit;text-underline-offset:5px}
.brief-wrap{width:min(1190px,90%);margin:auto}
.brief-head .brief-wrap,.brief-logo,.brief-head nav,.brief-heading,.brief-callout{display:flex;align-items:center}
.brief-head .brief-wrap{min-height:86px;gap:22px}
.brief-logo{gap:13px;font:700 32px Georgia,serif;letter-spacing:-1.3px;text-decoration:none}
.brief-head .brief-wrap>span{border-left:1px solid #bcc4c8;padding-left:22px;font:700 13px/1.25 Arial;letter-spacing:.025em}
.brief-head nav{margin-left:auto;gap:30px;font-size:15px;font-weight:bold}
.brief-head nav a{padding:10px 0;text-decoration:none}
.brief-head nav a:is(:hover,[aria-current]){box-shadow:0 3px #b26715}
.brief-focus{background:#102f4b;color:#fffef6;border-top:5px solid #efb346;padding:clamp(34px,4vw,62px) 0}
.brief-grid{display:grid;grid-template-columns:1.17fr 1fr;align-items:center;gap:6%}
.brief-label,.brief-row>span:first-child,.brief-callout b{font:bold 12px/1.45 Arial,sans-serif;letter-spacing:.115em;text-transform:uppercase}
.brief-focus .brief-label{color:#ffcb68}
.brief h1,.brief h2,.brief h3,.brief p{margin:0}
.brief h1{max-width:21ch;font:500 clamp(37px,4.1vw,62px)/1.04 Georgia,serif;letter-spacing:-.04em;margin:20px 0}
.brief .brief-answer{max-width:60ch;font:400 clamp(17px,1.38vw,21px)/1.48 Arial,sans-serif;color:#edf4fa}
.brief-meta{font-size:14px;line-height:1.5;color:#c8d9e5;margin-top:15px}
.brief-meta time{white-space:nowrap}
.brief a.brief-link{display:inline-block;background:#ffcb68;color:#102f4b;font-weight:bold;padding:14px 19px;margin-top:26px;text-decoration:none}
.brief a.brief-link:hover{background:white}
.brief-figure{--plot-bg:#fffefb;--plot-ink:#102f4b;--plot-accent:#a45614}
.brief-figure>.brief-label{padding:12px clamp(16px,2vw,32px);background:#214764;color:white}
.brief-callout{gap:24px;padding:22px 0;border-bottom:1px solid #b0bfca;font:17px/1.45 Arial}
.brief-callout b{border-left:5px solid #efb346;padding:6px 0 6px 14px;flex-shrink:0}
.brief-list,.brief-deeper{padding-top:40px}
.brief-heading{justify-content:space-between;gap:12px;flex-wrap:wrap}
.brief-heading a{font-weight:bold}
.brief h2{font:500 clamp(28px,2.7vw,42px)/1.1 Georgia;letter-spacing:-.035em}
.brief-list>p,.brief-deeper p,.brief-row p{max-width:80ch;font:16px/1.5 Arial;color:#394f61;margin-top:12px}
.brief-list>p{margin-bottom:26px}
.brief-row{display:grid;align-items:baseline;grid-template-columns:1fr 2.65fr 1.25fr 24px;gap:20px;padding:23px 0;text-decoration:none;border-top:1px solid #afbfcb}
.brief-row:hover h3,.brief-row[aria-current] h3{text-decoration:underline}
.brief-row>span:first-child{color:#854408}
.brief-row>span{font-size:14px;line-height:1.45}
.brief-row h3{font:600 21px/1.24 Georgia}
.brief-deeper{display:grid;grid-template-columns:1.2fr 1fr;gap:5%;padding-bottom:35px;border-bottom:1px solid #afbfcb}
.brief-deeper aside{min-width:0}
.brief-deeper details{margin-top:14px}
@media(max-width:850px){
 .brief-grid,.brief-deeper{grid-template-columns:1fr;gap:26px}
 .brief-row{grid-template-columns:1fr 26px;gap:9px}
 .brief-row b{grid-column:2;grid-row:1}
 .brief-row div,.brief-row span{grid-column:1}
 .brief h1{max-width:25ch}
 .brief-figure{max-width:580px}
}
@media(max-width:620px){
 .brief-head .brief-wrap{flex-wrap:wrap;gap:6px 14px;padding:14px 0 4px}
 .brief-logo{font-size:24px;gap:6px}
 .brief-logo svg{width:26px}
 .brief-head .brief-wrap>span{font-size:11px;padding-left:12px}
 .brief-head nav{width:100%;margin:0;font-size:14px}
 .brief-callout{display:grid;gap:10px}
 .brief-list,.brief-deeper{padding-top:26px}
 .brief h1{font-size:34px}
}`;
