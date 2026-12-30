# Target spec: HHP-Lab public findings site

Revision: 3
Status: target specification for implementation
Depends on: `docs/results-publication-spec.md` (rev 3), the publication package contract
Repository: `mlmcconnell1/HF-Site`

---

## 0. How to read this document

- **Goal.** Help voting-age readers evaluate public claims about homelessness.
  Serve journalists and officials with qualified, citable findings and give
  readers and independent agents a path to verify each claim. See the
  [editorial and design charter](site-direction.md) for the topic map,
  visual direction and reader tests. The redesign is planned work.
- **The site is a renderer.** All result content (verdicts, numbers, figures,
  provenance) arrives as publication packages written by
  `hhplab results publish`. The site never computes, rounds, rewords or
  re-derives a result. If something on a page looks wrong, the fix belongs in
  HHP-Lab or the publication source, not in the site.
- **The publication spec wins.** This spec references it by section ("PS §4.4").
  Where the two disagree on package contents or meaning, the publication spec
  is right and this spec gets corrected.
- **Stack.** Astro (static output) with TypeScript, Pagefind for search,
  static hosting with preview deploys. Rationale is in the design discussion.
  This spec doesn't revisit it.

## 1. Design principles

1. **Static, no runtime services.** The build output is plain files. There
   are no server functions, databases, form backends, or third-party scripts.
2. **Works without JavaScript.** Every page, including the full findings
   index, is complete and readable with JavaScript off. JS only adds
   filtering, search and expand/collapse.
3. **Negative results get equal billing.** No layout, sort order, color or
   default filter may favor positive verdicts. "Ruled out" and "inconclusive"
   findings appear in the same lists, at the same size, with the same
   prominence.
4. **Fail the build, not the reader.** A package that doesn't match the
   contract, fails its checksums, or links to something missing fails the
   build. Nothing half-valid gets deployed.
5. **Plain language first, evidence one click away.** Each page leads with
   the question and the answer. The research details are always present,
   and collapsed by default.
6. **Permanent URLs.** A finding's URL is `/findings/<slug>/` forever,
   including after supersession or retraction.

## 2. Stack and tooling

| Concern | Choice |
| --- | --- |
| Framework | Astro, current major (5.x or later), `output: 'static'` |
| Language | TypeScript, `astro/tsconfigs/strict` |
| Content | Content collections with the `glob()` loader and an `astro/zod` schema |
| Interactive pieces | Plain TS or Astro `<script>` modules. No UI framework unless a later need justifies one. |
| Search | Pagefind, run after `astro build` over `dist/` |
| Markdown safety | `rehype-sanitize` with a strict allowlist (§9) |
| Package manager | pnpm, lockfile committed |
| Node | Current LTS, pinned in `.nvmrc` and CI |
| Hosting | Cloudflare Workers Static Assets with local review and manual deployment |
| CI | GitHub Actions |

Pin all dependency versions through the lockfile. Use Renovate or Dependabot
for weekly batched updates. A dependency update has to pass the full CI
suite (§14) like any other change.

## 3. Repository layout

```text
HF-Site/
  content/
    findings/                 # `publish` destination and collection base
      <slug>/                  # publication packages
        index.md
        figures/*.svg
        data/*.csv
        provenance.json
      findings-index.json     # written by `hhplab results publish-index`
  fixtures/findings/<slug>/   # synthetic packages for dev and CI (§16)
  src/
    content.config.ts         # collection + zod schema (§4)
    lib/
      verdicts.ts             # verdict vocabulary and default wording (§6.2)
      package.ts              # package loading, checksum verification (§8)
      sanitize.ts             # rehype-sanitize schema (§9)
    components/               # §6
    layouts/
      Base.astro
      Finding.astro
    pages/                    # §5
    styles/
  scripts/
    sync-assets.mjs           # stages verified assets into dist/ (§8)
    verify-packages.mjs       # contract + checksum checks, also run standalone
  editorial/                  # hand-written site pages (§17)
  public/
    _headers                  # security headers (§13)
    robots.txt
  .github/
    workflows/ci.yml
    PULL_REQUEST_TEMPLATE/content.md
```

`content/` is written only by `hhplab results publish` and `publish-index`.
No one edits files there by hand. CI enforces this (§14.6).

## 4. Content contract

Format-1 examples, the tombstone projection, source-evidence shape, index
structure and provisional fixture conventions are maintained in
[`site-publication-fixtures.md`](site-publication-fixtures.md). Where this
document's earlier summaries differ, PS and that concrete package contract
govern.

### Preview isolation and production review

