const css = `
.ed-page {
  --ed-paper: #f4f0e5;
  --ed-ink: #183a30;
  --ed-muted: #46594f;
  --ed-rule: #b6b9a9;
  --ed-copper: #934526;
  background: var(--ed-paper);
  color: var(--ed-ink);
  font-family: Georgia, 'Times New Roman', serif;
  min-height: 100vh;
  padding: 0 clamp(18px, 5vw, 76px) 64px;
}
.ed-mast, .ed-main, .ed-footer { max-width: 1320px; margin-inline: auto; }
.ed-mast { border-bottom: 1px solid var(--ed-ink); }
.ed-topline {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 13px 0 10px;
  color: var(--ed-muted);
  font: 600 12px/1.35 system-ui, sans-serif;
  letter-spacing: .08em;
}
.ed-brandrow { display: flex; justify-content: space-between; align-items: end; padding: 9px 0 16px; gap: 18px; }
.ed-brand { color: var(--ed-ink); font-size: clamp(38px, 7vw, 76px); line-height: .82; letter-spacing: -.065em; font-weight: 700; text-decoration: none; }
.ed-mark { color: var(--ed-copper); font: 600 13px/1.4 system-ui, sans-serif; letter-spacing: .06em; text-align: right; }
.ed-nav { display: flex; gap: 25px; align-items: center; border-top: 1px solid var(--ed-rule); padding: 11px 0; font: 650 13px/1.25 system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; }
.ed-nav a, .ed-link { color: var(--ed-ink); text-decoration: none; border-bottom: 1px solid transparent; }
.ed-nav a:hover, .ed-link:hover { border-color: var(--ed-copper); color: var(--ed-copper); }
.ed-page a:focus-visible { outline: 2px solid var(--ed-copper); outline-offset: 4px; }
.ed-issue { display: flex; justify-content: space-between; gap: 12px; padding: 15px 0 11px; border-bottom: 1px solid var(--ed-rule); color: var(--ed-muted); font: 650 12px/1.4 system-ui, sans-serif; letter-spacing: .07em; text-transform: uppercase; }
.ed-kicker { margin: 0 0 12px; color: var(--ed-copper); font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; }
.ed-homelead { display: grid; grid-template-columns: minmax(0, .92fr) minmax(360px, 1.08fr); gap: clamp(26px, 4vw, 60px); align-items: center; padding: 28px 0 27px; border-bottom: 1px solid var(--ed-ink); }
.ed-leadcopy h1, .ed-title { max-width: 780px; margin: 0 0 17px; font-size: clamp(39px, 5.6vw, 72px); line-height: .99; letter-spacing: -.052em; font-weight: 500; }
.ed-deck { max-width: 620px; margin: 0 0 14px; font-size: clamp(21px, 2.5vw, 30px); line-height: 1.28; letter-spacing: -.02em; }
.ed-byline { color: var(--ed-muted); font: 600 14px/1.5 system-ui, sans-serif; }
.ed-takeaway { max-width: 610px; margin: 15px 0 0; padding: 3px 0 3px 14px; border-left: 3px solid var(--ed-copper); color: #35483f; font: 16px/1.5 system-ui, sans-serif; }
.ed-takeaway strong { color: var(--ed-ink); }
.ed-homeaction { display: flex; flex-wrap: wrap; gap: 12px 22px; align-items: center; margin-top: 19px; }
.ed-action { display: inline-block; padding: 12px 16px; background: var(--ed-ink); color: var(--ed-paper) !important; font: 700 13px/1.25 system-ui, sans-serif; text-decoration: none; }
.ed-action:hover { background: var(--ed-copper); }
.ed-herofigure { margin: 0; }
.ed-heroart { display: block; width: 100%; background: #e9dfca; border: 1px solid var(--ed-ink); }
.ed-artnote { margin: 6px 0 0; color: var(--ed-muted); font: 12px/1.4 system-ui, sans-serif; }
.ed-sectionhead { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 23px 0 10px; border-bottom: 1px solid var(--ed-ink); }
.ed-sectionhead h2 { margin: 0; font-size: clamp(24px, 3vw, 35px); font-weight: 500; letter-spacing: -.035em; }
.ed-sectionhead span { color: var(--ed-muted); font: 650 12px/1.4 system-ui, sans-serif; letter-spacing: .07em; text-transform: uppercase; }
.ed-related { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-bottom: 1px solid var(--ed-ink); }
.ed-card { min-width: 0; padding: 17px 20px 20px 0; }
.ed-card + .ed-card { padding-left: 20px; border-left: 1px solid var(--ed-rule); }
.ed-card h3 { margin: 9px 0 10px; font-size: 22px; line-height: 1.17; font-weight: 500; letter-spacing: -.025em; }
.ed-cardheadline, .ed-topicheading { color: var(--ed-ink) !important; font: inherit !important; line-height: inherit !important; letter-spacing: inherit !important; text-decoration: none !important; text-transform: none !important; }
.ed-cardheadline:hover, .ed-topicheading:hover { color: var(--ed-copper) !important; }
.ed-card p { margin: 0 0 13px; color: #35483f; font-size: 15px; line-height: 1.5; }
.ed-cardmeta { color: var(--ed-copper); font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
.ed-link { display: inline-block; padding-bottom: 3px; border-color: var(--ed-rule); font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: .07em; text-transform: uppercase; }
.ed-topicintro { max-width: 930px; padding: 36px 0 23px; }
.ed-topicintro .ed-title { margin-bottom: 13px; font-size: clamp(42px, 6vw, 72px); }
.ed-topicintro p:last-child { max-width: 760px; margin: 0; color: #35483f; font-size: 19px; line-height: 1.5; }
.ed-topic-grid { border-top: 1px solid var(--ed-ink); }
.ed-topic-card { display: grid; grid-template-columns: minmax(120px, .22fr) minmax(0, 1fr) auto; gap: 22px; align-items: start; padding: 19px 0 21px; border-bottom: 1px solid var(--ed-rule); }
.ed-topic-card h2 { margin: 0 0 8px; font-size: clamp(21px, 3vw, 30px); line-height: 1.12; letter-spacing: -.03em; font-weight: 500; }
.ed-topic-card p { max-width: 700px; margin: 0; color: #35483f; font-size: 15px; line-height: 1.5; }
.ed-topic-card .ed-qualification { margin-top: 8px; }
.ed-window { padding-top: 4px; color: var(--ed-copper); font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
.ed-scope { padding-top: 4px; color: var(--ed-muted); font: 600 12px/1.45 system-ui, sans-serif; text-align: right; }
.ed-comparison { max-width: 820px; margin: 14px 0 0; color: #35483f; font: 16px/1.55 system-ui, sans-serif; }
.ed-findhead { padding: 31px 0 20px; border-bottom: 1px solid var(--ed-ink); }
.ed-findhead .ed-title { max-width: 1000px; margin: 0 auto 15px; font-size: clamp(36px, 5.5vw, 68px); }
.ed-findmeta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 20px; color: var(--ed-muted); font: 600 13px/1.4 system-ui, sans-serif; }
.ed-findmeta strong { color: var(--ed-ink); }
.ed-statusbar { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 15px; }
.ed-status { display: inline-flex; align-items: center; gap: 7px; padding: 7px 10px; border: 1px solid #9fa99b; color: var(--ed-ink); font: 700 12px/1.25 system-ui, sans-serif; }
.ed-status--verdict { background: #e8dfca; border-color: var(--ed-copper); }
.ed-status--replay { background: #e7ebe0; }
.ed-answergrid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(240px, .65fr); gap: clamp(22px, 5vw, 72px); padding: 21px 0 26px; border-bottom: 1px solid var(--ed-rule); }
.ed-answergrid h2 { margin: 0 0 9px; color: var(--ed-copper); font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; }
.ed-answer { margin: 0; font-size: clamp(21px, 2.7vw, 30px); line-height: 1.32; letter-spacing: -.025em; }
.ed-sidefact { padding-left: 16px; border-left: 1px solid var(--ed-copper); color: #35483f; font: 15px/1.5 system-ui, sans-serif; }
.ed-sidefact p { margin: 0 0 12px; }
.ed-sidefact p:last-child { margin: 0; }
.ed-chart { padding: 24px 0 5px; }
.ed-chart h2, .ed-evidence h2 { margin: 0 0 12px; font-size: clamp(24px, 3vw, 35px); font-weight: 500; letter-spacing: -.035em; }
.ed-chartnote { margin: 0 0 12px; color: var(--ed-muted); font: 14px/1.5 system-ui, sans-serif; }
.ed-evidence { padding: 20px 0; border-top: 1px solid var(--ed-ink); }
.ed-evidence > h2 { margin-bottom: 5px; }
.ed-footer { display: flex; justify-content: space-between; gap: 18px; margin-top: 26px; padding-top: 10px; border-top: 1px solid var(--ed-ink); color: var(--ed-muted); font: 13px/1.5 system-ui, sans-serif; }
.ed-footer p { margin: 0; }
@media (max-width: 760px) {
  .ed-page { padding-right: 17px; padding-left: 17px; }
  .ed-topline { font-size: 11px; }
  .ed-mark { max-width: 125px; }
  .ed-nav { gap: 20px; }
  .ed-homelead { grid-template-columns: 1fr; gap: 20px; padding-top: 24px; }
  .ed-leadcopy h1 { font-size: clamp(40px, 11vw, 60px); }
  .ed-related { grid-template-columns: 1fr; }
  .ed-card, .ed-card + .ed-card { padding: 15px 0; border-left: 0; border-bottom: 1px solid var(--ed-rule); }
  .ed-card:last-child { border-bottom: 0; }
  .ed-card h3 { font-size: 23px; }
  .ed-topic-card { grid-template-columns: 1fr auto; gap: 6px 12px; }
  .ed-topic-card .ed-window { grid-column: 1; }
  .ed-topic-card .ed-scope { grid-column: 2; grid-row: 1; max-width: 140px; }
  .ed-topic-card > div:nth-child(2) { grid-column: 1 / -1; }
  .ed-answergrid { grid-template-columns: 1fr; gap: 18px; }
  .ed-sidefact { font-size: 14px; }
  .ed-footer { display: block; }
  .ed-footer p + p { margin-top: 5px; }
}
@media (prefers-reduced-motion: no-preference) {
  .ed-page a { transition: color .15s ease, border-color .15s ease, background-color .15s ease; }
}
`;

