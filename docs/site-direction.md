# HHP-Lab editorial and design charter

Agreed direction · 13 December 2026

We help people evaluate claims about homelessness and make informed decisions
about public policy. A reader should be able to explain a finding accurately,
find the evidence behind it and challenge our interpretation.

Use this charter when proposing a topic, writing a finding, designing a page
or reviewing a release. Record a change to these commitments in the same
review as the work it affects. Explain the tradeoff and what evidence led
to the decision. Keep implementation status in Beads.

## Editorial commitments

- Ask questions a member of the public might ask at a community meeting.
  Explain why the answer matters and where the evidence applies.
- Apply the same standards to competing explanations. Give evidence weight
  in proportion to its strength. A well-supported conclusion need not have
  an equally prominent opposing view.
- Give negative, inconvenient and inconclusive results the same opportunity
  for publication and prominence. Select features for public relevance.
  Record the reason for the selection. Keep the complete list chronological.
- State what changed, for whom, where, when and by how much. Give uncertainty
  in familiar units. Distinguish a count on one night from the number of
  people who were homeless at any point during the year. Separate association from causation,
  and uncertainty from evidence of little effect.
- Identify the most important caveat in the opening. Address alternative
  explanations and what evidence would change the conclusion. Keep policy
  implications within the scope of the study and label value judgments.
- Invite criticism and provide a correction route. Date changes, explain
  why conclusions changed and link earlier and replacement records. Preserve
  retraction notices without resurfacing withdrawn evidence.

## Start with the questions

The following are prospective editorial topics. Show a topic in primary
navigation when there is work to read. A research question alone is no
evidence that the lab has answered it.

| Topic | Example reader question |
| --- | --- |
| Housing affordability | When rents rise, what happens to homelessness in the same area? |
| Shelter and temporary housing | When communities add shelter beds, do fewer people sleep outside? |
| Public spending and effectiveness | Which outcomes are measured for the money spent? |
| Mental health and substance use | What can the evidence tell us about the direction of the relationship? |
| Geography and migration | Why do counts differ between communities, and how is movement measured? |
| Policy and interventions | What outcomes have studies of Housing First measured? |
| Understanding the numbers | Who gets counted, and who might be missed? |
| Research reviews and audits | Does a published study support the claim people are making about it? |

Give each finding a primary topic and cross-link relevant questions. Keep
one permanent finding URL. For example, the shelter studies ask about changes
**in the same year**, **in the following year** and **after a prior rise**.
Make those distinctions visible before a reader clicks. Explain shared data
and timing before treating related estimates as independent evidence.

### Research reviews and audits

A finding can examine a previously published claim from HHP-Lab or
another publisher. Link the review to the subject it covers so someone
reading about shelters can find a review of a shelter study. Give the
review its own question, date, evidence and bottom line.

Identify the original publication, version, claim and exact page, table
or figure. Separate what the authors reported from how others described
it. Say which checks were possible. Reviewing the reasoning, reproducing
a calculation and testing alternative assumptions are different tasks.
Show what held up, what differed, whether the difference matters and
what remains unknown. Missing inputs alone do not disprove a claim.
Disclose prior involvement and link corrections or author responses.
Use the same criteria for studies regardless of their conclusions.

### Glossary

Explain unfamiliar language at first use and link to a stable term such
as `/glossary/#coc`. Keep the plain-language definitions and dated source
in `editorial/glossary.json`. Preserve existing term IDs. When a study
uses a different definition, explain the difference on the finding page.

## What readers should see

Lead the homepage with the mission in `editorial/home.json`. Keep the
headline and tagline independent of the current studies. Introduce
specific research questions on their cards.

| Surface | Editorial priority |
| --- | --- |
| Home | Two wide columns of clickable study cards and a narrow **What’s new** column. Lead each card with the question, then an illustration, the bottom line and the scope. Stack cards before updates on phones. Keep reader guides and publication history accessible. |
| Topic | A brief explanation, related findings, differences in scope, unresolved questions and a link to the complete index. |
| Findings index | Show actual research early. Keep search prominent and move specialist controls such as provenance tier and lifecycle status into advanced search. Preserve shareable filters and no-JavaScript browsing. |
| Finding | Put **The bottom line** directly below the question, before the chart. Keep the verdict, key caveat and scope visible alongside it. Follow with an annotated visual, what the evidence shows and cannot show, what could change the conclusion, methods, independent review and history. Keep material warnings visible. |
| Press and policy | Offer a quotable summary with its qualification, policy relevance and limits, a dated citation, credited chart and data downloads where permitted, reuse terms and a contact route. |

The publisher owns questions, headlines, claims, numbers and interpretation.
If the prose needs shortening or a new comparison is needed, request it
upstream. HF-Site renders the approved record. Follow the
[technical specification](findings-site-spec.md) and the
[publication contract](results-publication-spec.md) for exact fields and
lifecycle behavior. Coordinate contract changes before changing page order
or suppressing any required material.

## The bottom line

Make **The bottom line** the default short answer on each finding page.
Give it a subtle background and write one or two sentences a reader could
repeat at a community meeting. A verdict of “inconclusive” can still leave
readers with useful information about the size of a possible association.

- **Direction.** Say which way the result points or whether the evidence
  leaves both directions open.
- **Magnitude.** When supported, give the plausible range in familiar
  units. Name the comparison, denominator and time period. Prefer the
  numbers to judgments like “small” or “large.”
- **Limits.** Keep the most important qualification with the answer.
  Explain what the study cannot establish, including cause and effect
  where relevant.

If the evidence cannot narrow down either direction or size, explain why
when that helps the reader. If no useful summary is defensible, omit the
box and record the reason in editorial review. Keep the question, verdict,
limitations and evidence visible. Never fill the space with a claim of
“no effect” based on uncertainty alone.

