# Site publication package fixtures

Revision: 2
Status: provisional fixture contract for phase-1 site work
Authority: `docs/results-publication-spec.md` (PS) takes precedence over
`docs/findings-site-spec.md` (site spec).
Upstream implementation inspected read-only: `HHP-Lab/hhplab/schema/publication.py`,
`HHP-Lab/hhplab/results/publish.py`, `HHP-Lab/hhplab/results/figures.py`,
`HHP-Lab/tests/test_results_publication.py`, and upstream bead
`coclab-results-publication-qwqse.10`.

This document gives schema and Markdown/fixture workers a concrete package to
work against while upstream bead `coclab-results-publication-qwqse.10` is
open. Fixtures are synthetic, must pass the publisher's format-1 package
schema, and must be replaced by publisher-generated packages after the
producer compatibility changes are implemented and before a production
deploy. The site reads values and links as written; it does not reconstruct
results or infer missing result semantics.

## 1. Package files and authorities

An active or superseded package has `index.md`, `provenance.json`, and zero or
more files under `figures/` and `data/`. `index.md` frontmatter is the page
contract. Its body is one ordinary Markdown string: researcher narrative and
publisher-generated text, tables, and image links are concatenated without a
machine-readable segment boundary. The current format therefore does not let
the site reliably distinguish a researcher heading from a publisher heading
or safely extract generated details by splitting on heading text. The exact
fixture-only heading convention below supports the preview renderer pending
the structured boundary in upstream bead `coclab-results-publication-qwqse.10`.

The public bundle URL, DOI (when supplied), manifest digest, lock state,
reproducibility details, public source permission evidence, result addresses,
and file digests are in `provenance.json`. The verified bundle URL and digest
are also rendered in the generated `For researchers` body. The DOI is in
`provenance.json` under `bundle.doi` when supplied. The current producer's
figure association is in `artifacts[]`: each SVG artifact has `path` and
`csv_path`, and both record `source_table`, `row_filter`, and
`strict_disposition`. `row_filter.finding_id` identifies the finding plotted;
the current package does not identify which finding is primary. Do not pair a
figure and CSV by filename guessing or infer primary status from their names.

Run status is represented by these four top-level frontmatter fields:
`execution_status`, `diagnostics_status`, `findings_status`, and
`distribution_status`. Their values are closed by PS §4.4 and are repeated in
`provenance.json.bundle` with `lock_status` and the bundle identity. The
publisher also records `reproducibility` in frontmatter and in the provenance
sidecar, with public-safe reasons in provenance. The current producer enums
are: `execution_status` = `complete | partial | failed`;
`diagnostics_status` = `pass | fail | incomplete | not_applicable | none`;
`findings_status` = `all_evaluated | some_not_evaluated | ambiguous`; and
`distribution_status` = `full | withheld | private`.

## 2. Active and superseded example

The following is a compact **valid-shape** format-1 frontmatter example. It
omits only implementation-specific generated wording and uses synthetic
identifiers. `compatible_with: []` means an inconclusive result with no
declared reference value matched. `null` is not interchangeable with that
empty list: `null` means the field is not applicable, and for an inconclusive
finding the field must be present as a list, including when empty.

```yaml
---
publication_format_version: 1
slug: synthetic-shelter-study
title: 'Synthetic fixture: shelter beds and unsheltered counts'
question: Does adding shelter capacity reduce unsheltered homelessness?
headline_verdict: inconclusive
base_verdict: inconclusive
robustness_status: uninformative
headline_text: The synthetic example remains unresolved.
status: active
superseded_by: null
change_note: null
tags:
  - synthetic
  - shelter
geographies: Synthetic metro areas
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
  - id: substitution
    claim: Each additional shelter bed is associated with one fewer unsheltered person.
    base_verdict: inconclusive
    compatible_with: []
    variants:
      - id: lagged_beds
        description: Uses last year's bed count instead of this year's.
        evaluation_status: no_substitution
        verdict: no_meaningful_effect
        agrees: false
        unavailable_reason: null
      - id: alternate_geography
        description: Uses Continuum of Care areas instead of metro areas.
        evaluation_status: not_evaluated
        verdict: null
        agrees: null
        unavailable_reason: The alternative analysis did not complete.
limitations:
  - Synthetic fixture; not a result about real communities.
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-run-001
    manifest_sha256: cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
    headline_verdict: inconclusive
    lock_status:
      status: matched
    status: active
    change_note: null
---
```

