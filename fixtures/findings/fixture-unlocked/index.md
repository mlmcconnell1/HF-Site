---
publication_format_version: 1
slug: fixture-unlocked
title: "Synthetic fixture: an unlocked synthetic recipe with partial reproducibility"
question: "In simulated data, did a new intake process change the wait for shelter?"
headline_verdict: supports_claim
base_verdict: supports_claim
robustness_status: robust
headline_text: "The synthetic evidence supports this example."
status: active
superseded_by: null
change_note: null
tags: [synthetic, illustration]
geographies: "Synthetic example regions"
published_at: '2026-11-29T18:00:00Z'
lock_status:
  status: unlocked
provenance_tier: recipe_bundle
reproducibility: partial
execution_status: partial
diagnostics_status: incomplete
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
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-unlocked-run-001
    manifest_sha256: e429eb0e0d343eefb28d6e1665ebdfbb9ab68503796df658c2d801110f4d71cd
    headline_verdict: supports_claim
    lock_status:
      status: unlocked
    status: active
    change_note: null
---

This synthetic illustration asks: In simulated data, did a new intake process change the wait for shelter?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic estimate supports the example claim; the recipe was unlocked.

![Synthetic estimate -0.40; 95% interval -0.60 to -0.20.](<figures/fixture-unlocked-estimates.svg>)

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

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-unlocked>) (SHA-256 `e429eb0e0d343eefb28d6e1665ebdfbb9ab68503796df658c2d801110f4d71cd`).
