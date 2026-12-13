# Fixture preview hosting

Cloudflare Workers serves the static files. The pull request workflow builds
fixtures, checks the CSP and runs Wrangler with `--dry-run`. It needs no
deployment credentials. Keep automatic Git deployment disabled.

Follow the [local review workflow](../README.md#review-locally-and-deploy-to-cloudflare-workers).
Use `FINDINGS_SOURCE=fixtures pnpm workers:review` for synthetic findings.
The review sets `PUBLIC_SITE_ORIGIN` for the feed and sitemap.
Running `pnpm workers:deploy` replaces the shared public preview at
`https://hf-site-preview.hhp-lab.workers.dev`. The separate production
Worker is reserved for reviewed real content after Phase 2 checks.

Every static response gets the CSP and privacy/security headers
from `public/_headers`. Workers Static Assets applies all matching rules: headers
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
tracking. To test the headers before uploading, run `pnpm workers:dry-run`
and use the generated snapshot's `wrangler.json` with `wrangler dev --local --config`.