function header(url) {
  return `<header class="ed-mast"><div class="ed-topline"><span>Research notes · Shelter and temporary housing</span></div><div class="ed-brandrow"><a class="ed-brand" href="${url('home')}">HHP-Lab</a><div class="ed-mark">Research journal</div></div><nav class="ed-nav" aria-label="Primary"><a href="${url('home')}">Journal</a><a href="${url('topic')}">Topics</a></nav></header>`;
}

function streetscape() {
  return `<svg class="ed-heroart" viewBox="0 0 800 500" role="img" aria-labelledby="streetscape-title streetscape-desc" xmlns="http://www.w3.org/2000/svg">
    <title id="streetscape-title">Engraved view down a neighborhood street</title>
    <desc id="streetscape-desc">A detailed row of brick and stone buildings frames a tree-lined street. Roofs, windows, masonry and clouds are drawn in fine etched lines beneath a low copper sun.</desc>
    <defs>
      <pattern id="ed-brick" width="34" height="18" patternUnits="userSpaceOnUse"><path d="M0 1h34M0 10h17m17 0h17M8 1v9m17 0v8" fill="none" stroke="#704b3b" stroke-width=".65" opacity=".62"/></pattern>
      <pattern id="ed-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0v8" stroke="#526153" stroke-width=".65" opacity=".38"/></pattern>
      <pattern id="ed-roof" width="12" height="8" patternUnits="userSpaceOnUse"><path d="M0 7 6 1l6 6" fill="none" stroke="#f1d5b9" stroke-width=".7" opacity=".65"/></pattern>
      <clipPath id="ed-scene"><rect width="800" height="500"/></clipPath>
    </defs>
    <g clip-path="url(#ed-scene)">
      <rect width="800" height="500" fill="#e9dfca"/>
      <circle cx="603" cy="104" r="39" fill="#c77a50" opacity=".9"/>
      <circle cx="603" cy="104" r="49" fill="none" stroke="#a85e3a" stroke-width="1"/>
      <path d="M0 100q48-31 92 0 37-27 73 2 45-38 88-2 42-22 75 3 42-31 82-2 42-16 76 8 49-31 93 2 49-38 98 0 54-28 123 11" fill="none" stroke="#718071" stroke-width="1.4" opacity=".75"/>
      <path d="M0 114q40-22 74 0 47-25 85 5 42-24 75 1 51-24 89 2 45-19 80 6 44-20 80 3 43-25 90 2 41-17 83 3 62-25 144 10" fill="none" stroke="#718071" stroke-width=".8" opacity=".65"/>
      <path d="M0 342 800 274v226H0Z" fill="#b8ad96"/>
      <path d="M0 342 800 274v226H0Z" fill="url(#ed-hatch)"/>
      <!-- Left row: tall gabled brick houses with distinct roof profiles -->
      <path d="M0 330V175l79-34 83 27v150Z" fill="#c7a98c" stroke="#183a30" stroke-width="2.5"/>
      <path d="m-10 177 88-57 96 46-11 17-79-34-82 43Z" fill="#984a30" stroke="#183a30" stroke-width="2.5"/>
      <path d="m-4 176 82-50 87 43" fill="none" stroke="url(#ed-roof)" stroke-width="17"/>
      <path d="M0 175l79-34 83 27v177H0Z" fill="url(#ed-brick)" opacity=".72"/>
      <path d="M39 190h35v60H39zm76-5h38v54h-38zM21 272h37v47H21zm73-2h42v53H94z" fill="#e5d5b8" stroke="#183a30" stroke-width="2"/>
      <path d="M48 201h17v37H48zm79 4h18v29h-18zM30 282h18v27H30zm76-1h20v36h-20z" fill="#536457" stroke="#183a30" stroke-width="1.5"/>
      <path d="M34 187h46m29-7h48M15 265h49m25-4h52M0 330l162-12" stroke="#f0dfc6" stroke-width="1.2" opacity=".8"/>
      <!-- Mid-left corner block -->
      <path d="M152 321V159l82-42 91 36v151Z" fill="#d1b89b" stroke="#183a30" stroke-width="2.5"/>
      <path d="m143 160 91-61 101 46-10 20-91-38-79 48Z" fill="#b7633c" stroke="#183a30" stroke-width="2.5"/>
      <path d="M155 160 234 121l87 32v153H155Z" fill="url(#ed-brick)" opacity=".66"/>
      <path d="M178 177h34v48h-34zm61-29h36v53h-36zm46 81h35v48h-35zm-103 1h34v51h-34z" fill="#eadcc2" stroke="#183a30" stroke-width="1.8"/>
      <path d="M187 186h16v31h-16zm71-26h17v37h-17zm-67 78h16v34h-16zm80 0h16v31h-16z" fill="#536457"/>
      <!-- Right row, set back slightly and lit along the roof edges -->
      <path d="M498 309V147l91-37 82 40v145Z" fill="#c9b69a" stroke="#183a30" stroke-width="2.5"/>
      <path d="m486 151 102-65 98 48-9 20-97-39-85 54Z" fill="#a95635" stroke="#183a30" stroke-width="2.5"/>
      <path d="m496 149 92-54 85 41" fill="none" stroke="url(#ed-roof)" stroke-width="17"/>
      <path d="M501 147 589 110l82 40v147H501Z" fill="url(#ed-brick)" opacity=".67"/>
      <path d="M520 168h34v50h-34zm57-31h37v55h-37zm55 76h36v50h-36zm-91 16h31v51h-31z" fill="#e8d9be" stroke="#183a30" stroke-width="1.8"/>
      <path d="M529 177h16v32h-16zm67-31h18v39h-18zm46 76h17v34h-17zm-82 15h15v35h-15z" fill="#526355"/>
      <path d="M587 110v184m82-144v147" stroke="#f2dfc4" stroke-width="1.2" opacity=".8"/>
      <!-- Far-right corner building, with a mansard roof and cornice -->
      <path d="M650 300V174l70-41 80 31v123Z" fill="#d4bea0" stroke="#183a30" stroke-width="2.5"/>
      <path d="m637 173 83-61 92 40-9 20-83-35-71 52Z" fill="#93482f" stroke="#183a30" stroke-width="2.5"/>
      <path d="M652 174 720 136l72 29v137H652Z" fill="url(#ed-brick)" opacity=".64"/>
      <path d="M666 191h29v44h-29zm49-31h31v49h-31zm37 79h34v43h-34z" fill="#ecdec5" stroke="#183a30" stroke-width="1.7"/>
      <path d="M674 199h13v28h-13zm57-30h15v35h-15zm32 78h17v28h-17z" fill="#536457"/>
      <!-- Street perspective, curb, paving and tramless quiet avenue -->
      <path d="M0 354 800 286M0 369 800 301" fill="none" stroke="#183a30" stroke-width="1.4" opacity=".72"/>
      <path d="M0 389 800 322M0 424 800 358M0 462 800 398" fill="none" stroke="#806e57" stroke-width="1" opacity=".52"/>
      <path d="M138 500 362 300h70L624 500Z" fill="#ded3bc" stroke="#183a30" stroke-width="1.8"/>
      <path d="m178 500 205-199m27 0 170 199M247 500l162-199m28 0 131 199" stroke="#a49780" stroke-width=".8" opacity=".7"/>
      <!-- Plane trees and iron lamps -->
      <g stroke="#30483b" stroke-width="2" fill="none"><path d="M104 352v-81m-10 81h23m-17-47-21-31m21 22 24-35m-100 95v-63m-7 63h17m-13-35-17-21m17 13 17-25"/><path d="M684 328v-76m-9 76h20m-15-43-18-25m18 18 22-31m44 74v-58m-8 58h17m-13-32-13-18m13 12 15-22"/></g>
      <g fill="#6e8165" stroke="#30483b" stroke-width="1.2">
        <circle cx="102" cy="258" r="28"/><circle cx="77" cy="270" r="20"/><circle cx="126" cy="271" r="22"/><circle cx="71" cy="291" r="16"/>
        <circle cx="684" cy="241" r="27"/><circle cx="660" cy="253" r="18"/><circle cx="706" cy="257" r="20"/>
        <circle cx="744" cy="241" r="22"/><circle cx="727" cy="253" r="18"/><circle cx="761" cy="256" r="15"/>
      </g>
      <g fill="none" stroke="#d7d6b9" stroke-width=".8" opacity=".8"><path d="M81 250q20-16 38 2m-55 12q15-12 27-2m-13 20q13-9 26 1m584-42q17-13 34 2m-22 20q12-11 24 0m32-11q12-9 21 1"/></g>
      <g stroke="#183a30" stroke-width="2" fill="none"><path d="M453 313v-80m-11 9h23l-3 22h-17z"/><path d="M435 232h35"/><path d="M376 317v-50m-8 7h16l-2 16h-12z"/></g>
      <path d="M0 0h800v19H0z" fill="#183a30"/>
      <text x="22" y="14" fill="#f4f0e5" font-family="system-ui,sans-serif" font-size="9" font-weight="600" letter-spacing="2">SHELTER &amp; THE CITY · AN EDITORIAL STUDY</text>
      <text x="778" y="484" text-anchor="end" fill="#183a30" font-family="system-ui,sans-serif" font-size="11" font-weight="600" letter-spacing="1">HHP-Lab</text>
    </g>
  </svg>`;
}

