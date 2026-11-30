---
publication_format_version: 1
slug: fixture-verdict-change
title: "Synthetic fixture: a synthetic verdict change with recent release history"
question: "In a simulation, did faster referrals lead to earlier shelter intake?"
headline_verdict: supports_claim
base_verdict: supports_claim
robustness_status: robust
headline_text: "The latest synthetic release supports the example claim."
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
    base_verdict: supports_claim
    compatible_with: null
limitations:
  - "Synthetic fixture for site preview only; not a result about real communities."
history:
  - published_at: '2026-10-30T18:00:00Z'
    run_id: synthetic-fixture-verdict-change-run-001-prior
    manifest_sha256: 3af47e9c9a0579b23c573a3e151418dee436bdf6dbc99533272be738e11eccfc
    headline_verdict: inconclusive
    lock_status:
      status: matched
    status: active
    change_note: null
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-verdict-change-run-001
    manifest_sha256: 8bc91dc63001c2d166df3212e75ee221afc93d8b11cc20969f3995e3bcd4fb42
    headline_verdict: supports_claim
    lock_status:
      status: matched
    status: active
    change_note: "A later synthetic release changed the example verdict."
---

This synthetic illustration asks: In a simulation, did faster referrals lead to earlier shelter intake?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The latest synthetic release supports the example claim; an earlier synthetic release was inconclusive.

![Synthetic estimate -0.40; 95% interval -0.60 to -0.20.](<figures/fixture-verdict-change-estimates.svg>)

## For researchers

### synthetic-effect

The synthetic input is associated with a change in the synthetic outcome.

**Synthetic estimate**

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | synthetic_measure | -0.40 | 0.10 | 95% | -0.60 | -0.20 | synthetic units |


## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-verdict-change>) (SHA-256 `8bc91dc63001c2d166df3212e75ee221afc93d8b11cc20969f3995e3bcd4fb42`).
