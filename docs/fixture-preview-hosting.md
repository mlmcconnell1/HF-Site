# Fixture preview hosting

## Observed implementation status (2026-12-26)

The selected target is Cloudflare Workers Static Assets. The configured preview
origin is `https://hf-site-preview.hhp-lab.workers.dev`. The Git remote
points to [mlmcconnell1/HF-Site](https://github.com/mlmcconnell1/HF-Site). The
`Fixture preview` GitHub Actions workflow runs on pull requests, builds with
`FINDINGS_SOURCE=fixtures`, checks inline CSP compatibility, and invokes
Wrangler with `deploy --dry-run`. It does not publish a hosted PR preview.
Automatic Git deployment is not configured here. `workers:deploy` is a separate
explicit local command and is not run by that workflow.

On 2026-12-26, anonymous GET requests to `/`, `/findings-index.json`,
`/findings/fixture-supports/`, and
`/findings/fixture-supports/data/fixture-supports-fit.csv` at the configured
origin each returned HTTP 404 with Cloudflare error 1042. No cause was
established. The [December 25 fixture workflow](https://github.com/mlmcconnell1/HF-Site/actions/runs/51862907234)
passed its Wrangler dry run. Hosted verification remains blocked until
the preview serves the reviewed fixtures at the intended origin.

Follow **HF-Site review** in `~/Source/HF-Publish/RELEASE-WORKFLOW.md`.
Use `FINDINGS_SOURCE=fixtures pnpm workers:review` for synthetic findings.
The review sets `PUBLIC_SITE_ORIGIN` for the feed and sitemap.
The separate production Worker is reserved for reviewed real content after Phase 2 checks.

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

Local Wrangler 4.169.1 emulation of the fixture build at `1283f10` returned
HTTP 200 for the HTML root and the CSV. Both responses carried all five
global headers. The CSV also had the expected type and inline disposition.
Chromium visited the homepage, findings list and all 11 findings. All 74
requests stayed on the local origin. We observed no cookies or page errors.

Repeat these checks anonymously on the hosted preview before starting
the hosted review in `rez.16`. Confirm the fixture index and response
bytes match the reviewed build, then check for tracking and third-party
requests during navigation and search.
