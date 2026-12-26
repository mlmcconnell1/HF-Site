# Shelter finding replay review

**Hold both findings from public release.** The two credited-preview
bundles passed replay. Rebuilding their inputs from original sources and
regenerating the full publication records remain upstream work.

## Source trail

The study record is `HF-Analysis/studies/release-r2-evidence.md`. It identifies
the frozen HHP-Lab release-r2 commit as
`2fd1a1a2289af0ad7ff5dc532a3ba26ddcd1d71a` and records the original
primary bundles below.

| Original release-r2 finding | Bundle/run | Recorded manifest SHA-256 | Recorded sample |
| --- | --- | --- | ---: |
| `shelter-beds-same-year` | `augmented-all` / `146ba4eb4bbf49acb69c940c4fcc0b0c` | `8e9da7d596c52aece14329513b5e01f952c540bacfc5c8ad5eb4de121739df1f` | 902 pairs, 98 areas |
| `shelter-beds-one-year-lag` | `augmented-lag-all` / `d14fc7f09b9b4e8abd24d74cfb3ea31f` | `21e8400a3ac80bb0a41a1798caef469e1b58873a5e3adb5af3765d4d7ac8d056` | 680 observations, 92 areas |

The study describes the same-year estimate as 1.53 more people counted as
unsheltered per 100 additional year-round beds, with a 95% interval from 1.01
fewer to 4.07 more. The credited preview's lag estimate is −0.4533609443
people counted as unsheltered per 100 additional year-round beds, with a 95%
interval from −4.7524880380 to +3.8457661494. Both intervals include zero.
The study record also reports an exact same-year comparison of the prepared
panel, all 902 sample rows, three estimates, and model fit against a later
verification run. The analysis and estimate were already known when the
verification lock was created, so it cannot establish preregistration.

## Preview identity reconciliation

On December 20 the full three-finding preview matched the design input
byte for byte. Both bundle archives also matched the credited copies by
SHA-256. A fresh HF-Publish plan against the full preview listed ten
evidence files, three private bundle URLs and two reproducibility blockers.
Both affected provenance records say `partial` because the verification
environment differed from the original run. A successful replay of the
same bytes does not update those records. Keep both findings withheld until
the publisher regenerates the complete handoff and planning passes.

The original Tailnet `.astro/design-input` has three findings. The credited
preview contains only the two findings below. The actual downloaded archives
pass verification and their run IDs and manifest digests match the two
corresponding `.astro/design-input` provenance records exactly:

| Finding | `.astro/design-input` run / manifest SHA-256 | Verified archive run / manifest SHA-256 | Original release-r2 bundle in study record |
| --- | --- | --- | --- |
| `shelter-beds-same-year` | `a80ebbcc9370441e832516e714eed2c4` / `e2e987ef4eafde0db469f2bd5284cd7a81ee8603b0e699e219bd97f4170946fb` | `a80ebbcc9370441e832516e714eed2c4` / `e2e987ef4eafde0db469f2bd5284cd7a81ee8603b0e699e219bd97f4170946fb` | `augmented-all`, `146ba4eb4bbf49acb69c940c4fcc0b0c` / `8e9da7d596c52aece14329513b5e01f952c540bacfc5c8ad5eb4de121739df1f` |
| `shelter-beds-one-year-lag` | `cb3e235135fd45f4aeef5ccd3601a835` / `b4a90374627282bfbc1a7eabbdf500d0d1fa86647e9e8a749d703964784288e1` | `cb3e235135fd45f4aeef5ccd3601a835` / `b4a90374627282bfbc1a7eabbdf500d0d1fa86647e9e8a749d703964784288e1` | `augmented-lag-all`, `d14fc7f09b9b4e8abd24d74cfb3ea31f` / `21e8400a3ac80bb0a41a1798caef469e1b58873a5e3adb5af3765d4d7ac8d056` |

These are different run IDs and digests from the original release-r2 primary
bundles. The study record's local-preview table identifies the credited
same-year and lag preview runs as `a80ebb…` and `cb3e23…`, consistent with the
verified archives. The original three-finding design input also contains
`shelter-capacity-after-prior-unsheltered-rise`, run
`8f251841dc8f40ea9aaa1e4b9d9cf913`, manifest
`96f0a6b4c1960c863003e4ed8542ff3d9e3322351a73e2fec4985d83222e711d`. That
after-rise package is absent from the credited two-package preview and is not
covered by the two archive verifications here. Do not treat the credited
preview as a replay or replacement for the original three-finding Tailnet
preview.

Each credited-preview bundle archive lists the manifest, recipe, permissions,
panels, samples, results, tables, and supporting records. The study record
says release-r2 verification began from bundled panels or prepared inputs.
Rebuilding prepared inputs from source records is a separate check.

## Checks performed here

| Check | Result |
| --- | --- |
| HF-Publish plan, run read-only on December 20, 2026 | Completed against `credited-site-findings/` and `site/public/evidence/` in the preview tree. Plan digest: `a19a971a240a9dc8e8f47eaa6787613f960fd8140d8b55c1af5cabedc5aaffab`. It lists both findings and all three evidence archives. |
| HF-Publish reproducibility gate | The plan reports no reproducibility-status blocker: both provenance records say `pass`. It does report six release blockers: each finding has a loopback HTTP bundle URL and local technical-package/bundle links. These prevent promotion and do not supply a fresh replay. |
| Bundle archive inspection | Both archive manifests and their `manifest.sha256` entries were read and matched the corresponding `.astro/design-input` provenance. The archives were extracted only into private scratch directories for verification. |
| Fresh private bundle replay | Both cited preview archives were extracted into new `/tmp` scratch directories and verified with HHP-Lab `hhplab 0.1` under Python 3.12.3. Each returned `integrity: pass`, `reproducibility: pass`, `differences: []`, `errors: []`, and exit code 0. The verifier reported no unavailable artifacts. |