function cards(stories, url, compact = false) {
  return stories.map(s => `<article class="ed-card"><div class="ed-cardmeta">${s.label}</div><h3><a class="ed-cardheadline" href="${url('finding', s.id)}">${s.title}</a></h3><p>${compact ? s.scope : s.answer}</p><a class="ed-link" href="${url('finding', s.id)}">Read the finding <span aria-hidden="true">↗</span></a></article>`).join('');
}

function home({stories, story, url}) {
  const s = story || stories[0];
  return `${header(url)}<main id="main" class="ed-main">
    <section class="ed-homelead" aria-labelledby="ed-lead-title">
      <div class="ed-leadcopy">
        <p class="ed-kicker">Featured finding · ${s.label}</p>
        <h1 id="ed-lead-title">${s.title}</h1>
        <p class="ed-deck">${s.answer}</p>
        <div class="ed-byline">${s.scope} · ${s.date}</div>
        <p class="ed-takeaway"><strong>Key qualification</strong><br>${s.caveat}</p>
        <div class="ed-homeaction">
          <a class="ed-action" href="${url('finding', s.id)}">Read the finding</a>
          <a class="ed-link" href="${url('topic')}">Compare all three studies</a>
        </div>
      </div>
      <figure class="ed-herofigure">${streetscape()}
        <figcaption class="ed-artnote">Illustration · The studies compare areas over time. They do not track individual residents.</figcaption>
      </figure>
    </section>
    <section aria-labelledby="ed-related-title">
      <div class="ed-sectionhead"><h2 id="ed-related-title">Three windows on shelter</h2><span>One question · Different timing</span></div>
      <div class="ed-related">${cards(stories, url)}</div>
    </section>
  </main>${footer()}`;
}

