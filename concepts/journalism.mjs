export function render({ page, stories = [], story, url, chart, evidence }) {
  const selected = story || stories[0];
  if (!selected) return { css, html: '<main id="main" class="dj"><p class="dj-empty">No study is available in this preview.</p></main>' };

  const homeHref = url('home');
  const topicHref = url('topic');
  const findingHref = (item) => url('finding', item.id);
  const masthead = `
    <header class="dj-masthead">
      <a class="dj-brand" href="${homeHref}">
        <svg width="27" height="27" aria-hidden="true" viewBox="0 0 27 27"><rect width="27" height="27" fill="#1746e8"/><path fill="#fff" d="M6 5h4v7h7V5h4v17h-4v-7h-7v7H6z"/></svg>
        <span class="dj-brand-name">HHP-Lab</span>
      </a>
      <div class="dj-edition">PUBLIC QUESTIONS <span>/</span> EVIDENCE</div>
      <a class="dj-topic-link" href="${topicHref}">Shelter research <span aria-hidden="true">↗</span></a>
    </header>`;

  const trail = (label) => `<div class="dj-kicker"><a href="${homeHref}">HHP-Lab</a><span aria-hidden="true">/</span><a href="${topicHref}">Shelter &amp; temporary housing</a><span aria-hidden="true">/</span><span>${label}</span></div>`;
  const metadata = (item) => `<div class="dj-meta"><span>${item.scope}</span><span class="dj-meta-dot" aria-hidden="true"></span><time>${item.date}</time></div>`;
  const replayStatus = selected.reproducibility === 'partial'
    ? 'Partial replay'
    : selected.reproducibility === 'pass' ? 'Replay passed' : '';
  const card = (item, index) => `
    <a class="dj-study-card" href="${findingHref(item)}">
      <div class="dj-card-top"><span class="dj-sequence">0${index + 1}</span><span class="dj-window">${item.label}</span><span class="dj-card-arrow" aria-hidden="true">↗</span></div>
      <h3>${item.title}</h3>
      <p class="dj-card-scope">${item.scope}</p>
      <span class="dj-card-read">Read the finding <span aria-hidden="true">→</span></span>
    </a>`;

  let body;
  if (page === 'topic') {
    body = `
      ${trail('Topic')}
      <section class="dj-topic-intro">
        <p class="dj-eyebrow">THE QUESTION, IN THREE WINDOWS</p>
        <h1>Shelter &amp;<br><span>temporary housing</span></h1>
        <p class="dj-deck">When communities add shelter beds, do fewer people sleep outside? The studies below look at different time windows and comparisons. Read each in its own scope.</p>
        <div class="dj-topic-note"><span class="dj-note-symbol" aria-hidden="true">i</span><p>Related estimates can share data, and their samples may overlap. They are not independent replications. The third study uses a separate comparison.</p></div>
      </section>
      <section class="dj-related" aria-labelledby="dj-related-title">
        <div class="dj-section-heading"><div><p class="dj-eyebrow">RELATED FINDINGS</p><h2 id="dj-related-title">Three ways to read the timing</h2></div><span class="dj-count">${String(stories.length).padStart(2, '0')} STUDIES</span></div>
        <div class="dj-study-grid">${stories.map(card).join('')}</div>
      </section>
      <footer class="dj-topic-footer"><span>Start with the interval that matches your question.</span><a href="${findingHref(stories[0] || selected)}">Explore the same-year finding <span aria-hidden="true">→</span></a></footer>`;
  } else if (page === 'finding') {
    body = `
      ${trail('Finding')}
      <article class="dj-finding">
        <header class="dj-finding-head">
          <h1>${selected.title}</h1>
          ${metadata(selected)}
          <div class="dj-finding-status" aria-label="Finding status and replay status">
            <span class="dj-verdict">Inconclusive</span>
            ${replayStatus ? `<span class="dj-replay">${replayStatus}</span>` : ''}
          </div>
        </header>
        <section class="dj-answer" aria-label="Short answer">
          <p>${selected.answer}</p>
          <aside class="dj-caveat"><span class="dj-caveat-label">SCOPE &amp; CAVEAT</span><p>${selected.caveat}</p></aside>
        </section>
        <section class="dj-chart-section" aria-label="Annotated estimate">
          ${chart(selected)}
        </section>
        <section class="dj-evidence-section">
          <div class="dj-evidence-copy"><h2>Evidence &amp; sources</h2><p>Check the original question, reported estimates, citation and verification limits.</p></div>
          ${evidence(selected)}
        </section>
        <nav class="dj-finding-nav" aria-label="Related shelter findings"><a href="${topicHref}">← All shelter findings</a>${stories.filter((item) => item.id !== selected.id).map((item) => `<a href="${findingHref(item)}"><span>${item.label}</span>${item.title} <b aria-hidden="true">→</b></a>`).join('')}</nav>
      </article>`;
  } else {
    body = `
      <section class="dj-home-hero">
        <div class="dj-home-copy">
          <p class="dj-eyebrow"><span class="dj-live-mark" aria-hidden="true"></span> EVIDENCE, IN PUBLIC</p>
          <h1>More shelter beds.<br><em>Fewer people outside?</em></h1>
          <p class="dj-home-deck">A closer look at what three studies say about shelter capacity and unsheltered homelessness—and where the evidence stops.</p>
          <a class="dj-feature-link" href="${findingHref(selected)}"><span>FEATURED FINDING</span><b>${selected.title}</b><span class="dj-feature-arrow" aria-hidden="true">↗</span></a>
          <div class="dj-home-meta">${metadata(selected)}</div>
        </div>
        <div class="dj-home-visual">
          <div class="dj-visual-topline"><span>01 / THE ESTIMATE</span><span>${selected.label}</span></div>
          <div class="dj-home-chart">${chart(selected)}</div>
          <div class="dj-visual-caption"><span class="dj-caption-mark" aria-hidden="true">↳</span><p>${selected.answer}</p></div>
          <div class="dj-home-caveat"><span>READ WITH CARE</span><p>${selected.caveat}</p></div>
        </div>
      </section>
      <section class="dj-home-studies" aria-labelledby="dj-studies-title">
        <div class="dj-section-heading"><div><p class="dj-eyebrow">ONE QUESTION, THREE WINDOWS</p><h2 id="dj-studies-title">Follow the timing</h2></div><a class="dj-all-link" href="${topicHref}">Shelter &amp; temporary housing <span aria-hidden="true">↗</span></a></div>
        <div class="dj-timeline">${stories.map((item, index) => `<a class="dj-timeline-item${item.id === selected.id ? ' is-featured' : ''}" href="${findingHref(item)}"><span class="dj-time-index">0${index + 1}</span><span class="dj-time-copy"><span class="dj-window">${item.label}</span><b>${item.title}</b></span><span class="dj-timeline-arrow" aria-hidden="true">↗</span></a>`).join('')}</div>
        <p class="dj-home-footnote">The first two studies can share an axis, but samples may overlap. The third uses a different comparison. <a href="${topicHref}">See how the studies differ <span aria-hidden="true">→</span></a></p>
      </section>`;
  }

  return { css, html: `<main id="main" class="dj">${masthead}${body}<footer class="dj-footer"><a class="dj-footer-brand" href="${homeHref}">HHP-Lab</a><span>Evidence for public questions</span><a href="${topicHref}">Shelter research <span aria-hidden="true">↗</span></a></footer></main>` };
}