Use publisher-approved wording. Check any proposed numerical threshold
against the reported intervals and reasonable alternative analyses before
highlighting it. A confidence interval describes uncertainty under the
study’s assumptions. Its endpoints are not hard limits on what can happen
in a particular community.

### What can a reader count on?

When the evidence bears on a funding or policy decision, put the measured
result first and label the practical judgment **Our interpretation**.
Keep them together when a card, press excerpt or quotation stands on its
own. Explain why someone might reasonably reach a different judgment.
An uncertain direction can still inform planning. For example, a city
may have too little evidence to budget on a decline even when a worthwhile
decline remains plausible.

If the opening, graph and model table answer different questions, name
the comparison at each point. Explain the difference in one ordinary
sentence before sending readers to the technical detail. Show how a
sensitivity check changes the answer and link to the underlying numbers.
Use the reviewed finding's wording for the interpretation. Never generate
a policy conclusion from a verdict or from whether an interval crosses zero.

## Visual direction and decision process

Aim for the information density of a serious editorial publication, with
the clarity of a well-annotated chart. Use Our World in Data for visual
explanation, Pew for restraint, ProPublica for editorial hierarchy and
USAFacts for topic discovery. Keep a distinctive masthead, readable type,
restrained color and enough information on the first screen to reward a
curious visitor. Avoid generic slogans, oversized search panels, decorative
statistics and imagery that exploits people who are homeless.

Pair every chart with units, period, geography, sources, uncertainty where
relevant, an accessible text equivalent and a route to the plotted data.
Use labels and shape alongside color. Test keyboard access, zoom, contrast
and reading order on narrow screens. Core reading and verification must
work without JavaScript.

Use the [selected study cards](topic-map.md#homepage-decision--15-december-2026)
on the homepage. For findings, use C’s question, answer and chart layout with B’s timeline on a cool
off-white background. Lead with a question a voter might ask locally.
Use navy and gold for the masthead and green for the bottom line. Give
each pastel panel a bold, full-height left border in a deeper shade of
its color. Keep the timeline labels meaningful without color.
Place links for the press,
agents and researchers together below the timeline. Keep the quote, its
qualification and source together as ordinary selectable text.
See [the owner review](topic-map.md#owner-review-and-revision-d--13-december-2026)
for the reasoning and remaining reader checks.

Compare the revision with the three original concepts. Use the same
shelter studies, captions and qualifications on home, topic and finding
pages at 360 px and desktop widths.

1. **Editorial Research** emphasizes the masthead, typography and context.
2. **Data Journalism** leads with annotated visuals and their interpretation.
3. **Public Policy Review** emphasizes comparison, policy limits and citation.

Ask a general reader to explain what was learned and what remains uncertain.
Ask a reporter to find a chart and quote the finding without losing its
qualification. Ask a policy reader whether the result supports a specific
action in their community. Record errors, obstacles and time to find the
evidence. Distinguish observed results from design judgments. Document
the selected approach, including useful elements from the other concepts.
Use the [comparison record and session sheet](topic-map.md#reader-exercise)
to keep the D and study-card checks separate from the original concept
comparison.

## Independent review by people and agents

A reviewer should be able to start with a public URL and follow ordinary
links without an account, a particular AI service or a developer machine.

1. **Discover.** Connect the HTML, findings index, provenance, history,
   related studies and a [versioned evidence release](public-evidence.md).
   Prefer extending existing records over publishing competing copies.
2. **Trace.** Map each claim and chart to the study version, run, analysis,
   variant, term or sample and the supporting rows. Document input vintages,
   permissions, eligibility, exclusions, variable definitions, model choices,
   prespecified versus exploratory work and sensitivity checks.
3. **Reproduce.** Supply checksums, exact commands, software versions,
   expected outputs and known discrepancies. Report separately whether
   someone checked published results, replayed prepared inputs or rebuilt
   the inputs from original sources. Name any unavailable material.
4. **Challenge.** Provide a visible, copyable review guide for a finding
   or collection. Preserve scope, public URLs, version and citations in
   the copied text. Readers may use the questions themselves or ask an
   assistant such as Claude or ChatGPT. Keep the explanation and source
   links usable without an assistant. Include only public material and
   let the reader decide whether to share it.

Suggested prompt for a reader evaluating a decision:

> Explain this finding in plain English. What did the researchers measure,
> and what do they think it means for my decision? What is the strongest
> reason to doubt that interpretation? Could a worthwhile benefit or harm
> still fit the evidence? Explain any difference between the headline,
> chart and model table. Cite the supporting numbers and tell me which
> materials you could not access or check.

Suggested prompt for a technical review:

> Independently assess these findings. Identify each claim and the evidence
> for it. Check study design, sampling, uncertainty, alternative explanations
> and sensitivity to analytical choices. For related studies, check overlap,
> differences in timing and conflicting results. Cite the release and rows
> you used. Distinguish errors, interpretation disagreements and gaps in the
> evidence. Say what you could access, verify and reproduce, and what you
> could not.

At portfolio level, develop a dated research register with the responsible
analysis and publication teams. Include approved disclosures of proposed,
ongoing, completed, inconclusive and abandoned studies, decisions to change
course and reasons for omissions. State coverage limits so reviewers can
assess selection bias without assuming the register is exhaustive.

## Work tracked in Beads

- `homelessness-facts-public-design-q6l` covers topics, three concepts,
  evaluation, implementation and the press experience.
- `homelessness-facts-independent-review-j6q` covers the evidence contract,
  discovery, review guide, register and external verification.
- `homelessness-facts-public-evidence-q36` covers the archive and release checks.

These are product commitments and planned capabilities. The [README](../README.md)
describes the commands available today.
