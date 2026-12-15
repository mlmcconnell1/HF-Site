// Design trial only. Bind illustrative copy to the exact reviewed study texts.
// This module is deliberately outside src/ and the publication pipeline.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { runVerification } from '../scripts/lib/package-assets.mjs';

const drafts = [
  {
    id: 'shelter-beds-same-year',
    hash: '3abc9de03d292308a486cba9055cfd74aedac93ee106bbd6eaee004cb3eb516c',
    label: 'Same year',
    title: 'When shelters added beds, did fewer people sleep outside that year?',
    answer: 'The study found no clear direction. For every 100 additional beds, the estimates allow for a small decrease or increase in the number of people counted outside.',
    caveat: 'A one-night count cannot tell us who moved indoors or whether added beds caused a change.',
  },
  {
    id: 'shelter-beds-one-year-lag',
    hash: 'd5c3daff276504d212be8b6b9b7205f7f7ba1c2d81108ebd9c51014d8237ea3f',
    label: 'Following year',
    title: 'Did fewer people sleep outside the year after shelters added beds?',
    answer: 'Looking a year later still leaves room for a small decrease or increase in the count.',
    caveat: 'The study tracked areas, not individuals. Its sample overlaps with the same-year study.',
  },
  {
    id: 'shelter-capacity-after-prior-unsheltered-rise',
    hash: 'b6d8e675e32a8417305c58345efa5576065b315c4228426ba54661a1864f5a44',
    label: 'After a rise',
    title: 'After a rise in unsheltered homelessness, did counts change more where shelters expanded?',
    answer: 'The study could not tell whether the next count rose or fell more in places that expanded shelter than in places with stable capacity.',
    caveat: 'This exploratory comparison was chosen after examining the data. An unusually high count may fall again on its own.',
  },
];

async function shelteredStudy(directory) {
  const records = await runVerification({root:process.cwd(),source:'content',directory});
  const id = 'sheltered-count-same-year';
  const record = records.find(r => r.slug === id);
  const bytes = record?.verifiedFiles.get('index.md');
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== '899dbe25d8f3b38143c21f40fa00557425aefd574176d8c96a4a7b909220e36d') {
    throw new Error('Expected the reviewed December 13 sheltered-count same-year draft');
  }
  const {question,history,reproducibility,published_at} = record.frontmatter;
  const text = bytes.toString();
  const summary = text.match(/^For every hundred more year-round shelter beds,.*$/m)[0];
  const [,lo,hi,groups] = summary.match(/range of ([\d.]+) to ([\d.]+) more .*? across (\d+) metro areas/);
  const mid = Number(text.match(/best estimate was ([\d.]+) more people/)[1]);
  return {
    id, sheltered:true, question, summary, reproducibility, mid, low:Number(lo), high:Number(hi),
    title:'When communities added beds, were more people counted in shelter that year?',
    label:'In shelter · Same year',
    answer:`Yes. For every 100 additional year-round beds, about ${Math.round(mid)} more people were counted in shelter that year, on average. Growing need may also have prompted communities to add beds.`,
    caveat:'A one-night count can’t tell us who moved indoors or whether the extra beds caused the increase.',
    unit:'Change in people counted in shelter per 100 additional year-round beds',
    scope:groups+' metro areas · 2010–2025',
    date:new Date(published_at).toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'}),
    run:history[0].run_id, manifest:history[0].manifest_sha256,
  };
}