For a superseded fixture, set `status: superseded`, set `superseded_by` to the
replacement slug, and set a nonempty `change_note` for the transition. The
replacement is a separately committed package. Keep the result body and
research details intact; the publisher adds a replacement link. A superseded
index entry exposes both its forward `superseded_by` and the replacement's
current `replacement_status`. This example retains the original history
entry and adds a later supersession event for the same cited run.

```yaml
status: superseded
superseded_by: synthetic-shelter-study-v2
change_note: A revised specification replaces this release.
published_at: '2026-11-29T18:30:00Z'
history:
  - published_at: '2026-11-29T18:00:00Z'
    run_id: synthetic-run-001
    manifest_sha256: cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
    headline_verdict: inconclusive
    lock_status: {status: matched}
    status: active
    change_note: null
  - published_at: '2026-11-29T18:30:00Z'
    run_id: synthetic-run-001
    manifest_sha256: cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
    headline_verdict: inconclusive
    lock_status: {status: matched}
    status: superseded
    change_note: A revised specification replaces this release.
```

The generated estimate-plot Markdown points at the SVG using a package
relative path (for example `![...](<figures/substitution-estimates.svg>)`).
The corresponding `data/substitution-estimates.csv` is named by the SVG
artifact's `csv_path`. The site adds the CSV download link from that explicit
provenance association; the current publisher does not need to insert a
second link in the body. The site can copy or serve the package assets while
preserving the relative SVG path.

### Representative active body

This fixture body follows the current producer's combined-body organization.
`## Publication status` is the fixture-only empty insertion point from §6;
the current writer does not emit it. The publisher-supplied statements and
Markdown tables are the displayed content; the site must not rebuild those
results from frontmatter or CSV. CSV files remain downloadable companions.
The image destination is accepted only because it exactly matches a
publisher-declared SVG artifact in the provenance example below.

```markdown
The synthetic analysis asks whether adding shelter capacity reduces
unsheltered homelessness.

## What this doesn't mean

This synthetic illustration does not describe real communities.

## How sure are we?

The checks were too noisy to confirm or contradict this.

The interval contains none of the declared reference values.

![Base estimate −0.04, 95% CI −0.21 to 0.13.](<figures/substitution-estimates.svg>)

## For researchers

### substitution

Each additional shelter bed is associated with one fewer unsheltered person.

**Declared criteria**

| Band | Public verdict | Rule |
| --- | --- | --- |
| full_substitution | supports_claim | CI within declared rule |

**Variant comparison**

| Check | Description | Status | Verdict | Agrees with base | Reason |
| --- | --- | --- | --- | --- | --- |
| lagged_beds | Uses last year's bed count instead of this year's. | no_substitution | no_meaningful_effect | no | |
| alternate_geography | Uses Continuum of Care areas instead of metro areas. | not_evaluated | not evaluated | — | The alternative analysis did not complete. |

## Coefficients

| Analysis | Variant | Term | Estimate | SE | CI level | CI low | CI high | Units |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| fit | base | beds | −0.04 | 0.087 | 95% | −0.21 | 0.13 | people per bed |

## Model fit

| Analysis | Variant | n | Clusters | R² | Within R² |
| --- | --- | ---: | ---: | ---: | ---: |
| fit | base | 120 | 20 | 0.42 | 0.30 |

[Download the verified results bundle](<https://example.org/bundles/synthetic-run-001>) (SHA-256 `cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc`).
```

