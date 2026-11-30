# Fixture preview hosting

Phase 1 previews use Cloudflare Pages Direct Upload from the `Fixture preview`
GitHub Actions workflow. The workflow runs only for pull requests from this
repository, sets `FINDINGS_SOURCE=fixtures`, and deploys under a
`preview-pr-*` branch name. It has no production deployment job. Do not
connect this repository to Pages Git integration: that integration can deploy
the production branch automatically. Create a Pages project for Direct Upload
and keep production deployment disabled until Phase 2 review and setup.

To enable previews, configure the `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_API_TOKEN` repository secrets, and the
`CLOUDFLARE_PAGES_PROJECT` repository variable. The token needs Cloudflare
Pages Edit permission. Restrict it to the account that owns the preview
project. The current repository origin points to an unrelated agentenv
repository, and no Pages project or domain is established; these steps require
the correct repository and Cloudflare account to be connected.

The output directory is `dist/`; the build uses `pnpm build` and the committed
pnpm lockfile. The workflow supplies the branch alias as `PUBLIC_SITE_ORIGIN`
so the preview's feed and sitemap use its own URLs. A local build defaults to
`http://localhost:4321` for absolute URLs.

Every static response gets the CSP and privacy/security headers
from `public/_headers`. Cloudflare Pages applies all matching rules: headers
are inherited across matches, and duplicate names are joined with commas. Keep
the CSP in the single `/*` rule. The CSV rule adds `Content-Type` and
`Content-Disposition: inline`, so CSV responses remain typed as
`text/csv; charset=utf-8` alongside the site-wide `nosniff` policy.

The CSP allows same-origin scripts, styles, workers and assets, plus data URLs
for images; it allows no third-party hosts. Pagefind requires
`'wasm-unsafe-eval'` to compile its WebAssembly search index and a same-origin
worker source. The policy does not allow ordinary `eval()` or inline execution.
See [Pagefind hosting requirements](https://pagefind.app/docs/hosting/).

Astro processes the layout's `<style>`
block and imported site stylesheet. Astro's production default may inline
small CSS chunks (below 4 KiB), so the preview workflow scans built HTML and
refuses a deploy if it finds a `<style>` tag, a `style` attribute, or an
inline executable script or event handler. External script tags are recognized
by their `src` attribute regardless of attribute order. Non-executable data
blocks such as JSON-LD are not treated as inline scripts. The Astro build
keeps stylesheets external with `build.inlineStylesheets: 'never'` and keeps
scripts external with Vite's `build.assetsInlineLimit: 0`. If hashes are used,
hash the exact emitted inline content.

All preview output is non-indexable: `robots.txt` disallows crawling and the
response includes `X-Robots-Tag: noindex, nofollow`. The same guard applies to
every deployment from this configuration, including fixtures. Production
indexing must be a deliberate Phase 2 change after publisher compatibility,
editorial and domain review. Add HSTS only after the custom domain and HTTPS
configuration are settled. Keep fixtures out of any production deployment.

To verify a deployed preview, inspect the response headers for an HTML page
and a fixture CSV. Confirm the CSP and other site-wide values, CSV content type,
and that browser network inspection shows no third-party requests, cookies or
tracking. Local configuration can be checked before Cloudflare access exists;
the actual remote preview and its headers cannot be verified until the correct
repository, project, and credentials are established.