export async function studies(directory, shelteredDirectory = process.env.SHELTERED_FINDINGS_DIR ||
  (existsSync('.astro/sheltered-input') ? resolve('.astro/sheltered-input') : null)) {
  const records = await runVerification({ root: process.cwd(), source: 'content', directory });
  const stories = drafts.map(draft => {
    const record = records.find(r => r.slug === draft.id);
    const bytes = record?.verifiedFiles.get('index.md');
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== draft.hash) {
      throw new Error('Design trial requires the reviewed December shelter handoff for ' + draft.id);
    }
    const { question, published_at, history, reproducibility } = record.frontmatter;
    const text = bytes.toString();
    const summary = text.match(/^(Across \d+ study areas,|For a metro with the study’s).*$/m)[0].replaceAll('**', '');
    const groups = text.match(/(?:Across|comparisons across) (\d+) (?:augmented metro )?study areas/)[1];
    const response = draft === drafts[2];
    // Use the publisher's displayed interval, including the third study's
    // median-rate translation rather than the regression coefficient units.
    const [mid, low, high] = [...summary.matchAll(/(\d+(?:\.\d+)?) (more|fewer)/g)]
      .map(([, value, direction]) => (direction === 'more' ? 1 : -1) * Number(value));
    if (!(low < mid && mid < high && low < 0 && high > 0)) throw new Error('Unexpected published interval');
    return {
      ...draft, summary, question, mid, low, high, response, reproducibility,
      scope: groups + ' study areas · ' + (response ? '2013–2020 and 2025 counts' : '2010–2025'),
      date: new Date(published_at).toLocaleDateString('en-US', {dateStyle:'long', timeZone:'UTC'}),
      run: history[0].run_id, manifest: history[0].manifest_sha256,
      unit: response ? 'Difference in later change per 100 people initially counted as unsheltered, at the median starting rate'
        : 'Change in people counted as unsheltered per 100 additional year-round beds',
    };
  });
  if (shelteredDirectory) stories.push(await shelteredStudy(shelteredDirectory));
  return stories;
}

const words = n => Math.abs(n) + (n < 0 ? ' fewer' : ' more');

export function chart(s) {
  const limit = s.sheltered ? 120 : s.response ? 80 : 5;
  const pos = n => s.sheltered ? n / limit * 100 : (n / limit + 1) * 50;
  return `<figure class="interval">
    <div class="interval-label">${s.label} · 95% confidence interval</div>
    <strong>${s.unit}</strong>
    <div class="interval-axis${s.sheltered?' from-zero':''}" aria-hidden="true">
      <div class="interval-range" style="left:${pos(s.low)}%;right:${100-pos(s.high)}%"></div>
      <span style="left:${pos(s.mid)}%">${words(s.mid)}</span>
      <div class="interval-scale"><b>${s.sheltered?'0':'−'+limit}</b><b>${s.sheltered?'+60':'0'}</b><b>+${limit}</b></div>
    </div>
    <figcaption>Estimate · ${words(s.mid)}<br>Range · <b>${words(s.low)} to ${words(s.high)}</b>.
      ${s.low > 0 ? 'The entire interval is above zero.' : 'The interval includes zero.'}${s.response ? ' Bed growth above 5% compared with changes within ±5%.' : ''}
      <small>HHP-Lab · ${s.scope}</small>
    </figcaption>
  </figure>`;
}

export function evidence(s, id = 'evidence') {
  return `<details id="${id}" class="record"><summary>Check the evidence and citation</summary>
    <p><b>Original question</b><br>${s.question}</p>
    <p>${s.summary}</p>
    <p>${s.response ? 'Outcome years exclude 2021–2024. The groups differed in bed growth after an initial rise in the count.' :
      'These comparisons track changes within areas, accounting for population and unemployment. Comparisons involving 2021 were excluded.'}
      The counts are snapshots of one night. Neither a decline nor an increase can be attributed to shelter expansion from this comparison alone.</p>
    <p>${s.sheltered ? 'The estimate accounts for population, unemployment and changes shared across years. Looking only at expansions of up to 1,000 beds gave a smaller estimate that still pointed toward higher sheltered counts. These checks were run separately from the main analysis.' :
    '<b>What would change the conclusion?</b> A narrower range consistently on one side of zero across plausible comparisons would help establish direction. Causation would still require a design that addresses other explanations.'}</p>
    <p><b>Publisher replay status · ${s.reproducibility}</b>. Recipe unlocked.
    This local preview does not provide a public archive or independent verification.</p>
    <p><b>Internal citation</b><br>HHP-Lab. ${s.question} ${s.date}.<br>
    Run <code>${s.run}</code><br>Manifest SHA-256 <code>${s.manifest}</code></p>
  </details>`;
}
