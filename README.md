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

See `~/Source/HF-Publish/RELEASE-WORKFLOW.md` under **Serving and sharing
previews** for inputs, startup commands and remote review. Keep the procedure
there. The [site specification](docs/findings-site-spec.md#preview-isolation-and-production-review)
covers isolation requirements.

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

Follow **HF-Site review** in `~/Source/HF-Publish/RELEASE-WORKFLOW.md`.
See the [atlas handoff](docs/study-area-atlas-handoff.md) for optional
Localities assets and the [hosting guide](docs/fixture-preview-hosting.md)
for Cloudflare headers.

## Local publication handoff

See **From question to research preview** and **Editorial staging and
release** in `~/Source/HF-Publish/RELEASE-WORKFLOW.md`. The [package
contract](docs/results-publication-spec.md) defines accepted inputs.

The isolated research preview uses the exact download URLs in the
HF-Analysis collection, including version identifiers and query strings.
Each candidate must map its bundle and narrative downloads to its own
verified evidence files. An accompanying `evidence-map.json` must agree
with the collection. The preview serves those files locally and rewrites
the HTML links and discovery JSON bundle URLs without contacting the
archive. Public download verification remains a separate release check.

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