The Markdown above is representative, not a claim that every section or
sentence is emitted for every package. In particular, the supplied reference
sentence must be rendered verbatim; it is not generated from
`compatible_with` by the site. The producer owns the precise values and
wording in its generated tables and bundle link.

### Representative active provenance

This format-1 example includes the exact fields a renderer needs to find the
bundle and DOI, verify files, link the figure to its CSV, locate generated
research tables, and build `/sources/`. The 64-character digest strings are
shape-valid illustrative values; a real fixture must calculate each digest
from exact asset/source bytes, and `asset_sha256` must cover every listed
package asset including `index.md`.

```json
{
  "publication_format_version": 1,
  "bundle": {
    "recipe_id": "synthetic-shelter-recipe",
    "run_id": "synthetic-run-001",
    "manifest_sha256": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    "public_url": "https://example.org/bundles/synthetic-run-001",
    "doi": "10.5281/zenodo.1234567",
    "bundle_format_version": "1.1",
    "created_at": "2026-11-29T17:00:00Z",
    "spec_hash": "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    "component_hashes": {
      "findings": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
    },
    "lock_status": {"status": "matched"},
    "execution_status": "complete",
    "diagnostics_status": "pass",
    "findings_status": "all_evaluated",
    "distribution_status": "full"
  },
  "publish_tool_version": "1.0.0",
  "published_at": "2026-11-29T18:00:00Z",
  "source_files": {
    "publications/synthetic-shelter-study/publication.yaml": "1111111111111111111111111111111111111111111111111111111111111111",
    "publications/synthetic-shelter-study/narrative.md": "2222222222222222222222222222222222222222222222222222222222222222"
  },
  "placeholders": [],
  "result_values": [
    {
      "address": "findings.json#/findings/0/base/compatible_with",
      "raw_value": []
    },
    {
      "address": "results/regression_estimates.parquet?analysis=fit&variant=base&term=beds&base_term=beds",
      "raw_value": {
        "analysis": "fit",
        "variant": "base",
        "result_key": "fit@base",
        "term": "beds",
        "base_term": "beds",
        "estimate": -0.04,
        "ci_lo": -0.21,
        "ci_hi": 0.13,
        "ci_level": 0.95,
        "units": "people per bed"
      }
    },
    {
      "address": "results/regression_estimates.parquet?analysis=fit&variant=base&term=beds&base_term=beds",
      "raw_value": {
        "estimate": -0.04,
        "se": 0.087,
        "ci_level": 0.95,
        "ci_lo": -0.21,
        "ci_hi": 0.13
      }
    },
    {
      "address": "results/regression_fit.parquet?analysis=fit&variant=base",
      "raw_value": {"n": 120, "n_clusters": 20, "r2": 0.42, "r2_within": 0.30}
    },
    {
      "address": "findings.json#finding=substitution&variant=lagged_beds",
      "raw_value": {"status": "no_substitution", "verdict": "no_meaningful_effect", "agrees": false, "reason": ""}
    },
    {
      "address": "findings.json#finding=substitution&variant=alternate_geography",
      "raw_value": {"status": "not_evaluated", "verdict": null, "agrees": null, "reason": "The alternative analysis did not complete."}
    }
  ],
  "artifacts": [
    {
      "path": "data/substitution-estimates.csv",
      "source_table": "results/regression_estimates.parquet",
      "row_filter": {
        "finding_id": "substitution",
        "result_keys": ["fit@base"],
        "base_terms": ["beds"]
      },
      "strict_disposition": "included"
    },
    {
      "path": "figures/substitution-estimates.svg",
      "csv_path": "data/substitution-estimates.csv",
      "source_table": "results/regression_estimates.parquet",
      "row_filter": {
        "finding_id": "substitution",
        "result_keys": ["fit@base"],
        "base_terms": ["beds"]
      },
      "strict_disposition": "included"
    },
    {
      "path": "data/research-coefficients.csv",
      "source_table": "results/regression_estimates.parquet",
      "row_filter": {
        "table": "estimate",
        "result_keys": ["fit@base"],
        "terms": ["beds"],
        "base_terms": ["beds"]
      },
      "strict_disposition": "included"
    },
    {
      "path": "data/research-fit.csv",
      "source_table": "results/regression_fit.parquet",
      "row_filter": {"table": "fit", "result_keys": ["fit@base"]},
      "strict_disposition": "included"
    },
    {
      "path": "data/research-variants.csv",
      "source_table": "findings.json",
      "row_filter": {"table": "variant", "finding_ids": ["substitution"]},
      "strict_disposition": "included"
    }
  ],
  "permission_decisions": [
    {
      "path": "results/regression_estimates.parquet",
      "strict_disposition": "included",
      "parents": ["results/regression_estimates.parquet"],
      "sources": {
        "hud/pit": {
          "row_level": "allowed",
          "aggregate": "allowed",
          "terms_origin": "catalog",
          "evidence": [
            {
              "url": "https://example.org/terms",
              "reviewed_on": "2026-10-20",
              "scope": "Synthetic aggregate fixture values."
            }
          ]
        }
      }
    }
  ],
  "reproducibility": {"status": "pass", "reasons": []},
  "asset_sha256": {
    "index.md": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "figures/substitution-estimates.svg": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "data/substitution-estimates.csv": "3333333333333333333333333333333333333333333333333333333333333333",
    "data/research-coefficients.csv": "4444444444444444444444444444444444444444444444444444444444444444",
    "data/research-fit.csv": "5555555555555555555555555555555555555555555555555555555555555555",
    "data/research-variants.csv": "6666666666666666666666666666666666666666666666666666666666666666"
  }
}
```

