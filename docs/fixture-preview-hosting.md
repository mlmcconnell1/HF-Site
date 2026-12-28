# Fixture preview hosting

## Observed implementation status (2026-12-28)

The selected target is Cloudflare Workers Static Assets. The configured preview
origin is `https://hf-site-preview.hhp-lab.workers.dev`. The Git remote
points to [mlmcconnell1/HF-Site](https://github.com/mlmcconnell1/HF-Site). The
`Fixture preview` GitHub Actions workflow runs on pull requests, builds with
`FINDINGS_SOURCE=fixtures`, checks inline CSP compatibility, and invokes
Wrangler with `deploy --dry-run`. It does not publish a hosted PR preview.
Automatic Git deployment is not configured here. `workers:deploy` is a separate
explicit local command and is not run by that workflow.

The first [public fixture preview](https://hf-site-preview.hhp-lab.workers.dev/)
went live on December 26. The account owned the configured subdomain but
had no preview Worker (API error 10007). Creating `hf-site-preview` with the
reviewed fixtures resolved the HTTP 404 responses with Cloudflare error 1042.

| Deployment record | Value |
| --- | --- |
| Site revision | `a5a5fe3` |
| Worker version | `afb475f1-e5f3-4672-815e-0782473934cc` |
| Reviewed artifact SHA-256 | `78a676a70995f415347c3904fc01d638c39584bb8c41b2e54352a48e82553505` |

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

## Hosted verification on December 28

Initial checks during deployment returned a mixture of responses, including
404s for new Pagefind assets. Search failed briefly. Two subsequent complete
checks matched all 170 served files byte for byte against the retained build,
including the custom 404 response. The five global headers matched on every
response. The finding data CSVs had the expected content type and inline
disposition. All 13 browser tests passed locally and on the hosted preview.

Chromium visited 32 routes at 360 px with JavaScript and at 1280 px without
JavaScript. Every route displayed the fixture notice and fit the viewport.
All 323 requests during navigation and search stayed on the preview origin.
We observed no cookies or page errors. The browse and detail verdicts
matched all 11 fixtures. Keyboard navigation reached the sample finding,
its plotted data and citation were available, and print output retained
the verdict, figure, research details and citation. The retraction showed
its history without withdrawn data.

Mobile Lighthouse 13.9.1 on [the sample finding](https://hf-site-preview.hhp-lab.workers.dev/findings/fixture-supports/)
scored 96 for performance and 100 for accessibility, with 12,910 bytes
transferred including the figure. The homepage, browse, guide, finding and
retraction pages now share the navy masthead, gold house logo and navigation.
The regression test checks these styles at 360 and 1366 pixels and checks
that the footer description fits within two lines at 800 pixels.

Before Phase 2, verify publisher-generated fixtures and the first real
packages end to end, obtain editorial sign-off, and review the custom
domain, production metadata and indexing policy. Production deployment
requires its own reviewed build and authorization.
