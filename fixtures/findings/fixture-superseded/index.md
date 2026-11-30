---
publication_format_version: 1
slug: fixture-superseded
title: "Synthetic fixture: a superseded synthetic release"
question: "In simulated data, did adding shelter beds change unsheltered counts?"
headline_verdict: no_meaningful_effect
base_verdict: no_meaningful_effect
robustness_status: robust
headline_text: "The synthetic range lies within the example equivalence margin."
status: superseded
superseded_by: fixture-supports
change_note: "A revised synthetic example replaces this preview package."
tags: [synthetic, illustration]
geographies: "Synthetic example regions"
published_at: '2026-11-29T18:30:00Z'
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
    run_id: synthetic-fixture-superseded-run-001
    manifest_sha256: 3caf84f0ab56fe07d7b6fafb5c8cd72c24d0b2bc3b47eb6848aca66d529c4871
    headline_verdict: no_meaningful_effect
    lock_status:
      status: matched
    status: active
    change_note: null
  - published_at: '2026-11-29T18:30:00Z'
    run_id: synthetic-fixture-superseded-run-001
    manifest_sha256: 3caf84f0ab56fe07d7b6fafb5c8cd72c24d0b2bc3b47eb6848aca66d529c4871
    headline_verdict: no_meaningful_effect
    lock_status:
      status: matched
    status: superseded
    change_note: "A revised synthetic example replaces this preview package."
---

This finding was [superseded](../fixture-supports/).

This synthetic illustration asks: In simulated data, did adding shelter beds change unsheltered counts?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

This synthetic release has been replaced by a later synthetic preview.

![Synthetic estimate -0.40; 95% interval -0.60 to -0.20.](<figures/fixture-superseded-estimates.svg>)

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

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-superseded>) (SHA-256 `3caf84f0ab56fe07d7b6fafb5c8cd72c24d0b2bc3b47eb6848aca66d529c4871`).