The CSV for the plotted estimate is `data/substitution-estimates.csv`; the
explicit `artifacts[]` SVG row binds that data to
`figures/substitution-estimates.svg`. Research coefficient, fit, and variant
tables have their own downloadable CSV artifacts, while their rendered
Markdown tables remain authoritative for display. The site may expose those
downloads from the provenance paths but must not parse CSVs to recreate
tables the publisher already supplied in Markdown. Frontmatter statuses are
rendered in the status UI once; publisher-supplied status prose in the body is
also displayed as part of that body, without a second site-generated copy of
the same sentence.

## 3. Tombstone example

A retracted package is deliberately smaller. The only package files are
`index.md` and `provenance.json`; there are no figures, CSVs, bundle links,
DOIs, result tables, or detailed provenance. A tombstone has a nullable
headline verdict and no result fields. Existing history is projected to
public-safe dates/statuses, followed by the retraction event. This preserves
the ordered lifecycle record without leaking withdrawn verdicts, run IDs,
digests, or lock information.

```yaml
---
publication_format_version: 1
slug: synthetic-shelter-study
title: 'Synthetic fixture: shelter beds and unsheltered counts'
question: Does adding shelter capacity reduce unsheltered homelessness?
headline_verdict: null
status: retracted
retraction_note: Permission to distribute this synthetic release was withdrawn.
change_note: The release was withdrawn after its distribution permission changed.
published_at: '2026-11-29T19:00:00Z'
history:
  - published_at: '2026-11-29T18:00:00Z'
    status: active
  - published_at: '2026-11-29T19:00:00Z'
    status: retracted
    change_note: The release was withdrawn after its distribution permission changed.
---

Permission to distribute this finding was withdrawn.
```

The matching tombstone `provenance.json` shape is:

```json
{
  "publication_format_version": 1,
  "asset_sha256": {
    "index.md": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  }
}
```

The digest shown is illustrative; a fixture validator must calculate it from
the exact `index.md` bytes. The package validator permits only
`publication_format_version` and `asset_sha256` in tombstone provenance, and
the asset digest map must include `index.md`.

## 4. Publish index and count semantics

