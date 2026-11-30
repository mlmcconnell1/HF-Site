---
publication_format_version: 1
slug: fixture-ruled-out
title: "Synthetic fixture: a synthetic estimate within an example equivalence margin"
question: "In simulated data, did longer drop-in hours change shelter admissions?"
headline_verdict: no_meaningful_effect
base_verdict: no_meaningful_effect
robustness_status: robust
headline_text: "The synthetic range lies within the example equivalence margin."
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
    base_verdict: no_meaningful_effect
    compatible_with: null
limitations:
  - "Synthetic fixture for site preview only; not a result about real communities."
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-ruled-out-run-001
    manifest_sha256: 606a6287727400fae1a38bd1761fdfc67c4f7391548f317dc6b65b255258dc69
    headline_verdict: no_meaningful_effect
    lock_status:
      status: matched
    status: active
    change_note: null
---

This synthetic illustration asks: In simulated data, did longer drop-in hours change shelter admissions?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic estimate lies inside the illustrative equivalence margin.

![Synthetic estimate 0.02; 95% interval -0.14 to 0.18.](<figures/fixture-ruled-out-estimates.svg>)

## For researchers

### synthetic-effect

The synthetic input is associated with a change in the synthetic outcome.

**Synthetic estimate**

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | synthetic_measure | 0.02 | 0.08 | 95% | -0.14 | 0.18 | synthetic units |


## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-ruled-out>) (SHA-256 `606a6287727400fae1a38bd1761fdfc67c4f7391548f317dc6b65b255258dc69`).
