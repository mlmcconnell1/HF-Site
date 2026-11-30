# Synthetic publication fixtures

These packages exercise the Phase 1 findings-site publication contract. Every
title, number, SVG, CSV row, run identity, bundle link, and source record is
synthetic and exists only for preview and validation. Nothing describes an
actual study, source dataset, finding, or community.

Regenerate the packages and `findings-index.json` from the repository root
with:

```sh
node scripts/generate-fixtures.mjs
```

The generator uses the intentional anchor date `2026-11-29` for stable output.
To refresh only the recent verdict-change example while keeping the other
fixtures stable, pass an explicit date:

```sh
node scripts/generate-fixtures.mjs --as-of 2026-11-29
```

The generator writes only under `fixtures/findings/`. It computes SHA-256
digests from the exact Markdown and asset bytes it writes. It does not clean
or remove files; if the package contract changes, review any obsolete fixture
files manually before deciding how to handle them.

| Slug | Contract case |
| --- | --- |
| `fixture-supports` | Robust `supports_claim`; replacement target for the superseded example |
| `fixture-ruled-out` | Robust `no_meaningful_effect` within an illustrative equivalence margin |
| `fixture-inconclusive` | Inconclusive with a declared compatible reference |
| `fixture-inconclusive-no-refs` | Inconclusive with no declared references and the exact supplied sentence |
| `fixture-inconclusive-outside` | Declared references exist but none are compatible; preserves the exact supplied sentence |
| `fixture-mixed` | Fragile robustness and `mixed` headline |
| `fixture-unavailable-check` | Variant check with a safe unavailable reason |
| `fixture-unlocked` | Unlocked recipe, partial reproducibility and partial execution |
| `fixture-superseded` | Superseded lifecycle pointing to `fixture-supports` |
| `fixture-retracted` | Minimal tombstone without withdrawn result or provenance evidence |
| `fixture-verdict-change` | Recent history changing from inconclusive to supports |

Each live package has a generated SVG with `<title>` and `<desc>`, the plotted
CSV and researcher table CSVs. `provenance.json` binds the SVG to its declared
CSV, carries explicitly synthetic public-safe provenance, and hashes all
package assets. The retracted package contains only `index.md` and its
minimal digest sidecar.