function topic({stories, url}) {
  return `${header(url)}<main id="main" class="ed-main"><div class="ed-issue"><span>Topic dossier</span><span>Three studies · Read by time window</span></div><section class="ed-topicintro"><p class="ed-kicker">Shelter and temporary housing</p><h1 class="ed-title">When communities add shelter beds, do fewer people sleep outside?</h1><p>Three studies approach this public question through different time windows and comparisons. Read each estimate in its own scope. The first pair may share data and their samples can overlap, so they are not independent replications.</p></section><div class="ed-topic-grid">${stories.map(s => `<article class="ed-topic-card"><div class="ed-window">${s.label}</div><div><h2><a class="ed-topicheading" href="${url('finding', s.id)}">${s.title}</a></h2><p>${s.answer}</p><p class="ed-qualification"><strong>Key qualification:</strong> ${s.caveat}</p></div><div class="ed-scope">${s.scope}<br>${s.date}</div></article>`).join('')}</div><section class="ed-sectionhead"><h2>How to read these together</h2><span>Comparison note</span></section><p class="ed-comparison">The same-year and following-year studies examine within-area changes on matching units and may use overlapping samples. The study after a prior rise compares groups under different eligibility rules and belongs on a separate scale. Each finding page carries its own scope, caveat and evidence record.</p></main>${footer()}`;
}

