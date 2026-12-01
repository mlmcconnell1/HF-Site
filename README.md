# HHP-Lab Findings Site

Static research findings site for HHP-Lab. Astro renders the published packages, and Pagefind builds a same-origin search index. The site and its assets are generated in `dist/`.

## Requirements

- Node.js `26.13.1` (pinned in `.nvmrc`)
- pnpm `12.23.0` (pinned in `package.json`)

Install dependencies with `pnpm install --frozen-lockfile`.

## Local publication handoff

Use `~/HHP-Output/site-findings` as the destination for HHP-Lab's publication packages. Each slug directory holds its `index.md`, `provenance.json`, and any public figures and CSVs. HHP-Lab writes `findings-index.json` alongside the slug directories.

Run your usual `hhplab results publish` command from HHP-Lab with `--dest "$HOME/HHP-Output/site-findings"`. After publishing or updating the packages, regenerate the index from that same destination.

```sh
cd "$HOME/Source/HHP-Lab"
.venv/bin/hhplab results publish-index --dest "$HOME/HHP-Output/site-findings"

cd "$HOME/Source/homelessness-facts"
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