The read-only plan command used shell variables for local checkout and preview
locations:

```sh
HF_PUBLISH="$HOME/Source/HF-Publish"
PREVIEW="$HOME/HHP-Output/release-r2-hf-site-preview.JyE4yD"
python3 "$HF_PUBLISH/release_workflow.py" plan \
  --findings-dir "$PREVIEW/credited-site-findings" \
  --evidence-dir "$PREVIEW/site/public/evidence" \
  --json
```

The exact-bundle replay used the declared HHP-Lab command:
`hhplab results verify <bundle> --json`. It validates the bundled result and
recipe against each bundle's manifest. It does not rebuild the upstream
prepared inputs from raw sources. To repeat the private bundle check, set
`PREVIEW` to the credited-preview directory and `HHP_LAB` to an installed
HHP-Lab virtualenv, then run:

```sh
PREVIEW="$HOME/HHP-Output/release-r2-hf-site-preview.JyE4yD"
HHP_LAB="$HOME/Source/HHP-Lab/.venv/bin/hhplab"
scratch="$(mktemp -d)"
for slug in shelter-beds-same-year shelter-beds-one-year-lag; do
  mkdir "$scratch/$slug"
  tar -xzf "$PREVIEW/download-check/$slug/bundle.tar.gz" \
    -C "$scratch/$slug" --strip-components=1
  "$HHP_LAB" results verify "$scratch/$slug" --json
done
```

For publication-recipe replay, the study record gives
`studies/finding-recipes/build_bundles.py` with the frozen release package and
a fresh output directory. This review did not run that source reconstruction.
The private scratch paths and verifier output were kept out of the repository.

## Withholding decisions and limits

- **Hold `shelter-beds-same-year` explicitly** from public release and
  source-level reproducibility claims. Its credited-preview archive passed
  bundle verification, but it has a different identity from the original
  release-r2 primary bundle and no source reconstruction was run here.
- **Hold `shelter-beds-one-year-lag` explicitly** from public release and
  source-level reproducibility claims for the same reasons. The two-package
  preview does not cover the separate after-rise finding in the original
  three-finding Tailnet design input.
- Do not describe the same-year release as preregistered. Its estimate and
  interval were known before the later verification lock.
- Keep the local preview URLs and archives private. They are not stable public
  evidence links, and the current HF-Publish plan remains blocked.
- Do not infer source-level reproducibility from bundle-level integrity or
  replay. The study record lists unresolved source acquisition, geography,
  permissions, and restricted-input review issues that require upstream
  resolution.
- This review did not alter either adjacent repository, the preview, evidence
  archives, or tracker state. Upstream regeneration and the next HF-Publish
  plan remain outstanding.

## December 23 HF-Publish candidate

The December 23 plan covers only `shelter-beds-same-year`. It omits the
one-year-lag package, evidence archive and verification.

The December 23 editorial review leads with 408 increases across 94 metros.
The replayed model covers 902 signed annual changes across 98 metro areas.
Its CR1 estimate is 1.53, standard error 1.28, with 95% interval
[−1.01, 4.07] people counted as unsheltered per 100 additional year-round
beds. This matches the older release-r2 same-year CR1 sample and result. The
older one-year-lag finding remains a separate 680-observation, 92-area result
(−0.4534 with 95% interval [−4.7525, 3.8458]).

### Fresh offline checks

Fresh offline verification (`hhplab results verify <extracted-bundle> --json`)
of the candidate bundle and both credited-preview bundles with Python
3.12.3 and HHP-Lab `hhplab 0.1` returned integrity and
reproducibility `pass`, zero differences, zero errors, and no unavailable
artifacts. This verifies the supplied bundles. Original release-r2 primary
archives were unavailable and source inputs were not reconstructed.

The candidate's `same-year-comparisons.csv` distinguishes estimates on the
same underlying records. For all 902 signed changes across 98 areas, CR1 is
1.5298 with 95% interval [−1.0061, 4.0657], while WCR is 1.5298 with interval
[−12.7942, 4.1850]. For the 408 increases-only comparisons across 94 areas,
WCR is 1.0045 with interval [−13.1579, 13.8142]. The review checked these
comparison rows against the draft. Independent replay of the WCR analysis
behind the headline remains outstanding.

Using the exact `plan.sources` paths, HF-Publish `verify_plan` and
`verify_sources_still_match` both passed. All 26 finding files and all four
evidence files match the saved plan. The saved plan still has five local URL
release blockers.

### Decision

**As of December 23, 2026,** keep `shelter-beds-same-year` and
`shelter-beds-one-year-lag` explicitly withheld. Candidate bundle replay and
plan-source checks pass, but local URL blockers remain, source reconstruction
was not performed, and the candidate omits the lag finding. Neither finding
is cleared for public release.

## December 26 follow-up

The [inventory reassessment](public-evidence.md#december-26-reassessment)
confirmed the retained bytes for both preview trees and the December 23
candidate. The historical replay results apply only to those bytes.
Regenerated packages need fresh verification. Missing use decisions and
credits still block public distribution, and independent reconstruction
from source inputs remains outstanding.