`findings-index.json` is a top-level object, not a bare array. Format 1 is
`{"publication_format_version": 1, "findings": [...]}`. Each entry has
`slug`, `title`, `question`, nullable `headline_verdict`, `status`, `tags`,
`published_at`, `superseded_by`, `replacement_status`, and `supersedes`.
Example:

```json
{
  "publication_format_version": 1,
  "findings": [
    {
      "slug": "synthetic-shelter-study",
      "title": "Synthetic fixture: shelter beds and unsheltered counts",
      "question": "Does adding shelter capacity reduce unsheltered homelessness?",
      "headline_verdict": null,
      "status": "retracted",
      "tags": [],
      "published_at": "2026-11-29T19:00:00Z",
      "superseded_by": null,
      "replacement_status": null,
      "supersedes": []
    }
  ]
}
```

Index totals count each package once by lifecycle status. Retracted packages
remain part of the total and the retracted-status count, but their null
`headline_verdict` is not assigned to any verdict bucket. Verdict totals
therefore sum only non-retracted entries; status totals sum all entries.
Keep a zero-valued bucket for every supported verdict on the site, and do not
derive a tombstone verdict from its older history.

## 5. Public source evidence shape

For `/sources/`, use the union of the publisher's public permission decisions
in active and superseded packages. In current publisher output, each
`provenance.json.permission_decisions[]` record is scoped to a result artifact
and has `path`, `strict_disposition`, `parents`, and `sources`. `sources` is a
mapping keyed by public source ID. Each source value carries
`row_level`, `aggregate`, `terms_origin`, and `evidence`; each evidence item
has `url`, `reviewed_on`, and `scope`. The exact public-facing terms and
evidence come from those records, not from current registry state or the
private bundle. Deduplicate by source ID and preserve evidence records; do
not infer permission from `written_disposition` or a URL alone.

Shape excerpt (values are synthetic):

```json
{
  "path": "results/regression_estimates.parquet",
  "strict_disposition": "included",
  "parents": ["results/regression_estimates.parquet"],
  "sources": {
    "hud/pit": {
      "row_level": "allowed",
      "aggregate": "allowed",
      "terms_origin": "catalog",
      "evidence": [
        {
          "url": "https://example.org/terms",
          "reviewed_on": "2026-10-20",
          "scope": "Aggregate estimates from the synthetic fixture."
        }
      ]
    }
  }
}
```

Retraction removes all of these fields. A tombstone contributes no source
evidence to `/sources/`, even if earlier releases contained it.

## 6. Fixture conventions and upstream gaps

Upstream bead `coclab-results-publication-qwqse.10` is filed and open. Its
title is “Expose renderer cues in the public findings package contract.” Its
confirmed findings are:

1. `publication.yaml.primary_finding` drives the headline, but `_result_page`
   does not emit that finding ID in the page. `artifacts[].row_filter.finding_id`
   plus the SVG artifact's `csv_path` already bind a figure to a finding and
   CSV; they do not identify the page's primary finding when there are
   multiple findings. For example, if the source selects `[effect_a, effect_b]`
   but sets `primary_finding: effect_b`, current page output has only
   `findings[].id` values in display order plus headline fields computed from
   `effect_b`; there is no explicit link between those headline fields and
   `effect_b`. Matching verdicts do not resolve the ambiguity.
2. `_results_body` concatenates researcher narrative and publisher-generated
   robustness/research content into plain Markdown. The top-level headings
   are ordinary Markdown; there is no structured boundary, so prose headings
   can collide with generated headings.
3. Frontmatter `findings[].compatible_with: []` does not distinguish no
   declared references from declared references that none match. The
   publisher does preserve these states in two different supplied sentences.

These exact conventions are **fixture-only** until a publisher-generated
compatibility check passes against the upstream contract after bead .10.

### Fixture boundary rule