function finding({story, stories, url, chart, evidence}) {
  const s = story;
  const replay = String(s.reproducibility || 'not recorded').replaceAll('_', ' ').replace(/\b\w/g, character => character.toUpperCase());
  return `${header(url)}<main id="main" class="ed-main"><div class="ed-issue"><span><a class="ed-link" href="${url('topic')}">Shelter and temporary housing</a>　/　Finding</span><span>${s.date}</span></div><header class="ed-findhead"><p class="ed-kicker">${s.label} · Research finding</p><h1 class="ed-title">${s.title}</h1><div class="ed-findmeta"><span>${s.scope}</span><span>Published ${s.date}</span></div><div class="ed-statusbar" aria-label="Finding status"><span class="ed-status ed-status--verdict">Inconclusive</span><span class="ed-status ed-status--replay">Publisher replay · ${replay}</span></div></header><section class="ed-answergrid" aria-label="Finding summary"><div><h2>Short answer</h2><p class="ed-answer">${s.answer}</p></div><div class="ed-sidefact"><h2>What to keep in view</h2><p><strong>Scope</strong><br>${s.scope}</p><p><strong>Key caveat</strong><br>${s.caveat}</p></div></section><section class="ed-chart" aria-labelledby="ed-chart-title"><h2 id="ed-chart-title">The estimate, with uncertainty</h2><p class="ed-chartnote">Read the point estimate alongside its 95% interval. The plotted scale, units and caption are provided with the figure.</p>${chart(s)}</section><section class="ed-evidence" aria-labelledby="ed-evidence-title"><p class="ed-kicker">Evidence record</p><h2 id="ed-evidence-title">Evidence &amp; verification</h2>${evidence(s)}</section><section class="ed-sectionhead"><h2>Related studies</h2><span>Keep the timing distinct</span></section><div class="ed-related">${cards(stories.filter(x => x.id !== s.id), url, true)}</div></main>${footer()}`;
}

function footer() {
  return `<footer class="ed-footer"><p>HHP-Lab</p><p>Editorial research · Shelter and temporary housing</p></footer>`;
}

export function render({page, stories, story, url, chart, evidence}) {
  const content = page === 'home' ? home({stories, story: story || stories[0], url}) : page === 'topic' ? topic({stories, url}) : finding({story: story || stories[0], stories, url, chart, evidence});
  return {css, html: `<div class="ed-page">${content}</div>`};
}
