---
publication_format_version: 1
slug: fixture-supports
title: "Synthetic fixture: a synthetic estimate that supports a claim"
question: "In simulated data, did adding shelter beds change unsheltered counts?"
headline_verdict: supports_claim
base_verdict: supports_claim
robustness_status: robust
headline_text: "The synthetic evidence supports this."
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
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-fixture-supports-run-001
    manifest_sha256: b4aecb7245744791848008c061a9be8d12224b66ac2fa97058e0670a8cded94d
    headline_verdict: supports_claim
    lock_status:
      status: matched
    status: active
    change_note: null
---

This synthetic illustration asks: In simulated data, did adding shelter beds change unsheltered counts?

## What this doesn't mean

It does not describe actual people, places, services, or research findings.

## How sure are we?

The synthetic estimate falls within the example support range.

![Synthetic estimate -0.40; 95% interval -0.60 to -0.20.](<figures/fixture-supports-estimates.svg>)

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

[Download the synthetic preview bundle](<https://example.org/synthetic-bundles/fixture-supports>) (SHA-256 `b4aecb7245744791848008c061a9be8d12224b66ac2fa97058e0670a8cded94d`).

## Dataset credits

Copyable credits for the datasets contributing to this finding.

### Synthetic observations

Example Research Group. Synthetic observations, 2026 edition.

Credit type: required.
Modification notice: Values grouped for illustration.
Placement: source_list
Dataset: https://example.org/synthetic-observations
Version: 2026
License: Synthetic terms — https://example.org/synthetic-source-terms