- Reserve the exact top-level headings `## How sure are we?` and
  `## For researchers` for generated sections. A fixture's combined body
  must contain exactly one of each, in that order. Reject duplicate, missing,
  or out-of-order reserved headings.
- Parse the actual Markdown AST (`heading` nodes with depth 2 and normalized
  text), not a string split or regular expression. Use the AST positions to
  identify the sections; keep each section's original Markdown source intact
  for rendering. The fixture generator is responsible for putting authored
  narrative before `How sure are we?`, which runs to `For researchers`.
  Research details run from that heading to the end of the body, including
  producer headings such as `## Coefficients` and `## Model fit` at the
  same Markdown depth.
- A superseded package may begin with the producer's exact supersession
  paragraph, `This finding was [superseded](../<slug>/).`, before the narrative
  range. Require `<slug>` to equal frontmatter `superseded_by`, resolve to an
  existing target, and pass graph checks; rewrite only this link to
  `/findings/<slug>/`, render it as the single `LifecycleBanner`, and omit its
  source paragraph from body rendering. Reject the paragraph on other
  lifecycle states or any unmatched `../` link. This is the only
  cross-package containment exception.
- Transform figure references in the generated section into controlled figure
  components. Require each image AST node there to match one exact
  package-relative SVG `provenance.artifacts[].path`, a cited
  `row_filter.finding_id`, and an explicit `csv_path` matching a declared
  `data/*.csv` artifact. Reject image nodes outside the generated section
  and repeat references to the same figure. The ordinary Markdown allowlist
  still excludes images.
- Generated coefficient, fit, and variant result tables are already Markdown
  in the `For researchers` section. Render them once from the publisher body;
  do not regenerate them from CSVs. Use the artifact records only to provide
  CSV download links. Render the structured statuses from frontmatter in
  the site layout. Keep the publisher's robustness and reference statements
  in `How sure are we?` exactly once.
- The renderer may use `findings[0]` as the primary only for these fixtures;
  fixture generation must order the primary finding first. Production input
  must wait for the upstream primary ID or an explicit publisher compatibility
  check that guarantees the convention.

### Empty compatible-reference states

Both fixtures have `compatible_with: []`. Do not derive prose from that list.
The fixture body carries the exact publisher-supplied sentence under `How
sure are we?` as-is:

| Fixture state in the bundle | `compatible_with` | Supplied sentence to preserve |
| --- | --- | --- |
| Declared references exist, none are compatible | `[]` | `The interval contains none of the declared reference values.` |
| No reference values were declared | `[]` | `No reference values were declared.` |

The current page/provenance shape lacks a structured reference-state field;
the generated prose is the only public package distinction. A conforming
fixture must include both variants and assert exact body preservation. It must
not infer the sentence, reference count, or meaning from `[]`.

Before production, the compatibility check must validate the new upstream
primary ID, generated-body structure, supplied reference-state statement,
existing explicit SVG/CSV association, run statuses, source evidence,
history, index shape, and package digests against packages written by
`hhplab results publish`. Follow upstream bead
`coclab-results-publication-qwqse.10`; do not treat this fixture convention
as a production contract.

### Upstream references inspected

- `HHP-Lab/results-publication-spec.md` §§4.4–4.5, 5.4, 6.1–6.3, 8–10.
- `HHP-Lab/.beads/issues.jsonl`, bead `coclab-results-publication-qwqse.10`
  (“Expose renderer cues in the public findings package contract”).
- `HHP-Lab/hhplab/schema/publication.py`: strict page, history, provenance,
  variant, and index models; notably tombstone field restrictions.
- `HHP-Lab/hhplab/results/publish.py`: emitted frontmatter, history
  projection, source permission provenance, and publish-index structure.
- `HHP-Lab/hhplab/results/figures.py`: generated SVG/CSV paths and explicit
  `artifacts[].csv_path` association.
- `HHP-Lab/tests/test_results_publication.py`: inconclusive empty references,
  verdict history, retraction package contents, and null-verdict index entry.