The [two local previews](../README.md#two-local-previews-and-one-public-site)
share routes, package validation, components and search behavior. These
requirements extend the current single-collection build.

- Research uses HF-Analysis's selected candidate collection on loopback
  4321. Show a draft indicator on every page. Keep incomplete material
  clearly identified and private. Refresh from a validated generation.
- Publication uses the full HF-Publish staged collection on loopback 4322.
  Switch this role to the frozen release for production review. Keep review
  controls outside the production artifact. Confirm membership and evidence
  against the complete manifest. Never merge arbitrary draft directories
  during the site build.
- Give each role isolated input snapshots, build output, caches, indexes,
  evidence mappings and review metadata. Reject missing or inconsistent
  sources and occupied ports explicitly. Never fall back to fixtures in
  either role. A failed refresh must preserve the last successful view and
  report its version and the failure.
- Only a complete frozen release can enter real production review.
  Bind its identity, manifest digest, site revision, target, origin and
  artifact fingerprint to the review. Recheck public evidence and require
  deployment authorization. Upload exactly those bytes. Preserve the
  reviewed artifact for rollback. Report successful live checks and the
  Worker version to HF-Publish. Never advance the deployment record on
  failure. Treat a public preview Worker as an external upload.

Track isolated serving in `homelessness-facts-previews-zmo`, production
verification in `homelessness-facts-deployment-kv4` and the synthetic
cross-repository rehearsal in `homelessness-facts-rehearsal-luw`.

### 4.1 Collection

One collection, `findings`, loaded with
`glob({ pattern: '*/index.md', base: './content/findings' })`. The entry id
must equal the directory name, which must equal the frontmatter `slug`.

An explicit `FINDINGS_DIR` sets the content-mode source to an absolute path
such as `~/HHP-Output/site-findings`. HHP-Lab writes the public packages and
index there. The local build verifies and snapshots them before Astro renders.
See the [local publication handoff](../README.md#local-publication-handoff).

When `FINDINGS_SOURCE=fixtures` is set, the loader base is
`./fixtures/findings`. Local dev uses fixtures by default until a handoff
directory is configured or real packages are available in the checkout.

### 4.2 Schema

`src/content.config.ts` defines a zod schema that mirrors PS §4.4 field for
field:

- **Closed enums** for `headline_verdict`, `base_verdict` (the public verdict
  vocabulary from PS §3.1–3.3, plus `mixed` for headline only), `status`,
  `robustness_status`, `provenance_tier`, `reproducibility`, and the four run
  status fields.
- `publication_format_version` is `z.literal(1)`. A new package format
  version is a deliberate site change, never a silent pass-through.
- **Cross-field rules,** as zod refinements:
  - `superseded_by` is required when and only when `status: superseded`.
  - `retraction_note` is required for `retracted`.
  - Retracted entries may have a null verdict and no figures.
  - `compatible_with` is present for inconclusive findings.
  - `history` is non-empty and ordered by `published_at`.
- Unknown top-level keys fail validation (`.strict()`). A field added by a
  newer `publish` must be added here on purpose.

Keep the schema in one file with a comment pointing at the PS section for
each block. The schema is the site's copy of the contract. Drift from PS
§4.4 is a bug in this file.

For an inconclusive finding, `compatible_with: []` is ambiguous: it can mean
that declared reference values exist but none are compatible, or that no
reference values were declared. Preserve the corresponding publisher-supplied
sentence from the body verbatim. Do not infer which state applies from the
empty list; see the two fixture cases in `site-publication-fixtures.md` and
upstream bead `coclab-results-publication-qwqse.10`.

The current format-1 producer does not emit the source `primary_finding` ID
into frontmatter. Until upstream bead `coclab-results-publication-qwqse.10`
resolves this, fixture packages put the primary finding first and fixture
rendering uses that convention only. Format-1 production packages are not
accepted on the basis of guessed primary status. Because `.strict()` rejects
new keys, any producer change must state its format/version compatibility
decision and update this schema together. This site accepts only the declared
`publication_format_version: 1` schema; it has no implicit compatibility
fallback for extra keys or a later version. If the primary ID or body
structure is added incompatibly, upstream must bump the package format and
the site must deliberately add that version, or coordinate a documented
format-1 schema update for all strict consumers before accepting it. The
fixture convention does not authorize a new frontmatter field.

### 4.3 Graph checks (build-time, after loading)

- Every `superseded_by` resolves to an existing entry, there are no cycles,
  and the target isn't the entry itself.
- `findings-index.json` lists exactly the set of entries in the collection,
  and its verdict and status values match each entry's frontmatter.
- Every figure and CSV referenced from frontmatter or body exists in the
  package (§8).

Any failure stops the build with a message naming the slug and field.

## 5. Routes

| Route | Content |
| --- | --- |
| `/` | Up to six active study cards by latest history entry regardless of verdict, two reader guides when empty, and a narrow updates column showing the latest status of up to four records including replacements and retractions |
| `/findings/` | Full index with filters (§7) |
| `/press/` | Current public findings with links to qualified excerpts, dated citations, chart credits, reuse terms and contact instructions |
| `/findings/<slug>/` | Finding page (§6) |
| `/findings/<slug>/data/<file>.csv` and `/figures/<file>.svg` | Static package assets |
| `/findings/<slug>/provenance.json` | Static provenance sidecar |
| `/how-to-read/` | Editorial: verdicts, equivalence margins, pre-specification, robustness, reproducibility (§17) |
| `/glossary/` | Searchable plain-language definitions, stable term anchors and dated source references |
| `/localities/` | When the atlas is included, list augmented MSAs under every state named in the metro title and link directly to their verified maps under `/study-areas/` |
| `/sources/` | Data sources and public evidence from active/superseded packages' provenance (§17) |
| `/changes/` | Site-wide changelog generated from every entry's `history`, newest first, including verdict changes, supersessions and retractions |
| `/about/` | Editorial: who, why, independence, contact |
| `/request/` | Editorial: how to request a question (§17) |
| `/feed.xml` | Atom feed of publication events (one item per history entry) |
| `/sitemap-index.xml`, `/robots.txt`, `/404` | Standard |

Retracted findings keep their route and render the tombstone layout (§6.4).
No route is ever removed. If a route must change, add a permanent redirect in
`public/_redirects` and never delete it.

## 6. Finding page

### 6.1 Layout (follows PS §11)

1. Question (H1)
2. `VerdictBadge` and `headline_text`, then `LifecycleBanner` if superseded or
   retracted, then `ChangeNote` when the latest history entry has a non-empty
   change note and is less than 12 months old. PS §8 requires notes for both
   verdict and lifecycle changes; render the note for either kind.
3. `StatusStrip`: when diagnostics, robustness, reproducibility, execution,
   evaluation, distribution, or lock status needs attention, show the four
   run statuses, lock status and reproducibility near the headline. Keep any
   incomplete robustness caveat visible there. Put the structured status
   fields in `ResearchDetails` when the strip is absent. Preserve the
   publisher's full robustness statement in `How sure are we?`.
4. Narrative and generated body, rendered once as Markdown with the
   provenance-verified image handling in §9. The publisher's `How sure are
   we?` text and figure stay in their supplied body positions.
5. Limitations from frontmatter.
6. `ResearchDetails` (collapsed `<details>` around the publisher's
   `For researchers` AST section): the publisher-generated
   research Markdown, including its tables; links to the associated CSV
   artifacts, bundle link and hash, DOI, and link to `provenance.json`.
   Each structured status appears once.
7. `HistoryList`
8. `CiteThis`: a plain-text citation with title, site name, URL, published
    date, run id, and DOI if any. Keep the qualified excerpt and source
    selectable without JavaScript. Link from `/press/` to the current record.

The narrative body must contain the "What this doesn't mean" section (PS §11
item 6). The build warns, not fails, if no heading matches that text. The
format-1 body is currently one plain Markdown string combining researcher
prose and publisher-generated prose, tables, and images. Do not split it with
string matching or rebuild its tables from CSV. Use the fixture-only AST
heading convention in `site-publication-fixtures.md` until the publisher
emits a structured boundary.

### 6.2 Verdict vocabulary and wording

`src/lib/verdicts.ts` is the single place that maps each verdict value to:

- display label (short, for badges and filters)
- default sentence (PS §3.1 and §3.2 default page wording, copied exactly)
- icon (a distinct shape per verdict)
- design token for color

Rules:

- Render the verdict badge and its standard sentence separately from the
  authored `headline_text`. Every active or superseded package must provide an
  authored headline. Reject missing values and values that match a default
  verdict sentence. Never compose verdict wording anywhere else.
- Verdicts are never told apart by color alone. Each has a distinct icon and
  text label.
- The palette gives every verdict equal visual weight. No green-for-good,
  red-for-bad scheme: "points the other way" and "ruled out" are not failures.
  Use neutral, distinguishable hues that pass contrast checks.
- `mixed` gets its own badge, and the base verdict is shown beside it at
  smaller size (PS §3.3).

### 6.3 Components

| Component | Inputs | Notes |
| --- | --- | --- |
| `VerdictBadge` | verdict | §6.2 |
| `LifecycleBanner` | status, superseded_by, retraction_note | Links to the replacement, and shows the replacement's own current status |
| `StatusStrip` | four run statuses, lock status, reproducibility | Shows each structured status once; attention states receive emphasis. |
| `EstimateFigure` | finding ID, matching provenance artifact, SVG `<title>`/`<desc>` | Transform a verified generated Markdown image into `<figure><img alt=…>` with a `<figcaption>` and the declared CSV link. Keep the link to the cited finding so the renderer can identify the primary figure. |
| `VariantTable` | `findings[].variants` | Columns: check (plain description), result, agrees with main analysis. Unavailable checks show their reason. |
| `ResearchDetails` | publisher body AST + frontmatter + provenance | Renders the publisher-supplied research Markdown tables once. Provenance supplies explicit CSV download paths; do not parse CSVs to recreate displayed tables. |
| `HistoryList` | history | Dated list of releases, with verdict and change note per entry |
| `CiteThis` | frontmatter | §6.1 item 10 |

### 6.4 Superseded and retracted pages

- **Superseded:** the full page as last published, with a banner at the top
  linking to the replacement. The replacement page lists what it supersedes,
  derived from the collection.
- **Retracted:** the tombstone layout. It shows the question, a "Retracted"
  badge, the retraction note, the date, and the safe history. PS §8 and the
  producer schema project withdrawn history to dated status entries; earlier
  run IDs, digests, verdicts, lock status, and prior notes are removed. The
  current retraction entry may retain its `change_note`. There are no figures,
  numbers, data links, or bundle links, matching what the package contains.
  The page stays indexed by search with `status: retracted`; do not display a
  prior verdict because it is absent from the safe package.

The generated supersession sentence uses the producer's relative destination
`../<superseded_by>/`. Resolve this one link against the site collection, not
inside the current package: require its slug to equal frontmatter
`superseded_by`, require the target package to exist and pass graph checks,
then rewrite it to `/findings/<slug>/`. This exact validated rewrite is the
only generated cross-package relative-link exception. Do not relax general
relative-link containment or accept arbitrary `../` destinations.

## 7. Findings index (`/findings/`)

- Server-rendered list of every entry, with JS off. Each item shows the
  question, verdict badge, status, tags, geographies, and latest published
  date.
- **Default sort:** most recently published first. There is no "featured"
  or verdict-based ordering.
- **Counts by verdict** are shown at the top, in a fixed order that matches
  the vocabulary order in `verdicts.ts`. No verdict is visually emphasized.
  Retracted records have `headline_verdict: null`: include them in overall
  and lifecycle-status counts, but do not assign them to a verdict bucket.
- **Filters** (progressive enhancement): verdict, lifecycle status, tag, and
  provenance tier. Filters are links with query parameters
  (`?verdict=inconclusive&tag=shelter`), so a filtered view can be shared. With
  JS on, a small script filters the list in place. With JS off, filters link
  to pre-rendered static pages for each single verdict (`/findings/verdict/<v>/`)
  and each single status (`/findings/status/<s>/`). Multi-filter needs JS.
- **Superseded** entries are shown by default, with their banner. Retracted
  entries are shown by default with the retracted badge. Hiding either is a
  user choice, never the default.
- Data comes from the content collection. `findings-index.json` is used only
  for the consistency check in §4.3 and is copied to `/findings-index.json`
  for machine readers.

## 8. Package assets and integrity

- `scripts/verify-packages.mjs` verifies packages before Astro builds.
  `scripts/sync-assets.mjs` checks the packages and stages each package's
  `figures/`, `data/` and `provenance.json` in the fresh
  `dist/findings/<slug>/` after Astro generates the routes. Asset filenames
  and verified bytes are preserved. Keep `public/findings/` empty.
- **Checksums.** `provenance.json.asset_sha256` records SHA-256 digests for
  `index.md` and every figure/CSV asset (PS §4.5); it cannot hash itself.
  `verify-packages.mjs` recomputes each listed digest, checks that every
  required package asset is listed and present, and rejects unlisted assets.
  The provenance sidecar is validated against its strict schema. For a
  tombstone, the digest map contains only `index.md`.
- **SVG rules.** SVGs are served as files and shown through `<img>`, never
  inlined, so any markup inside them can't run in the page. The verify script
  still rejects any SVG containing `<script`, `on*=` attributes, `<foreignObject`,
  or `href`/`xlink:href` values that aren't same-document fragments (PS §5.3).
- CSV files are served as `text/csv` with `Content-Disposition: inline`.
- The site never modifies package files. Optimization or minification of
  package assets is not allowed, because it would break the checksums.

## 9. Markdown rendering and safety

- Narrative Markdown is rendered through Astro's Markdown pipeline with
  `rehype-sanitize`, using a schema in `src/lib/sanitize.ts`:
  - Allowed: headings, paragraphs, lists, emphasis, strong, links, block
    quotes, inline code, code blocks, tables, horizontal rules, footnotes.
  - Not allowed: raw HTML elements (stripped, and the build warns with the
    slug), arbitrary images, iframes, scripts, styles, and `id` attributes
    not generated by the heading slugger. For a generated image, the AST
    path must exactly match a figure in `provenance.artifacts[]`. Its
    `row_filter.finding_id` must name a cited finding, and `csv_path` must
    match a declared data artifact. Transform that node into the controlled
    figure component before rendering the remaining Markdown.
  - Fixture section boundaries use the exact reserved top-level headings
    specified in `site-publication-fixtures.md`. Parse actual Markdown AST
    headings, require one of each in order, and reject duplicate reserved
    headings. The production compatibility check must verify structured
    boundaries from upstream bead `coclab-results-publication-qwqse.10`.
  - Links: only `https:`, `http:`, `mailto:`, same-site absolute paths, and
    contained relative paths. Anything else is removed, and the build fails.
- External links get `rel="noopener noreferrer"` and a visually hidden
  "(external)" label.
- Editorial pages (§17) go through the same pipeline. They're trusted, but
  sharing one rendering path keeps behavior predictable.

## 10. Design, accessibility and readability

- **Accessibility:** WCAG 2.2 AA. Semantic landmarks, one H1 per page,
  visible focus, a skip link, `prefers-reduced-motion` respected, and all
  interactive pieces keyboard-operable. Expand/collapse uses native
  `<details>`/`<summary>`.
- **Reading level:** templates and editorial copy aim for plain language
  (about grade 9–10). Statistical terms get a short inline gloss on first
  use, linking to `/how-to-read/`.
- **Mobile first:** pages read well at 360 px wide. Wide tables scroll
  horizontally inside their own container. The page never scrolls sideways.
- **Typography:** one system font stack, or one self-hosted variable font.
  No font CDNs. Tabular numerals in tables.
- **Print stylesheet:** a finding prints with its verdict, figure,
  robustness table, limitations, research details expanded, and citation.
  Journalists print things.
- **Dark mode:** optional. If included, verdict colors must pass contrast in
  both themes.
- **No numbers in templates.** Templates show numbers only as they arrive in
  the package (frontmatter, CSV, rendered narrative). Formatting, rounding and
  unit conversion all happen in `publish`.

## 11. Search

- Run Pagefind after `astro build` over `dist/`.
- Index finding pages and editorial pages. Exclude the index and filter
  pages so results don't repeat.
- Pagefind filters, via `data-pagefind-filter`: `verdict`, `status`, `tag`,
  `tier`.
- Pagefind metadata, via `data-pagefind-meta`: question, verdict label,
  published date.
- Index `ResearchDetails` content at lower weight, so a search for "first
  difference" or a run id still finds the page.
- The search UI is on `/findings/` and in the header. With JS off, the
  header search links to `/findings/`.

## 12. Sharing, SEO and metadata

- Each finding page sets `<title>` to the question, a meta description
  combining the verdict label with the narrative's first sentence (taken from
  the rendered body, untruncated if short), canonical URL, and Open Graph and
  Twitter card tags.
- **Phase B:** a generated Open Graph image per finding, with question text
  and verdict badge, rendered at build time (for example with Satori). No
  numbers in the image, to avoid any drift from the page.
- JSON-LD: `ScholarlyArticle` (or `Article`) with headline, datePublished,
  dateModified (latest history entry), author, publisher, url, and
  `isBasedOn` pointing to the bundle URL or DOI. Retracted pages add
  `creativeWorkStatus: "Retracted"`.
- The sitemap includes all findings with `lastmod` from the latest history
  entry.

## 13. Security and privacy

`public/_headers` (Workers Static Assets syntax) sets, site-wide:

- `Content-Security-Policy: default-src 'self'; img-src 'self' data:;
  style-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self';
  object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'`.
  The WebAssembly allowance supports Pagefind's same-origin search worker.
  Serve Astro's scripts and styles as separate files or hash their exact
  inline bytes at build time. Review any CSP changes before deploying them.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` denying camera, microphone, geolocation, and
  `Strict-Transport-Security` once the custom domain is settled.

Privacy: no cookies, no third-party requests, no tracking pixels. Analytics
is optional. If used, it must be cookieless and aggregate (the host's built-in
analytics, or self-hosted Plausible-style), and named on `/about/`.

## 14. CI

`.github/workflows/ci.yml`, on every PR and on main:

1. Install with a frozen lockfile.
2. `astro check` (types and content schema).
3. `scripts/verify-packages.mjs` (§4.3, §8). It also runs against `fixtures/`.
4. `astro build` (with `FINDINGS_SOURCE=content` and again with `fixtures`).
5. Pagefind index.
6. **Content guard:** if the PR changes anything under `content/`, every
   active or superseded package must have a `provenance.json` whose
   `publish_tool_version` and digests verify. A retracted package is the
   minimal PS §4.5 tombstone: it must omit `publish_tool_version` and every
   result/evidence field, and its `asset_sha256` must verify `index.md`.
   Accept a tombstone only as a complete publisher-generated replacement
   matching the validated lifecycle transition, not as an edited fragment.
   Any other content change not explained by a full package rewrite fails;
   hand edits are rejected.
7. Internal link check over `dist/` (lychee or similar, offline mode).
   External links are checked in a separate weekly job that opens an issue on
   failure, not per PR.
8. Accessibility smoke test: Playwright with axe-core against one page per
   fixture type (§16), plus `/`, `/findings/` and `/how-to-read/`. Any serious
   or critical violation fails.
9. No-JS check: Playwright with JavaScript disabled loads `/findings/` and
   asserts that all fixture entries are present.
10. Each PR runs a preview dry run. Production deploys only from
    main.

**Content PR template:** slug(s), publish command used, bundle run id(s),
whether any verdict changed, and a checkbox confirming the preview was
reviewed.

## 15. Hosting and domain

- Cloudflare Workers Static Assets. Run `pnpm workers:review` to verify
  packages, build with Astro, stage assets, run Pagefind and test `dist/`.
  Publish the reviewed output explicitly as described in the README.
- No server functions or edge middleware.
- Initially use `hf-site.hhp-lab.workers.dev` over HTTPS. When switching
  to a custom domain, update the production origin and keep the default domain disabled or
  redirected to the custom domain, so URLs stay canonical.
- Host full bundles separately. Follow the [public evidence plan](public-evidence.md)
  for the proposed Zenodo pilot, fallback hosts, version citations and
  anonymous download checks. Preserve PS §14's separation of publishing
  and hosting.

## 16. Fixtures

`fixtures/findings/` holds synthetic packages generated by
`hhplab results publish` from the synthetic bundles in the publication spec's
acceptance tests. They're committed, and regenerated when the package format
changes. There must be at least one of each:

| Fixture | Exercises |
| --- | --- |
| `fixture-supports` | `supports_claim`, robust |
| `fixture-ruled-out` | `no_meaningful_effect`, robust |
| `fixture-inconclusive` | `inconclusive` with non-empty `compatible_with` |
| `fixture-inconclusive-no-refs` | `inconclusive` with no declared references |
| `fixture-mixed` | `fragile` robustness, so the headline is `mixed` |
| `fixture-unavailable-check` | a variant with an unavailable reason |
| `fixture-unlocked` | `lock_status` unlocked, reproducibility `partial` |
| `fixture-superseded` | superseded by `fixture-supports` |
| `fixture-retracted` | tombstone package |
| `fixture-verdict-change` | history with a verdict change under 12 months old |
| `fixture-legacy` | `provenance_tier: legacy_workflow` (only once PS Phase C exists) |

Fixtures are clearly labelled as synthetic, in their titles and in a site
banner when `FINDINGS_SOURCE=fixtures`. They never ship to production.

Until `publish` exists, an agent may hand-write fixtures that validate
against the schema. They must be replaced by generated ones before the first
production deploy.

## 17. Editorial pages

Hand-written Markdown in `editorial/`, rendered through the same pipeline.

- **How to read a finding:** what each verdict means, with a small
  illustration per verdict. Uses static example SVGs drawn for the page,
  clearly labelled as illustrations, not results. Covers:
  - the difference between "ruled out" and "inconclusive", and what an
    equivalence margin is, in plain terms
  - what "pre-specified" means, and what it does and doesn't prove (PS §4.4:
    a lock match establishes order in the recipe ledger, not an independent
    registration)
  - robustness checks, reproducibility, and why superseded and retracted
    findings stay visible
- **Data sources:** generated, not hand-written. A build step collects source
  IDs, terms, and evidence (URL, review date, scope) from active and
  superseded packages' `provenance.json.permission_decisions[].sources` and
  renders one table. Retracted tombstones have no source evidence and are not
  included. A short hand-written intro appears above it.
- **About:** who runs the site, funding and independence statement, how
  findings are produced (link to HHP-Lab repo), contact.
- **Request a question:** explains that requests become pre-specified recipes,
  and that answers may be negative or inconclusive. Links to a GitHub issue
  form in the site repo (template: question, geography, time period, why it
  matters, contact optional) and gives an email address. No form backend.

### Source permissions for public artifacts

HF-Publish owns redistribution policy in the “Package data” section of
`PUBLICATION-STANDARD.md`. For each exported CSV and SVG, the verifier
matches its `source_table` to exactly one `permission_decisions[].path`
in provenance. The decision must include the table under strict distribution,
identify its parents and list contributors. Express permission requires
reviewed terms evidence. An identified source with unknown terms may lack
a terms URL only with an explicit evidence array and a recorded assumption
for the distributed use. HF-Site compares the provenance with the archived
`permissions/1` strict decisions, including secondary uses, and rejects
private overrides. A grant for aggregates cannot clear row-level use.
Reconstructable derivatives also require the original redistribution decision.
HF-Publish must accept the same use before any release.

Each active candidate carries a `source-credits/1` record. Regenerate older
exports from verified inputs in HHP-Lab. The verifier checks the embedded
credit text, modification notices, assumptions, links and mappings to
findings, data, figures and Backing Notes. Missing optional metadata produces
warnings. The finding renders one structured credit section and links to
applicable download credits while retaining the approved file bytes. The
source index groups matching records and links back to each finding.

Content builds and the package verification CLI also check the private
review records for every non-retracted finding. HF-Site reads HF-Publish's
`plan.json` and `evidence/` beside the findings tree. The private input
directory is `HF_SITE_AUDIT_DIR/<plan_sha256>/`. It contains the unchanged
HHP-Lab package report `terms.json` and one
`<slug>/external-sources.json` per finding. These files stay outside the
served tree. The directory key selects the review for this exact plan.
The checks assume a trusted review directory. They do not authenticate
the reviewer or authorize publication.

The source record must be complete under `external-sources/1`, with a
release ID matching the run, a source manifest digest, and a SHA-256 and
terms links for expressly permitted sources. Unknown terms require the
source-specific inventory warning and matching assumptions in the audited
columns for the relevant scope. The source manifest and results bundle
manifest identify different inputs. HF-Site checks the bundle manifest
against provenance and the exact archive bytes against the plan.

The package report covers CSV and Parquet files under `findings/`,
`evidence/` and `expanded/` (the original bundle member paths). The verifier
recomputes HHP-Lab's `audited_tables_sha256` from these paths and bytes.
Missing or extra tables, unresolved columns, disallowed use at the audited
scope and failed audits block a build. Additional archives without expanded
coverage and ambiguous member paths also block a build.

The annual replay has two separate code downloads alongside the verified
`same-year.tar.gz` Results bundle. If either `annual.py` or
`annual-modules.tar.gz` is present, both must match the frozen plan and
the reviewed HF-Publish inventory. The verifier reads the archive without
unpacking or running the code. It checks the size and SHA-256 of each of
the three files against the reviewed inventory.

- `studies/intervals/engine.py`
- `studies/simulations/engine.py`
- `verification/shelter_notes.py`

The 36-table audit covers data tables only. To change either code download,
review the new bytes and expanded paths with HF-Publish and update the
verifier pins. The current pins come from the `hfpub-8b0` annual review
inventory (`files.csv`, SHA-256
`d67c94925c09a3feb3ccbb4539f3cc5f40d955acb791b7fe3f5caa7f6a87ba44`).
This identity check leaves redistribution and release approval separate.

For each forest plot, the package must declare a CSV and an SVG with the
same selector and cited finding. The SVG must point to that CSV. HF-Site
checks both asset hashes and compares the CSV with the declared rows in
HHP-Lab publication order. The corresponding `--forest-source` audit row
lists the columns in sorted order and must match the CSV digest, aggregate
scope, `model_outputs` use and assumptions for the strictly included
`results/regression_estimates.parquet` source. Passing these checks does
not grant redistribution rights.

The preview and production upload gates bind real content to the frozen
HF-Publish release, its pinned manifest (`HF_SITE_MANIFEST_SHA256`) and
the reviewed site revision. `HF_SITE_DEPLOY_AUTHORIZATION` identifies an
absolute path to the private HF-Publish deployment authorization with an
additional `target` of `preview` or `production`. The gate compares the
artifact digest and previous deployment pointer, checks staged assets and
requires anonymous HTTPS downloads of the approved evidence, including
linked replay files. Offline review makes no live download claims.

Review retains a private copy of the fingerprinted assets with the release
identity and site revision. Production rollback selects a retained review
with `HF_SITE_ROLLBACK_REVIEW`, verifies its identity in deployment history
and requires a separate rollback authorization against the current pointer.
After upload the site checks the Worker version, public response bytes,
status and security headers. A successful check produces a private receipt
and authorization for HF-Publish, which owns deployment history and the
current pointer. Dry runs and failed checks produce no success receipt.

Synthetic fixtures, empty collections and notice-only collections need no
private reports. Isolated draft previews and the offline rehearsal retain
package integrity checks and can render material still under review.
See `~/Source/HF-Publish/RELEASE-WORKFLOW.md` for the release procedure.

### Offline cross-repository rehearsal

Run the synthetic handoff from HF-Site with sibling HF-Analysis, HF-Publish
and HHP-Lab checkouts, the HHP-Lab virtual environment and preinstalled
Playwright Chromium.

```sh
pnpm test:rehearsal
```

The command runs `../HF-Publish/rehearse.py` with `../HHP-Lab/.venv/bin/python`.
It creates a private temporary home, preserves `PLAYWRIGHT_BROWSERS_PATH`
and prints the rehearsal directory. Both preview servers use automatically
assigned loopback ports so existing previews can stay open. The run checks
the original and alternative research drafts, the staged wording revision,
two frozen releases, a withdrawal and rollback. All approvals, uploads and
receipts are simulated locally.

HF-Publish owns release assembly, promotion, deployment history and the
canonical operational procedure. HF-Site owns the renderer, preview checks,
artifact fingerprint and site-side review. Follow
`../HF-Publish/RELEASE-WORKFLOW.md` for operational review and recovery.

After a run, compare `result.json`, `initial/review.json`, `later/review.json`,
`receipt-*.json` and `releases/current.json`. HF-Publish verifies that failed
uploads and failed live checks leave the deployment pointer unchanged, then
checks the successful deployment sequence.
HF-Site checks that both frozen artifacts retain the selected south evidence
byte-for-byte and index both the finding and backing note in Pagefind. Its
rollback assertion uses the production history identity helper against the
retained initial review. If a check fails, keep the printed private directory
for diagnosis, compare both reviews and retained receipts with the current
pointer, and rerun only in a fresh private directory after correcting the
cause. Do not manually promote a synthetic release.

## 18. Phasing

- **Phase 1 (launchable):** §2–§11, §13–§17. Every fixture in §16 renders,
  CI is green, and the site is deployed to a preview domain with fixtures
  only.
- **Phase 2 (go live):** accept real packages only after upstream bead
  `coclab-results-publication-qwqse.10` resolves the primary ID/body/reference
  gaps and a publisher-generated compatibility check passes. Then complete
  editorial copy, custom domain, and production deploy.
- **Phase 3:** generated Open Graph images (§12), Atom feed polish, optional
  analytics, legacy-tier rendering if PS Phase C ships.

Phase 1 doesn't depend on the publication spec's implementation beyond the
frontmatter contract in PS §4.4. It can proceed in parallel using
hand-written fixtures (§16).

## 19. Non-goals

- Live queries, APIs, user accounts, comments, or any server-side code. The
  query interface is a separate project.
- A CMS or in-browser editing. Content arrives only through `publish`.
- Computing or reformatting results on the site.
- Hosting full results bundles.
- Interactive charts in Phase 1–2. Figures are the static SVGs from the
  package.

## 20. Acceptance criteria

1. Every fixture in §16 builds and renders, and each page's verdict badge,
   text, banners and status strip match its frontmatter.
2. A fixture with an invalid verdict value, an unknown frontmatter key, or
   `publication_format_version: 2` fails `astro check`/build with an error
   naming the slug and field.
3. Changing one byte in an asset listed in the package digest map fails `verify-packages.mjs`, and
   the build.
4. A supersession cycle or dangling `superseded_by` fails the build.
5. With JavaScript disabled, `/findings/` lists every entry, and each
   single-verdict and single-status filter page lists exactly the matching
   entries.
6. With JavaScript enabled, multi-filters update the list in place and the
   URL, and loading that URL reproduces the view.
7. The retracted fixture's built HTML contains no earlier headline verdict,
   run ID, manifest digest, lock state, source evidence, figure, CSV link, or
   bundle/DOI link; its index entry has a null verdict and contributes only to
   total and retracted-status counts.
8. Raw HTML in a narrative is stripped with a build warning. A
   `javascript:` link fails the build.
9. An SVG containing `<script>` or an external `href` fails verification.
10. axe-core reports no serious or critical violations on the tested pages.
11. Lighthouse (or equivalent) on a typical finding page, mobile profile:
    performance ≥ 95, accessibility 100, total transferred bytes under
    200 KB excluding the figure.
12. The response headers on the preview deploy include the CSP and other
    headers in §13. The page makes no third-party requests.
13. Pagefind finds a fixture by its question text and by its run id, and the
    verdict filter narrows results correctly.
14. Every verdict in the vocabulary appears in the count list even when zero.
    Verdict counts sum to the number of non-retracted entries because a
    retracted tombstone has a null verdict. Lifecycle-status counts, and the
    overall collection count, sum to the number of all entries.
15. A PR that edits a file under `content/` by hand (not a full package
    rewrite with valid provenance) fails CI.
