---
publication_format_version: 1
slug: fixture-inconclusive-outside
title: "Synthetic fixture: an inconclusive synthetic estimate outside declared references"
question: "In a simulation, did earlier referrals change time to placement?"
headline_verdict: inconclusive
base_verdict: inconclusive
robustness_status: uninformative
headline_text: "The synthetic data cannot settle this example."
status: active
superseded_by: null
change_note: null
tags: [synthetic, illustration]
geographies: "Synthetic example regions"
published_at: '2026-11-29T18:00:00Z'
lock_status:
  status: matched
provenance_tier: recipe_bundle
reproducibility: pass
execution_status: complete
diagnostics_status: pass
findings_status: all_evaluated
distribution_status: full
findings:
  - id: synthetic-effect
    claim: "The synthetic input is associated with a change in the synthetic outcome."
    base_verdict: inconclusive
    compatible_with: []
limitations:
  - "Synthetic fixture for site preview only; not a result about real communities."
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-inconclusive-outside-run-001
    manifest_sha256: 6a19fb2fac7eb6d2cf2b1bb674bb0faf037456ccfa72e83b93176276c59a4894
    headline_verdict: inconclusive
    lock_status:
      status: matched
    status: active
    change_note: null
---

This synthetic illustration asks: In a simulation, did earlier referrals change time to placement?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic interval does not include the declared reference values.

The interval contains none of the declared reference values.

![Synthetic estimate 0.55; 95% interval 0.31 to 0.79.](<figures/fixture-inconclusive-outside-estimates.svg>)

## For researchers

### synthetic-effect

The synthetic input is associated with a change in the synthetic outcome.

**Synthetic estimate**

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | synthetic_measure | 0.55 | 0.12 | 95% | 0.31 | 0.79 | synthetic units |


## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-inconclusive-outside>) (SHA-256 `6a19fb2fac7eb6d2cf2b1bb674bb0faf037456ccfa72e83b93176276c59a4894`).
