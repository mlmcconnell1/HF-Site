# Public evidence for HHP-Lab findings

**Recommendation, 13 December 2026.** Pilot Zenodo as the archive of record
for approved research releases. Keep the readable site, verified figures,
small tables and provenance on Cloudflare Workers. Reviewers should be able
to download the exact evidence even when the development machine is offline.

The [synthetic archive pilot](zenodo-pilot.md) covers local validation and
anonymous reads. Our own two-version sandbox publication is still pending.
No production account, deposit, DOI or public release is implied.
Track the decision and rollout in `homelessness-facts-public-evidence-q36`.

## Where the files belong

| Material | Destination and citation |
| --- | --- |
| Public explanation, source links, approved tables, figures and provenance | Stable finding page and relative asset URLs on HF-Site. |
| Approved results bundles, analysis inputs, technical supplements and replay code | One versioned Zenodo record per coherent release. Cite the specific version DOI and link each exact file separately. Related findings may share an archive. |
| Restricted or unknown-rights inputs and derivatives | Keep private. Publish a permitted source description, acquisition instructions, version, checksums where allowed and an explanation of the limits on reproduction. |
| Approval documents, private paths, credentials and internal work products | Keep in the private release process. Use an explicit public file list. |

[Zenodo uploads](https://help.zenodo.org/docs/deposit/create-new-upload/)
currently allow 100 files and 50 GB per record, ample for the identified
pilots. Its [DOI reservation](https://help.zenodo.org/docs/deposit/describe-records/reserve-doi/)
and [version history](https://help.zenodo.org/docs/deposit/manage-versions/)
support citations tied to a release. Keep the same filename and exact bytes
for each approved version. Issue a new version for changed data. Retain
correction links and follow the host's withdrawal process if rights change.

Test [Zenodo's sandbox](https://developers.zenodo.org/) with synthetic files
before using real evidence. Prove anonymous downloads, filename handling,
redirects, relative links, rate limits, attribution and version recovery.
Record the responsible account, succession plan, terms and operational costs.
If a mirror becomes necessary, consider [GitHub release assets](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
for a public project or [Cloudflare R2 with a custom domain](https://developers.cloudflare.com/r2/buckets/public-buckets/)
for controlled URL paths. Verify every mirror against the same SHA-256.
Avoid relying on a development endpoint, a mutable latest link or an expiring
signed URL for a citation.

## Pilot inventory and open issues

The following is a local planning snapshot from 13 December 2026. It covers
two identified candidates, not a complete catalogue of the lab's holdings.
Re-inventory the authoritative release before publication.

| Candidate | Files observed | Findings from the HF-Publish plan |
| --- | --- | --- |
| Tailnet shelter preview, three findings | 10 files, 5,489,651 bytes. Three results archives, two technical archives, three median CSVs, a replay guide and a Python script. | All three bundle URLs use a private HTTP host. The same-year and following-year shelter bed studies also lack a passing reproducibility record. |
| Separate sheltered-count candidate, two findings | Four files, about 2.4 MiB. Two results archives, a study archive and an HTML supplement. | Bundle and narrative links use localhost. Check the supplement's own links and assets. |

The first preview has nine distinct direct evidence links. Its replay guide
also links to `observed_medians.py`. Copying only the links on the finding
pages would miss that script. Inspect technical archives for source panels,
intermediate data and unnecessary columns. A working preview or successful
Wrangler dry run says nothing about redistribution rights or scientific replay.

## Release procedure to implement and verify

1. **Inventory and clear.** Follow HF-Publish's `PUBLICATION-STANDARD.md`
   and `RELEASE-WORKFLOW.md` in the companion repository. For every file,
   including nested archives, trace ownership, reuse terms, attribution,
   private information, restrictions and source references. Include side
   CSVs, Parquet columns, derived aggregates, figures and report tables.
   Unknown terms count as restricted. Record the audit and resolve or
   withhold blocked findings upstream.
2. **Plan stable links.** With authorization, prepare a draft record and
   reserve its version DOI. Establish the final HTTPS file URLs before
   freezing the publication. Confirm the archive basename matches the
   bundle URL expected by HF-Publish. Put the downloadable file URL in
   `bundle.public_url` and the version DOI in `bundle.doi`. A DOI landing
   page alone cannot be used as a bundle download. If the host cannot
   provide suitable URLs in advance, settle a versioned mirror path first.
3. **Regenerate upstream.** Replace development links in the publisher
   inputs, including prose, supplements, replay instructions and the
   machine-readable record. Regenerate packages and index. Record each
   approved file's name, role, byte length, SHA-256 and relevant findings.
   Keep the downloaded archive hash distinct from the internal manifest
   hash. Record run IDs, recipe IDs and expected replay results.
4. **Review and promote.** Review accepted studies together with existing
   publications in the [publication preview](../README.md#two-local-previews-and-one-public-site).
   Run HF-Publish planning against the complete findings
   and evidence trees. Resolve blockers, inspect the exact plan and obtain
   human approval tied to its digest. Promote the approved snapshot using
   HF-Publish. A changed input requires a new plan and review. Promotion
   alone does not authorize an external upload.
5. **Publish and check the evidence.** After explicit approval, deposit
   only cleared files from the promoted evidence inventory. Use a clean
   client outside the LAN and Tailnet without cookies or credentials.
   Verify final URLs, file bytes, archive membership, manifest identities,
   checksums and every link reachable from the public material. Test the
   documented replay and record exactly what was reproduced.
6. **Review the site separately.** Build from the promoted
   `<release>/site-findings/` directory using the [Workers workflow](../README.md#production).
   Check public HTML, JSON, feeds and downloads for local or private
   references, broken links and missing permissions. Review crawler and
   indexing choices for production. Keep preview protections. Confirm
   the finding's canonical URL and versioned evidence agree before and
   after deployment. Obtain separate authorization for the reviewed
   production build. After successful live checks, send its deployment
   receipt to HF-Publish for the verified release history.

## Release checks and responsibilities

HF-Analysis records study decisions. HHP-Lab produces and verifies research
packages. HF-Publish owns release planning and promotion. HF-Site presents
the supplied claims and should refuse an unsafe public upload. Make required
publisher changes upstream instead of patching generated HTML or JSON.

Today the site fingerprint check binds a local review to built files.
It does **not** certify the external archive, permissions or release approval.
Apply the checks above manually to real material on either public Worker
until the automated checks are implemented. Treat a public preview as public
even when indexing is discouraged.

| Bead under `homelessness-facts-public-evidence-q36` | Expected outcome |
| --- | --- |
| `.1` | File inventory and redistribution decisions |
| `.2` | Synthetic storage pilot and recorded hosting decision |
| `.3` | Verified shelter study replays or documented withholding |
| `.4` | Upload checks tied to approved evidence, including the existing data-tier work |
| `.5` | Authorized migration and independent off-network verification |
