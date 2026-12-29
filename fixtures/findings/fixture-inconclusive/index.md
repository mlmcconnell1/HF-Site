---
publication_format_version: 1
slug: fixture-inconclusive
title: "Synthetic fixture: an inconclusive synthetic estimate with a declared reference"
question: "In a simulation, did more outreach change shelter referrals?"
headline_verdict: inconclusive
base_verdict: inconclusive
robustness_status: uninformative
headline_text: "The simulation leaves both directions open. The 95% interval runs from a decrease of 0.29 to an increase of 0.19 synthetic units."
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
    compatible_with: [0]
limitations:
  - "Synthetic fixture for site preview only; not a result about real communities."
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-inconclusive-run-001
    manifest_sha256: c81f1f25672aec5d67ff7c92c59fc3d7767baefb009e37c6cd58edda1f06373e
    headline_verdict: inconclusive
    lock_status:
      status: matched
    status: active
    change_note: null
---

This synthetic illustration asks: In a simulation, did more outreach change shelter referrals?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic interval includes the declared example reference. Compatible reference values: 0.

![Synthetic estimate -0.05; 95% interval -0.29 to 0.19.](<figures/fixture-inconclusive-estimates.svg>)

## For researchers

### synthetic-effect

The synthetic input is associated with a change in the synthetic outcome.

**Synthetic estimate**

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | synthetic_measure | -0.05 | 0.12 | 95% | -0.29 | 0.19 | synthetic units |


## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-inconclusive>) (SHA-256 `c81f1f25672aec5d67ff7c92c59fc3d7767baefb009e37c6cd58edda1f06373e`).