const css = `
.dj{--dj-ink:#101d36;--dj-blue:#1746e8;--dj-cyan:#45d6eb;--dj-paper:#f4f6fa;--dj-muted:#64718a;--dj-line:#d6dce7;--dj-white:#fff;color:var(--dj-ink);background:var(--dj-paper);font-family:inherit;min-height:100vh;padding:0 clamp(18px,5vw,76px) 24px}
.dj *{box-sizing:border-box}
.dj a{color:inherit;text-decoration:none}
.dj-masthead{max-width:1320px;margin:auto;height:76px;display:flex;align-items:center;gap:28px;border-bottom:1px solid var(--dj-line)}
.dj-brand{display:flex;align-items:center;gap:10px;min-width:max-content}
.dj-brand-name,.dj-footer-brand{font-weight:850;font-size:19px;letter-spacing:-.07em}
.dj-edition{font-size:12px;font-weight:800;letter-spacing:.1em;color:#405273}.dj-edition span{color:var(--dj-blue);padding:0 7px}
.dj-topic-link{margin-left:auto;font-size:12px;font-weight:750;letter-spacing:.01em}.dj-topic-link span,.dj-all-link span,.dj-footer a span{color:var(--dj-blue);margin-left:7px}
.dj-kicker{max-width:1320px;margin:0 auto;padding:20px 0 24px;display:flex;align-items:center;gap:9px;color:#53617a;font-size:10px;letter-spacing:.025em}.dj-kicker a:hover,.dj-topic-link:hover,.dj-all-link:hover{color:var(--dj-blue)}
.dj-eyebrow{margin:0;color:var(--dj-blue);font-size:9px;font-weight:850;letter-spacing:.16em;line-height:1.4}.dj-home-hero,.dj-topic-intro,.dj-related,.dj-finding,.dj-home-studies{max-width:1320px;margin:0 auto}
.dj-home-hero{display:grid;grid-template-columns:minmax(340px,.84fr) minmax(0,1.16fr);gap:clamp(30px,6vw,88px);align-items:center;padding:16px 0 68px}
.dj-home-copy{padding:0 0 0 clamp(0px,2.6vw,36px)}.dj-live-mark{display:inline-block;width:7px;height:7px;margin-right:7px;background:#1db98b;vertical-align:1px;border-radius:50%;box-shadow:0 0 0 3px #d9f3e9}
.dj-home-copy h1{max-width:590px;margin:20px 0 18px;font-size:clamp(38px,5.1vw,69px);line-height:.99;letter-spacing:-.065em;font-weight:850}.dj-home-copy h1 em{font-style:normal;color:var(--dj-blue)}
.dj-home-deck{max-width:430px;margin:0;color:#53617a;font-size:15px;line-height:1.65}
.dj-feature-link{position:relative;display:flex;flex-direction:column;gap:8px;max-width:470px;margin:29px 0 16px;padding:17px 46px 17px 18px;background:var(--dj-ink);color:#fff!important;border-left:4px solid var(--dj-cyan)}.dj-feature-link>span:first-child{font-size:8px;letter-spacing:.15em;font-weight:800;color:#83e7f0}.dj-feature-link b{font-size:14px;line-height:1.35;letter-spacing:-.01em}.dj-feature-arrow{position:absolute;right:17px;top:50%;transform:translateY(-50%);font-size:20px;color:var(--dj-cyan)}.dj-feature-link:hover{background:#182d52}
.dj-home-meta .dj-meta{margin-top:0}
.dj-meta{display:flex;align-items:center;gap:9px;color:#53617a;font-size:10px;line-height:1.4;font-weight:650}.dj-meta-dot{width:3px;height:3px;border-radius:50%;background:#a8b1c0}
.dj-home-visual{position:relative;min-width:0;padding:20px 22px 0;background:#fff;border:1px solid #e2e7ef;box-shadow:0 18px 44px rgba(18,37,75,.08)}.dj-visual-topline{display:flex;justify-content:space-between;align-items:center;color:#53617a;font-size:8px;font-weight:850;letter-spacing:.14em}.dj-visual-topline span:last-child{color:var(--dj-blue)}.dj-home-chart{--plot-ink:#101d36;--plot-accent:#1746e8;--plot-bg:#fff;margin:9px -6px 0}.dj-visual-caption{display:flex;gap:12px;padding:13px 0 12px;border-top:1px solid #e7ebf1}.dj-caption-mark{color:var(--dj-blue);font-size:20px;line-height:1}.dj-visual-caption p{margin:0;color:#263550;font-size:12px;line-height:1.5;font-weight:650}.dj-home-caveat{display:grid;grid-template-columns:100px 1fr;gap:12px;margin:0 -22px;padding:12px 22px;background:#eef2f9}.dj-home-caveat span,.dj-caveat-label{font-size:8px;font-weight:850;letter-spacing:.13em;color:#405273}.dj-home-caveat p{margin:0;font-size:10px;line-height:1.5;color:#45536a}
.dj-home-studies{padding:0 0 54px}.dj-section-heading{display:flex;align-items:end;justify-content:space-between;gap:18px;padding-bottom:16px;border-bottom:2px solid var(--dj-ink)}.dj-section-heading h2{margin:5px 0 0;font-size:25px;letter-spacing:-.045em;line-height:1.1}.dj-all-link{font-size:11px;font-weight:750}.dj-timeline{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.dj-timeline-item{min-height:97px;display:grid;grid-template-columns:28px 1fr 18px;gap:12px;align-items:start;padding:17px 16px 13px 0;border-bottom:1px solid var(--dj-line)}.dj-timeline-item+.dj-timeline-item{padding-left:17px;border-left:1px solid var(--dj-line)}.dj-timeline-item:hover .dj-time-copy b{color:var(--dj-blue)}.dj-time-index{font-size:9px;font-weight:850;color:#9aa4b5}.dj-time-copy{display:flex;flex-direction:column;gap:7px}.dj-window{font-size:8px;font-weight:850;letter-spacing:.13em;text-transform:uppercase;color:var(--dj-blue)}.dj-time-copy b{font-size:12px;line-height:1.38;letter-spacing:-.015em}.dj-timeline-arrow{font-size:14px;color:#9ba6b8}.dj-timeline-item.is-featured .dj-time-index{color:var(--dj-blue)}.dj-home-footnote{max-width:760px;margin:14px 0 0;color:#64718a;font-size:10px;line-height:1.6}.dj-home-footnote a{color:var(--dj-blue);font-weight:750;margin-left:5px}
.dj-footer{max-width:1320px;min-height:55px;margin:auto;border-top:1px solid var(--dj-line);display:flex;align-items:center;gap:18px;color:#53617a;font-size:9px}.dj-footer-brand{color:var(--dj-ink);font-size:14px}.dj-footer>a:last-child{margin-left:auto;color:var(--dj-ink);font-weight:700}
.dj-topic-intro{padding:10px clamp(0px,2.6vw,36px) 36px}.dj-topic-intro h1{margin:16px 0 14px;font-size:clamp(43px,6vw,75px);line-height:.92;letter-spacing:-.068em}.dj-topic-intro h1 span{color:var(--dj-blue)}.dj-deck{max-width:690px;margin:0;color:#53617a;font-size:16px;line-height:1.65}.dj-topic-note{display:flex;gap:12px;align-items:flex-start;max-width:690px;margin-top:22px;padding:13px 16px;background:#e8edf7;border-left:3px solid var(--dj-blue)}.dj-note-symbol{display:grid;place-items:center;flex:0 0 18px;height:18px;background:var(--dj-blue);color:#fff;border-radius:50%;font-size:11px;font-weight:850}.dj-topic-note p{margin:0;color:#33435e;font-size:11px;line-height:1.55}.dj-related{padding:5px 0 0}.dj-count{padding-bottom:3px;color:#53617a;font-size:8px;font-weight:850;letter-spacing:.14em}.dj-study-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:18px 0 30px}.dj-study-card{min-height:204px;padding:17px 17px 15px;background:#fff;border:1px solid #dfe5ee;display:flex;flex-direction:column;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease}.dj-study-card:hover{transform:translateY(-3px);border-color:#9aaef2;box-shadow:0 10px 25px rgba(20,53,130,.09)}.dj-card-top{display:flex;align-items:center;gap:10px}.dj-sequence{font-size:9px;color:#64718a;font-weight:850}.dj-card-top .dj-window{font-size:8px}.dj-card-arrow{margin-left:auto;color:var(--dj-blue)}.dj-study-card h3{margin:19px 0 10px;font-size:17px;line-height:1.2;letter-spacing:-.04em}.dj-card-scope{margin:0;color:#53617a;font-size:9px;font-weight:650}.dj-card-read{display:flex;justify-content:space-between;margin-top:auto;padding-top:17px;color:var(--dj-blue);font-size:9px;font-weight:800}.dj-topic-footer{display:flex;justify-content:space-between;gap:16px;padding:14px 0 34px;border-top:1px solid var(--dj-line);font-size:10px;color:#53617a}.dj-topic-footer a{color:var(--dj-blue);font-weight:800}
.dj-finding{padding-bottom:44px}.dj-finding-head{max-width:900px;padding:10px 0 22px}.dj-finding-head h1{max-width:900px;margin:0 0 15px;font-size:clamp(36px,5vw,62px);line-height:1.02;letter-spacing:-.06em}.dj-finding-status{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}.dj-verdict,.dj-replay{display:inline-flex;align-items:center;min-height:24px;padding:4px 9px;font-size:9px;font-weight:800;letter-spacing:.04em}.dj-verdict{background:#fff0d6;color:#603700;border:1px solid #eacb8f}.dj-replay{background:#e7edf9;color:#243d7a;border:1px solid #c9d5ef}.dj-answer{position:relative;max-width:900px;padding:21px 25px 20px;background:var(--dj-ink);color:#fff;border-left:5px solid var(--dj-cyan)}.dj-answer>p{max-width:770px;margin:0 0 16px;font-size:20px;line-height:1.38;letter-spacing:-.025em;font-weight:650}.dj-caveat{display:grid;grid-template-columns:105px 1fr;gap:13px;padding-top:13px;border-top:1px solid #3b4961}.dj-caveat-label{color:#7de2ee;padding-top:2px}.dj-caveat p{margin:0;color:#d1d8e6;font-size:11px;line-height:1.55}.dj-chart-section{--plot-ink:#101d36;--plot-accent:#1746e8;--plot-bg:#fff;margin:32px 0 0;padding:0;background:#fff;border:1px solid #e0e5ee;box-shadow:0 12px 32px rgba(18,37,75,.05)}.dj-evidence-section{display:grid;grid-template-columns:minmax(180px,.62fr) minmax(0,1.38fr);gap:26px;align-items:start;padding:29px 0;border-bottom:1px solid var(--dj-line)}.dj-evidence-copy h2{margin:4px 0 0;font-size:23px;letter-spacing:-.045em}.dj-evidence-copy p:last-child{max-width:280px;margin:10px 0 0;color:#53617a;font-size:11px;line-height:1.55}.dj-evidence-section details{margin:1px 0 0;padding:0 16px;background:#fff;border:1px solid #dfe5ed}.dj-evidence-section summary{padding:14px 0;cursor:pointer;list-style:none;color:var(--dj-ink);font-size:11px;font-weight:800}.dj-evidence-section summary::-webkit-details-marker{display:none}.dj-evidence-section summary:after{content:'+';float:right;color:var(--dj-blue);font-size:17px;line-height:12px}.dj-evidence-section details[open] summary:after{content:'−'}.dj-finding-nav{display:flex;flex-wrap:wrap;align-items:stretch;border-top:1px solid var(--dj-line);border-bottom:1px solid var(--dj-line)}.dj-finding-nav>a{padding:13px 15px 13px 0;font-size:10px;font-weight:750;line-height:1.4}.dj-finding-nav>a+a{padding-left:15px;border-left:1px solid var(--dj-line);max-width:260px}.dj-finding-nav>a span{display:block;margin-bottom:4px;color:var(--dj-blue);font-size:8px;letter-spacing:.1em;text-transform:uppercase}.dj-finding-nav b{color:var(--dj-blue);padding-left:4px}
.dj-empty{max-width:1320px;margin:auto;padding:50px 0;color:#64718a}
.dj a:focus-visible,.dj summary:focus-visible{outline:3px solid #f0a800;outline-offset:3px}
@media(max-width:760px){.dj{padding:0 18px 18px}.dj-masthead{height:62px;gap:14px}.dj-edition{font-size:7px;letter-spacing:.11em}.dj-topic-link{font-size:10px}.dj-kicker{padding:16px 0 20px;font-size:9px}.dj-home-hero{grid-template-columns:1fr;gap:24px;padding:8px 0 45px}.dj-home-copy{padding:0}.dj-home-copy h1{font-size:clamp(39px,10.5vw,59px);margin:15px 0 13px}.dj-home-deck{font-size:13px}.dj-feature-link{margin-top:21px}.dj-home-visual{padding:15px 14px 0}.dj-home-chart{margin:8px -5px 0}.dj-home-caveat{grid-template-columns:85px 1fr;margin:0 -14px;padding:11px 14px}.dj-section-heading h2{font-size:22px}.dj-timeline{grid-template-columns:1fr}.dj-timeline-item{min-height:75px;padding:13px 3px}.dj-timeline-item+.dj-timeline-item{padding-left:3px;border-left:0}.dj-time-copy b{font-size:13px}.dj-home-studies{padding-bottom:35px}.dj-footer{gap:10px;font-size:8px}.dj-footer-brand{font-size:13px}.dj-topic-intro{padding:3px 0 28px}.dj-topic-intro h1{font-size:clamp(43px,12vw,62px)}.dj-deck{font-size:14px}.dj-topic-note{margin-top:17px}.dj-study-grid{grid-template-columns:1fr;gap:8px;padding:13px 0 22px}.dj-study-card{min-height:0;padding:15px}.dj-study-card h3{margin:12px 0 8px;font-size:17px}.dj-card-read{padding-top:13px}.dj-topic-footer{flex-direction:column;gap:7px}.dj-finding-head{padding:2px 0 19px}.dj-finding-head h1{font-size:clamp(35px,9.5vw,52px)}.dj-answer{padding:18px 16px 16px}.dj-answer>p{font-size:18px}.dj-caveat{grid-template-columns:1fr;gap:5px}.dj-chart-section{margin-top:22px}.dj-evidence-section{grid-template-columns:1fr;gap:16px;padding:23px 0}.dj-evidence-copy p:last-child{max-width:100%}.dj-finding-nav{display:grid;grid-template-columns:1fr 1fr}.dj-finding-nav>a{padding:12px 9px 12px 0}.dj-finding-nav>a+a{padding-left:10px}.dj-finding-nav>a:first-child{grid-column:1/-1;border-bottom:1px solid var(--dj-line)}.dj-finding-nav>a:nth-child(3){border-left:1px solid var(--dj-line)}}
@media(max-width:390px){.dj{padding-right:14px;padding-left:14px}.dj-edition{display:none}.dj-topic-link{margin-left:auto}.dj-home-copy h1{font-size:40px}.dj-visual-topline{font-size:7px}.dj-home-caveat{grid-template-columns:1fr;gap:5px}.dj-section-heading{align-items:start}.dj-all-link{max-width:132px;text-align:right;line-height:1.45}.dj-footer>span{max-width:110px}.dj-footer>a:last-child{max-width:115px;text-align:right;line-height:1.4}}
@media(prefers-reduced-motion:reduce){.dj-study-card{transition:none}}
.dj .dj-time-index,.dj .dj-timeline-arrow{color:#405273}
.dj :is(.dj-window,.dj-time-index,.dj-count,.dj-eyebrow,.dj-visual-topline,.dj-caveat-label,.dj-sequence,.dj-card-read,.dj-answer-label,.dj-home-caveat span,.dj-finding-nav>a span,.dj-feature-link>span:first-child){font-size:11px;letter-spacing:.075em}
.dj :is(.dj-meta,.dj-kicker,.dj-home-footnote,.dj-topic-link,.dj-all-link,.dj-card-scope,.dj-home-caveat p,.dj-caveat p,.dj-finding-nav>a,.dj-evidence-copy p:last-child,.dj-footer){font-size:14px;line-height:1.5}
.dj :is(.dj-time-copy b,.dj-evidence-section summary,.dj-visual-caption p,.dj-home-deck){font-size:16px}
.dj .dj-kicker{flex-wrap:wrap}
@media(max-width:600px){.dj .dj-edition{display:none}.dj .dj-home-caveat{grid-template-columns:1fr}}
`;
