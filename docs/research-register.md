# Public research register: disclosure proposal

**Decision pending.** This proposal grants no disclosure or release authority.
All examples below are synthetic.

## Recommended policy

Define a topic and geography, then include every HF-Analysis study whose
earliest dated proposal, plan, or work-start falls within a declared inclusive
date window. Set that window before examining outcomes. Include studies
regardless of whether results are favorable, inconclusive, unpublished, or
ever produced. State the window, cutoff, inventories checked, counts, and
known gaps in each dated snapshot. Missing records mean unknown, not no work.

Use lifecycle values `proposed`, `ongoing`, `completed`, and `abandoned`.
Record outcome separately (for example, `inconclusive`, `estimate produced`,
or `not assessed`). Record plan changes as dated revision events, not lifecycle
values. Each event gives the changed choice, reason, accountable decision
role, and whether relevant results were known. Mark unsupported history
unknown.

Assign each study a permanent opaque ID and each entry version `ID@revision`.
State the question, scope, related studies, evidence links and reasons for
abandonment or an inconclusive result. Keep prior versions immutable and
use a separate index to link revisions in both directions. Link
released findings by stable site slug and exact release/version; corrections
link the prior and replacement release. Do not publish a history link,
omission count, or detail if its existence or value could expose a person,
restricted source, confidential deliberation, or sensitive location. In that
case retain the private audit trail and report only a safe, coarse gap if
possible. Never imply completeness beyond the stated inventories and window.

Reconcile quarterly against dated HF-Analysis study inventories and HF-Publish
accepted, frozen, and released inventories. Record source inventory IDs,
reconciliation date, status counts, and unresolved mismatches. Keep additions,
corrections, and safe withdrawal notices as new revisions. Do not silently
rewrite history.

## Responsibilities and decisions

| Owner / standard | Transferred requirement and recommendation | Still needs owner decision |
| --- | --- | --- |
| HF-Analysis · [Research Standard](../../HF-Analysis/RESEARCH-STANDARD.md) | Retain dated plans, changes, known-result context, exploratory and abandoned paths. Recommend Analysis maintains the candidate cohort and confirms source facts. | Approve topic/geography, inclusive window rule, inventory owner, and public-safe lifecycle/outcome fields. |
| HF-Publish · [Published Package Standard](../../HF-Publish/PUBLICATION-STANDARD.md) · [Release Workflow](../../HF-Publish/RELEASE-WORKFLOW.md) | Review public claims, restrictions, evidence, and corrections; preserve immutable release history; approve exact release bytes separately. Recommend Publish reviews each register snapshot. | Name register approver; approve disclosure fields and safe omission wording. Finding approval does not approve the register. |
| HF-Site · [public evidence contract proposal](public-evidence-contract-v1.md) | Contract proposes immutable records and lifecycle links; it is not adopted. Recommend Site renders only an approved snapshot. | Adopt or revise the contract and decide register placement. |

The upstream standards support research history and exact finding-release
review. They do not approve this register’s cohort, cadence, disclosure
schema, or approver. The policy above is a specific recommendation for those
decisions, not a record that they were made. Register approval remains
separate from approval of any finding release or deployment.

## Synthetic snapshot · 20 December 2026

This example covers shelter-capacity comparisons in the fictional North
Valley region first proposed, planned or started from 1 October through
20 December 2026. The cutoff and reconciliation date are both 20 December.
All IDs, dates, results, counts and `.example.test` links are fictional.

- `SYN-CAND-2026-12-20` lists three studies. One is ongoing, one completed
  and one abandoned. None remain at proposal stage. One outcome is
  inconclusive and two are unassessed.
- `SYN-PUB-2026-12-20` lists one released finding.
- The [lag comparison](#syn-02-r2) omits some area-years. The public
  snapshot withholds small-area identifiers to protect privacy.

<a id="syn-01-r1"></a>

### SYN-01@r1 · Plan · proposed 2 October

Synthetic plan: same-year shelter comparison, with area and year exclusions
reported together. Outcomes had not been inspected. See [SYN-01@r2, the next
revision](#syn-01-r2), for the dated plan change.

<a id="syn-01-r2"></a>

### SYN-01@r2 · Completed · outcome inconclusive · 12 December

On 18 October, before inspecting outcomes, the study owner chose to report
area and year exclusions separately because their coverage differed.
The illustrative interval spans zero, leaving the direction uncertain.
See the [prior plan](#syn-01-r1), [finding `/findings/syn-f1/`,
release `syn-f1-r1`](https://records.example.test/findings/syn-f1/) and
its [evidence](https://records.example.test/syn-f1/evidence). Related to
[SYN-02@r2](#syn-02-r2); relation does not establish shared samples.

<a id="syn-02-r1"></a>

### SYN-02@r1 · Plan · proposed 2 October

Synthetic plan specified a two-year lag; outcomes had not been estimated.
See [SYN-02@r2, the next revision](#syn-02-r2), for the dated plan change.

<a id="syn-02-r2"></a>

### SYN-02@r2 · Ongoing · outcome not assessed · 20 December

On 5 November, before estimating outcomes, the study owner shortened the lag
from two years to one because the second year had inconsistent coverage.
See the [original plan](#syn-02-r1). No
two-year result or finding release exists in this synthetic example. Related
to [SYN-01@r2](#syn-01-r2). Some synthetic area-years are omitted; the count
and reason ledger are unavailable, so gap size and cause are unknown.

<a id="syn-03-r1"></a>

### SYN-03@r1 · Abandoned · outcome not assessed · 22 November

Proposed 9 October to compare capacity changes after a prior rise in
unsheltered counts. The study owner stopped after synthetic eligibility review
found too few comparable area-periods. **Results known:** no confirmatory
estimate. Related to [SYN-01@r2](#syn-01-r2), using a different eligibility
rule. No unit-level values are shown.

The examples show plan revisions in both directions, decision role and result
knowledge, distinct lifecycle and outcome fields, one finding release, and a
known reporting gap. They do not establish a real portfolio or its size.
