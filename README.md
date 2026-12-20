# HHP-Lab Findings Site

Static research findings site for HHP-Lab. Astro renders the published packages, and Pagefind builds a same-origin search index. The site and its assets are generated in `dist/`.

## How we make decisions

We help the public evaluate claims about homelessness. Start with questions
people ask, explain what the evidence supports and make it easy to check our
work. Give inconvenient and inconclusive findings equal standing. Aim to
open each finding with [The bottom line](docs/site-direction.md#the-bottom-line),
including what the evidence can tell us about size even when direction is unclear.

- [Editorial and design charter](docs/site-direction.md) covers our audience,
  topic map, visual direction, press needs and independent review by people
  and AI agents. Use it when reviewing changes to content or design.
- [Public evidence plan](docs/public-evidence.md) covers the proposed Zenodo
  archive, data rights, release blockers and checks outside the Tailnet.
- [Site specification](docs/findings-site-spec.md) and [publication contract](docs/results-publication-spec.md)
  define technical behavior and package semantics.

Track open work in Beads. Record changes to these decisions and the reasons
for them in Git alongside the work they affect.

## Two local previews and one public site

HF-Site owns one renderer and the production upload. The content lifecycle
is defined in `~/Source/HF-Publish/RELEASE-WORKFLOW.md`.

| Local role | Default address | Input and purpose |
| --- | --- | --- |
| Research | `http://127.0.0.1:4321/` | HF-Analysis supplies selected candidates and alternatives for study review. Show a persistent draft label. |
| Publication | `http://127.0.0.1:4322/` | HF-Publish supplies the complete proposed site for editorial review, then the frozen snapshot for production review. |

The publication preview includes previous findings, replacements, search
and evidence links. Send study edits to HF-Analysis, final wording to
HF-Publish staging and layout changes here. Review the frozen production
build before authorizing the exact upload. A successful deployment and
live checks supply the receipt for HF-Publish to update `current.json`.

Start each role with its explicit, completed input directory. Each command
builds in a separate state tree under `~/HHP-Output/HF-Site-previews/` and
serves only on loopback. Set `HF_SITE_PREVIEW_STATE` to choose another state
root. A failed refresh leaves that role's last successful preview in place.

```sh
export PATH="$HOME/.local/share/hf-site/bin:$PATH"
node scripts/isolated-preview.mjs research "$HOME/HHP-Output/research-preview/current"
node scripts/isolated-preview.mjs publication "$PLAN_JSON"
```

Run the commands in separate terminals. Research input must be an HF-Analysis
preview snapshot with `collection.json` and `site-findings/`. Publication
input can be the complete HF-Publish plan file saved with `--plan-out`
(set `PLAN_JSON` to its path) or the promoted release directory containing
`release-manifest.json`, `site-findings/` and `evidence/`. Regenerate the
plan after staging wording changes. The server checks for a new plan,
collection or release manifest each second. A successful build replaces
the active version. On failure the terminal reports the retained version
and the reason. Fix the inputs and generate a new marker to retry.
Local review grants no upload authority. The Cloudflare preview Worker is
an external deployment.

The HF-Analysis research marker can also identify a retracted finding with
an empty evidence list, empty URL list and a pinned prior provenance digest.
Its page and index must agree on the withdrawal. The package contains only
the notice and its provenance. The offline `HF-Publish/rehearse.py` exercise
uses `tests/rehearse-handoff.mjs` to check both roles, build from a verified
frozen release and simulate receipts. Its outputs stay in a new local
fixture directory. It never calls Wrangler or verifies a live Worker.

See [preview isolation and production review](docs/findings-site-spec.md#preview-isolation-and-production-review)
for the implementation requirements and tracking issues.

## Local design and archive trials

- [Compare the original designs and the voter-focused revision](docs/topic-map.md#review-the-prototypes) with
  `pnpm concepts`. Open `http://127.0.0.1:4360/` for the selected study
  cards or `/compare/` for earlier versions. This requires the matching
  local shelter study handoff. The Astro homepage shares the artwork and
  uses publication text. Trial copy and inputs stay outside the public build.
- [Run the synthetic Zenodo pilot](docs/zenodo-pilot.md) to test version
  retrieval and filename handling without uploading research material.

## Requirements

- Node.js `26.13.1` (pinned in `.nvmrc`)
- pnpm `12.23.0` (pinned in `package.json`)

Install dependencies with `pnpm install --frozen-lockfile`.

## Review locally and deploy to Cloudflare Workers

To include **Localities** and the interactive maps, set `HF_SITE_ATLAS_DIR`
to the absolute path of the prepared `hf-site-atlas` directory when
building. See the [atlas handoff](docs/study-area-atlas-handoff.md).

Run `pnpm exec playwright install chromium` once. Then run `pnpm workers:review`
to check, build and serve the site on loopback (normally http://127.0.0.1:4321).
This works without a Cloudflare account. It uses the same source selection as
`pnpm dev`. To review an external publication, set `FINDINGS_DIR` as below.
Use `pnpm dev` for live editing and repeat the review after making changes.

For SSH access, forward the preview port from your browser machine with
`ssh -L 4321:127.0.0.1:4321 user@development-host`. Match the remote port to
the one Astro prints. For uploads, use the Wrangler login of the user running
the review. Confirm the selected account owns `hhp-lab.workers.dev`.

For direct Tailnet access, stop the review server after checks pass and run
`pnpm preview --host "$(tailscale ip -4)"` on a connected development machine.
Open the printed HTTP address from an authorized peer. This serves the same
`dist/` until you stop the process. Anyone who can reach that address may
read the preview. Keep sensitive drafts on loopback.

```sh
# Only needed when signing in
pnpm dlx --allow-build=esbuild,workerd wrangler@4.169.1 login --device
pnpm dlx --allow-build=esbuild,workerd wrangler@4.169.1 whoami
```

1. Run `pnpm workers:review` and inspect the local site. Check the findings,
   search and downloads. Stop the server with Ctrl+C.
2. Run `pnpm workers:dry-run` for a Wrangler packaging check without publishing.
3. Run `pnpm workers:deploy` to publish the reviewed build to
   `https://hf-site-preview.hhp-lab.workers.dev`. Treat this URL as public.
   Only use material cleared for sharing. Check the deployed headers using
   the [hosting guide](docs/fixture-preview-hosting.md), since Astro preview
   does not apply Cloudflare's `_headers` rules.

The review runs type, package, source, link, CSP and localhost response checks.
Fixture builds also run the Playwright browser and accessibility suite.
Deployment compares the Worker name,
origin, target and SHA-256 fingerprint with the review in `.astro/`. It uploads
a verified copy under `.astro/workers-upload-*` without rebuilding. These copies
remain local. Only the built files are uploaded. A Git push is separate.

### Production

Before publishing real material on **either** Worker, complete the
[public evidence checks](docs/public-evidence.md#release-procedure-to-implement-and-verify).
Use the approved HF-Publish snapshot's `site-findings/` as `FINDINGS_DIR`.
Local review and Wrangler dry runs do not verify external release readiness.

After the [Phase 2 review](docs/findings-site-spec.md#18-phasing), review
the production build on `main`. Its URLs use `https://hf-site.hhp-lab.workers.dev`.

```sh
FINDINGS_DIR="${RELEASE_DIR:?Set RELEASE_DIR to the approved release directory}/site-findings" pnpm workers:review production
# Inspect the site, then stop the server with Ctrl+C.
pnpm workers:dry-run production
pnpm workers:production
```

Production requires nonempty real content. A preview cannot be promoted by
accident. Both targets retain the current noindex policy. Review indexing
separately before launch. Pull requests run checks without publishing.

## Local publication handoff

For a single local candidate, the example below uses `~/HHP-Output/site-findings`.
Use a fresh destination for each version. Each slug directory holds its
`index.md`, `provenance.json`, and any public figures and CSVs. HHP-Lab
writes `findings-index.json` alongside the slug directories. For publication
review select HF-Publish's complete collection instead. The sibling evidence
archive requires separate hosting at the reviewed URLs.

Run your usual `hhplab results publish` command from HHP-Lab with `--dest "$HOME/HHP-Output/site-findings"`. After publishing or updating the packages, regenerate the index from that same destination.

```sh
cd "$HOME/Source/HHP-Lab"
.venv/bin/hhplab results publish-index --dest "$HOME/HHP-Output/site-findings"

cd "$HOME/Source/HF-Site"
FINDINGS_DIR="$HOME/HHP-Output/site-findings" pnpm build
pnpm preview
```

`FINDINGS_DIR` takes an absolute path to the publication directory. The build reads a verified snapshot of that directory, so the pages, index, and served evidence come from the same input. Rebuild after each new handoff to refresh the local preview.

## Commands

- `pnpm dev` selects real packages when `content/findings/*/index.md` exists; otherwise it uses fixtures.
- `pnpm dev -- --source=content` and `pnpm dev -- --source=fixtures` select a source explicitly.
- `pnpm check` checks the content source by default; choose fixtures with `pnpm check -- --source=fixtures`.
- `pnpm build` verifies packages, builds the Astro pages, stages verified evidence files, and runs Pagefind. It defaults to `content` and renders an empty collection when no public packages are available.
- `FINDINGS_SOURCE=fixtures pnpm build` produces the fixture build. The same environment variable works with `dev` and `check`.
- `pnpm preview` serves the generated `dist/` output locally.

For a local review of synthetic material, build with `FINDINGS_SOURCE=fixtures pnpm build`, then run `pnpm preview`. The built preview includes the staged figures and the search index.

Run `pnpm test:negative` to check invalid packages and publication changes. After building the fixtures, run `pnpm exec playwright install chromium` and `pnpm test:ci` for the browser and accessibility checks.

See the [fixture catalog](fixtures/README.md) for the cases covered and the [hosting guide](docs/fixture-preview-hosting.md) for the pull request preview configuration.
