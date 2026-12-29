# From public questions to shelter findings

## Mapping contract and ownership

HF-Publish review is tracked in `hfpub-v30`. The preview also pairs
`sheltered-count-same-year` and `sheltered-count-one-year-lag` under Shelter
and temporary housing. These studies count people in shelter. Their links
stay separate from the three outdoor-count studies below. Review the topic
introduction, ordering and sample-overlap caveat against the complete
preview before release.

HF-Publish owns each question, answer, material qualification, permanent
finding slug and URL, publisher tag, and lifecycle record. HF-Site owns the
small editorial mapping in `src/lib/topic-map.ts`: one primary topic, zero
or more additional topics, and an ordered list of related finding slugs.
The mapping never rewrites publisher tags or publication records. A rendered
related question takes its question and approved short answer from the
selected HF-Publish inventory and carries that record's limitations as
qualifications. The default map omits absent slugs. Publication dates and
sequence numbers have no effect on membership or related order.

The synthetic fixture `tests/fixtures/topic-map.synthetic.json` demonstrates
outdoor counts, total counts, causation and prior living arrangements. In its
worked mapping, `beds-outdoors` has the primary topic Shelter and temporary
housing, the secondary topic Understanding the numbers, and links in this
editorial order to `beds-total`, `prior-living` and `shelter-capacity`. Its answer says the
outdoor estimate moves down with substantial uncertainty, while its
qualification says the observational comparison does not establish
causation. The total-count item separately qualifies that one-night counts
are not annual prevalence. Each item retains its own question and answer;
the mapping does not merge claims.

The resolver checks the complete selected inventory before returning mapped
records. Topic slugs must be in the charter. Explicit mappings reject
duplicate topics, duplicate targets and self-links. Related links must point to present, active,
non-private records. Reciprocal links are explicit and independently ordered.
Superseded records retain their permanent pages and publisher lifecycle link
to the replacement, but cannot appear as a current topic or related target.
Retracted records retain their permanent lifecycle notice and are never
resurfaced as evidence or related questions. Their replacement, if any, is
mapped by its own slug. Private previews are not linkable. Older records can
remain in the inventory without an editorial mapping and keep their existing
URL, tags and lifecycle presentation.

The topics module is site-owned presentation metadata. Approved question,
answer and qualifications remain HF-Publish content. If they are missing from the
selected inventory, this resolver produces no substitute copy.

Use the [charter](site-direction.md) for the topic list and editorial
tests. This map is a local design trial. It does not reclassify the publisher's
tags or indicate that anything has been released.

| Primary topic | Entry point in the trial | Related path |
| --- | --- | --- |
| Shelter and temporary housing | All three studies below | How counts work, geographic boundaries and timing |
| Understanding the numbers | Explain one-night counts on the study page | Link back to the relevant estimates |
| Geography and migration | Explain the geographic units on the study page | Explain why areas differ across studies |
| Housing affordability | Await a study | Do not infer rent effects from bed capacity |
| Public spending and effectiveness | Await a study | Bed counts do not measure costs |
| Mental health and substance use | Await a study | No inference about individual circumstances |
| Policy and interventions | Await a policy evaluation | Association alone cannot establish program impact |
| Research reviews and audits | Await a published review | Cross-link the original publication and the substantive topic |

Only the first row has primary studies here. Expose the two explanations in
context. Avoid empty navigation entries. As coverage grows, show additional
populated topics, with secondary links to one canonical record per slug.

