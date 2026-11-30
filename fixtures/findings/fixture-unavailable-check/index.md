---
publication_format_version: 1
slug: fixture-unavailable-check
title: "Synthetic fixture: a synthetic finding with an unavailable check"
question: "In a simulation, did weekend outreach reach more households?"
headline_verdict: supports_claim
base_verdict: supports_claim
robustness_status: incomplete
headline_text: "The synthetic base result supports the example claim; one check was unavailable."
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
    variants:
      - id: "synthetic-unavailable"
        description: "Attempts a synthetic alternative specification."
        evaluation_status: "not_evaluated"
        verdict: null
        agrees: null
        unavailable_reason: "The alternative analysis was not available."
limitations:
  - "Synthetic fixture for site preview only; not a result about real communities."
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-unavailable-check-run-001
    manifest_sha256: 628e2f89219b27ae54a6296cbd3b45bb0601f7b1878b9cc45fb3a47a24a1ea21
    headline_verdict: supports_claim
    lock_status:
      status: matched
    status: active
    change_note: null
---

This synthetic illustration asks: In a simulation, did weekend outreach reach more households?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic base estimate supports the example claim. One alternative could not be evaluated.

![Synthetic estimate -0.40; 95% interval -0.60 to -0.20.](<figures/fixture-unavailable-check-estimates.svg>)

## For researchers

### synthetic-effect

The synthetic input is associated with a change in the synthetic outcome.

**Synthetic estimate**

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | synthetic_measure | -0.40 | 0.10 | 95% | -0.60 | -0.20 | synthetic units |


**Variant comparison**

| Check | Description | Status | Verdict | Agrees with base | Reason |
| --- | --- | --- | --- | --- | --- |
| synthetic-unavailable | Attempts a synthetic alternative specification. | not_evaluated | not evaluated | — | The alternative analysis was not available. |

## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-unavailable-check>) (SHA-256 `628e2f89219b27ae54a6296cbd3b45bb0601f7b1878b9cc45fb3a47a24a1ea21`).
