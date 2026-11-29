# HHP-Lab Findings Site

Static Astro site scaffold for publishing HHP-Lab findings. Output is plain files in `dist/`.

## Requirements

- Node.js `26.13.1` (pinned in `.nvmrc`)
- pnpm `12.23.0` (pinned in `package.json`)

Install dependencies with `pnpm install --frozen-lockfile`.

## Commands

- `pnpm dev` selects real packages when `content/findings/*/index.md` exists; otherwise it uses fixtures.
- `pnpm dev -- --source=content` and `pnpm dev -- --source=fixtures` select a source explicitly.
- `pnpm check` checks the content source by default; choose fixtures with `pnpm check -- --source=fixtures`.
- `pnpm build` runs the package verification hook, asset sync hook, Astro build, then Pagefind. It defaults to `content` and never falls back to fixtures.
- `FINDINGS_SOURCE=fixtures pnpm build` produces the fixture build. The same environment variable works with `dev` and `check`.
- `pnpm preview` serves the generated `dist/` output locally.

The scaffold builds the site shell. Bead `.6` adds package verification and asset staging. Until then, builds require an empty `public/findings` directory or no such directory.