A review could ask whether a report’s headline about fewer people sleeping
outside follows from its count data. Follow the [review criteria](site-direction.md#research-reviews-and-audits).
Do not label the three existing shelter studies as audits. Readers can
suggest published claims through the research question request process.

| Reader's question | Finding slug | Comparison to keep visible |
| --- | --- | --- |
| Did counts change in the same year? | `shelter-beds-same-year` | Changes within an area, over the same interval as bed changes |
| What about the following year? | `shelter-beds-one-year-lag` | Changes within an area, one interval later |
| What happened after a prior rise? | `shelter-capacity-after-prior-unsheltered-rise` | Expansion versus stable capacity after an increase in unsheltered homelessness |

The first pair can share an axis with matching units. Samples vary and can
overlap. They are not independent replications. Keep the third study on a
separate scale. It compares groups under different eligibility rules.

### Shelter example for editorial review

**December 28 research update.** Keep the five-person wording in concept D
as a record of the design trial only. Do not reuse it as a public takeaway.
It describes the original conventional intervals. The annual study's
preferred intervals extend well beyond five people per 100 beds.

Apply [The bottom line](site-direction.md#the-bottom-line) separately to
each finding. For the annual draft, explain that the opening compares
408 increases (about 13 fewer to 14 more people counted outside per 100
additional beds). The graph covers 902 changes, including losses and ties
(about 13 fewer to 4 more). Leaving out the five largest changes shifts
the estimate from an increase to a decrease. All three ranges include zero.
See HF-Analysis `studies/shelter-beds-same-year.md` for the draft and
`studies/intervals/README.md` for the methods.

Keep the decision question visible. Can a city count on a lower one-night
count if it funds additional beds? The proposed interpretation is that
this evidence alone gives too little assurance to count on a decline,
although a decline is plausible. The study measured bed inventory and
counts. It cannot estimate the return on spending. Await reviewed copy
for each timing. The after-rise study uses a different denominator.

## Reviewing the short answer

Home, topic and finding pages use the selected package’s authored
`headline_text` verbatim. Keep that field in the publication record even
when editorial review withholds the standalone panel. Record the source,
slug, publication timestamp and reason in `src/lib/bottom-line.ts` so that
a different release gets its own review. Never infer a takeaway from a
verdict. Cards can expand a publisher’s **Our interpretation** section
when it consists entirely of plain paragraphs. Keep more complex material
on the finding page to preserve its formatting, links and context.

The synthetic review of 29 December 2026 pairs two inconclusive findings.
`fixture-inconclusive` reports its model table’s interval in synthetic
units. For `fixture-inconclusive-no-refs` the headline only restates the
uncertainty and supplies no standalone explanation of the comparison.
Omit the panel for that fixture version. Keep the original headline,
verdict, limitations and evidence on the finding page.

## When the catalog changes

- **Empty** — give the mission and a route to suggest a question. Never
  silently substitute trial content on a production page.
- **Sparse** — lead with one relevant question and link the other time
  windows. Preserve the full latest-first index and advanced filters.
- **Growing** — check source eligibility and lifecycle before featuring a
  story. Expose date, caveats and limitations next to the answer and chart.
  Preserve secondary topic links without duplicating results.
- **Corrected or superseded** — show status, revision date and successor
  before the old conclusion. Preserve the old URL in search and history.
- **Retracted** — remove the result from feature slots and summaries. Link
  to its dated notice from history without exposing withdrawn evidence.

For comparisons, use the same three local studies in every concept, with
the same-year question as the entry point. The distinction between the two
time windows must be visible before clicking. Include marked illustrative
copy, a data equivalent for each graph and an explicit verification limit.

## Review the prototypes

Use the three-study shelter handoff from 12 December 2026. Each concept
uses the same verified package bytes. The draft questions and summaries
are for evaluating layout and comprehension. They have no publication
authority. The prototype checks the Markdown digests so later findings
cannot silently inherit earlier interpretations.

From the repo root, use the Node and pnpm versions in the README. Set
`FINDINGS_DIR` to the absolute path of the trial findings directory with
`findings-index.json`, or use an existing private copy in the ignored
`.astro/design-input/` directory. The repository omits these inputs.

To include the fourth card, set `SHELTERED_FINDINGS_DIR` to the absolute
path of the December 13 `final-findings/` handoff identified in HF-Analysis
under `studies/sheltered/REVIEW.md`, or use a private copy at
`.astro/sheltered-input/`. Only the verified same-year sheltered count
appears on the selected design. The original comparison retains its three
unsheltered studies. Counts in shelter and counts outside measure different
populations. The difference between the estimates cannot tell us how many
people moved from one to the other.

```sh
pnpm concepts
# In another terminal with the same input
pnpm test:concepts
```

The server listens on loopback on port 4360 by default. Forward that port
over SSH or run `CONCEPT_HOST="$(tailscale ip -4)" pnpm concepts` to share
the rendered pages with permitted Tailnet peers. Set `CONCEPT_PORT` to
change ports. Keep this review on a trusted network. Stop it with Ctrl+C.
The server exposes only the review pages. No Worker deploy is involved.

| Route | What to compare |
| --- | --- |
| `/compare/` | Four homepages, with links to topic and study comparisons |
| `/a/` | Editorial Research, an illustrated lead and article hierarchy |
| `/b/` | Data Journalism, a prominent interval chart and time windows |
| `/c/` | Public Policy Review, a question brief, caveat and study list |
| `/d/` | Illustrated front page with updates, plus a timeline on topic and finding pages |
| `/d/cards/` | Selected homepage draft, also reached from the design server root |
| `/d/glossary/` | Reader definitions shared with the Astro glossary at `/glossary/` |

The top bar keeps the current page when switching designs. The comparison
panes scroll independently. Use the links above the panes to examine a
full-width design. Findings open a disclosure with the original question,
numerical summary, run identifier and evidence limitations.

### Homepage decision · 15 December 2026

The owner selected **Study cards** for the first public draft. Readers can
compare answers before clicking. The extra text means fewer questions fit
on a screen, so keep the summary short. Give the two study columns more
width than **What’s new**. Use the same ordering on phones, with the
updates after the studies. Keep the earlier designs available for review.

Astro uses active publication records and their authored headlines. The
illustrations are shared with the design preview. The illustrative copy,
unreleased studies and sample email control stay in the preview. Until an
active finding is available, use two reader guides with explicit labels.
The selection approves the layout only. Publication still requires review
of the actual text and release snapshot.

In the **Study cards** trial, each card presents the question,
illustration and the same bottom line as the full finding. On smaller
screens updates follow the studies. On phones the cards stack.

D uses three illustrated questions and a **What’s new** column. The grid
becomes two columns on tablets and one on phones. The illustrations show
the subject of each question without suggesting a result. The three
December studies share a single dated update. The email disclosure is
a sample only. The trial collects no addresses and sends no messages.

For a low-maintenance launch, consider a hosted signup page and one short
announcement per release, with a question, qualified answer and link.
The production Atom feed at `/feed.xml` includes every publication event.
Before automating email, distinguish new releases from routine edits,
group related findings and test how corrections and withdrawals reach
readers. Keep previews and fixtures out of any mailing workflow.

The [reader exercise](#reader-exercise) preserves the optional comparison
protocol and answer key.

## First design review · 13 December 2026

**Observed in Chromium.** Each treatment has a home page, a shelter topic
and three findings. At 360 px, A places its illustration below the opening
answer, B puts the study link before its chart and C puts the short answer
before its chart. The same study can be followed across all three layouts.
The evidence disclosure contains the original numerical paragraph and the
replay limit. No external download or press feature is simulated.

**Editorial assessment.** C is the strongest starting point for the
finding page because the question, answer, scope and uncertainty stay
together. B makes the differences between time windows easier to scan on
desktop. A brings warmth to a topic introduction, though the illustration
occupies space that could show evidence. Test whether readers can explain
the interval before giving the chart more prominence.

**Reader observations.** No reader sessions were recorded for this review.

## Owner review and revision D · 13 December 2026

The owner chose C’s structure and B’s timeline. C’s institutional voice
made the site feel like a think tank. D opens with a question about the
reader’s town, explains the limits of a local prediction and suggests a
follow-up question for a community meeting. A cool off-white background
replaces the warm paper tone. The original designs remain available.

The owner requested more color and a quieter place for specialist links.
Below the timeline, three boxes open resources for the current finding
or all three studies on the home and topic pages. They stack on phones.

- **For the press** keeps the qualification and dated source with each
  quote. Select and copy the text directly. These drafts have no public
  citation URL. Check version and correction status before publication.
- **For agents** provides a review prompt with the original numbers and
  interpretation. It does not grant an assistant access to private data.
- **For researchers** opens the original comparisons, estimates and
  reproduction details. The public archive remains pending.

## Reader exercise

**Prior evidence and decisions.** The [13 December walkthrough](#first-design-review--13-december-2026)
is prototype inspection only; readers were not observed. On 13 December the
owner chose C’s finding structure with B’s timeline, revised as D. On 15
December the owner selected the two-column study cards and narrow updates
column, independently of reader exercises.

**Decision · 29 December 2026.** The owner confirmed revision D and Study
cards for implementation, closing `q6l.5` on the design decision and
technical review. The tradeoff is denser cards and longer finding pages
in exchange for seeing the main result before opening a study and keeping
its qualifications close to the evidence. Human comprehension remains
untested. Handle [feedback after launch](site-direction.md#reader-feedback-after-launch--29-december-2026)
as it arrives. The exercises below are optional.

### Browser observations · 28 December 2026

In Chromium with JavaScript disabled, open each finding directly with the
comparison toolbar visible. The table gives the top of the chart and the
evidence control in CSS pixels from the initial viewport top, rounded across
the three studies. Tab counts start from a fresh page without using Skip.

| Design | 360×850 chart | 360×850 evidence | 1366×850 chart | 1366×850 evidence | Tabs at either size |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 983–1095 | 1458–1612 | 858–948 | 1293–1383 | 11 |
| B | 673–790 | 1176–1335 | 655–739 | 1006–1090 | 11 |
| C | 516–602 | 1511–1639 | 228 | 845–867 | 10 |

All 18 cases displayed the qualification and a caption mentioning zero.
Enter revealed the original question, estimate summary, date, run ID and
manifest digest. C placed charts highest. On phones B placed the evidence
control highest, still below the first screen. Test a link to evidence near
the chart in D. These checks cannot establish comprehension or reader speed.

### Optional moderator guide

Run `pnpm concepts --matched` with the local design inputs. Open the assigned
route directly on `http://127.0.0.1:4360` because the root opens study cards.
Compare A, B and C on the same three original unsheltered studies, question,
qualification, caption, scope and citation. Exclude D and the fourth
sheltered-count study. Use direct `/a/`, `/b/`, `/c/` routes at 360×850 and
1366×850, with the same browser, zoom, input and starting page. Rotate design
order A-B-C, B-C-A, C-A-B; rotate the three task orders independently. Do
not impose a minimum respondent count.

Start timing when the task is read; stop when the answer is given or the
participant says they cannot complete it. Give no hints during the timed
attempt. Record any hint, failure, wrong turn, first action and route.
Repeat equally in every design and viewport:

1. Find the following-year result: what range remains possible, and does it
   show beds caused a change?
2. Find the after-rise study: how do its groups and unit differ from the
   first two?
3. For the following-year finding, locate the evidence, then give the original
   question, citation, replay status and qualified result. Record elapsed time
   when evidence opens as well as when the task ends. Ask policy readers
   whether the result justifies a particular action in their community.

**Answer key.** Following-year: estimate −0.45, 95% interval −4.75 to +3.85
people counted outside per 100 added year-round beds. Zero is included, so a
small decrease or increase fits; causation is not established. Same-year is
+1.53, interval −1.01 to +4.07, also spanning zero. These are area-level
count changes, not tracked people or a local prediction. After-rise compares
areas with bed growth above 5% against areas within ±5%, after a prior rise;
its outcome is later change per 100 initially unsheltered people, evaluated
at the median starting rate, not beds per 100. Find the trial’s internal
citation (question, date, run and manifest), retain its snapshot/observational
qualification, and report publisher replay status (`partial` for the
following-year result). No independent verification or public archive is
provided here. See the [replay review](shelter-replay-review.md).

**Session sheet.** Use an anonymous code and broad audience (general,
press or policy). Record date, order, browser and input once per session.
Keep names and identifiable quotations out of Git. Summarize times, errors
and counts by condition in the relevant feedback bead, separating assisted attempts.

| Design / viewport / task | First action and route | Seconds to evidence / finish or failure | Hints and wrong turns | Interpretation, citation and caveats missed | Focus or layout obstacles |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

**Optional homepage comparison.** Compare `/d/` with `/d/cards/` independently
of A/B/C. Ask what each study says and what remains uncertain before opening a
finding; record time, errors and answer/qualification accuracy. Cards expose
summaries before click; original D foregrounds one question. Do not pool
these results with A/B/C.

Use the [shelter example](#shelter-example-for-editorial-review) for the
limits of the trial wording.
