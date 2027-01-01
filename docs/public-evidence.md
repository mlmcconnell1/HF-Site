# Public evidence for HHP-Lab findings

**Recommendation, 13 December 2026.** Pilot Zenodo as the archive of record
for approved research releases. Keep the readable site, verified figures,
small tables and provenance on Cloudflare Workers. Reviewers should be able
to download the exact evidence even when the development machine is offline.

The [synthetic archive pilot](zenodo-pilot.md) verified anonymous access
to both HHP-Lab sandbox versions on 23 December 2026. Zenodo is the preferred
archive. The pilot grants no authority to publish research.
Track the decision and rollout in `homelessness-facts-public-evidence-q36`.

## Where the files belong

| Material | Destination and citation |
| --- | --- |
| Public explanation, source links, approved tables, figures and provenance | Stable finding page and relative asset URLs on HF-Site. |
| Approved results bundles, analysis inputs, technical supplements and replay code | One versioned Zenodo record per coherent release. Cite the specific version DOI and link each exact file separately. Related findings may share an archive. |
| Restricted inputs, unmet conditions or missing use decisions | Keep private. Publish a permitted source description, acquisition instructions, version, checksums where allowed and an explanation of the limits on reproduction. |
| Identified sources with unclear terms | Require the recorded HHP-Lab assumption for the exact source, use and distributed artifact, matching audit evidence and HF-Publish acceptance. Show the uncertainty in dataset credits. An aggregate decision cannot clear row-level data. |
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

## Release checks and responsibilities

Use `~/Source/HF-Publish/RELEASE-WORKFLOW.md` for the operating procedure,
especially **Evidence and rights** and **HF-Site review**. The archive
pilot and implementation issues below track gaps in automation.

| Bead under `homelessness-facts-public-evidence-q36` | Expected outcome |
| --- | --- |
| `.1` | File inventory and redistribution decisions |
| `.2` | Synthetic storage pilot and recorded hosting decision |
| `.3` | Verified shelter study replays or documented withholding |
| `.4` | Upload checks tied to approved evidence, including the existing data-tier work |
| `.5` | Authorized migration and independent off-network verification |

## Shelter evidence inventory decision

### January 1, 2027 credit verification

Both new annual research previews passed the `x06` credit check. Each of
the 13 sources maps to all 20 Backing Notes and their 20 citation CSVs.
This resolves the mapping gap for these previews. The credit metadata
still has partial status. The redistribution and publication holds remain
in effect.

HF-Site derives the required credits for each note and its attachments
from the permission decisions for that note’s result tables and replay
inputs. A preliminary account with no inputs inherits no source mappings.
The preview and release checks also compare replay hashes with the bundle
manifest and the archived bytes. Recheck the final handoff under `q36.1`
before any deposit.

### December 31 annual review

**Withhold all 107 entries.** Only the annual same-year finding is under
active review in `q36.1`. The earlier previews and other findings remain
withheld. The private inventory covers 66 finding files, six downloads and
35 regular archive members. All six downloads match the earlier handoff.
Across the inventory, 45 files are unchanged, 19 citation indexes moved
without changing bytes, 41 files are new and two changed in place.

All 37 tables passed the mapped audit, including the 20 citation indexes.
We separately checked all 62 references against their pinned records.
The audit recognized all 13 source credits, but only one note and its
index appeared in that handoff’s credit mapping. HHP-Lab tracked the
other 19 notes and indexes under `coclab-09pkv`.

Local replay reproduced the six interval comparisons and the signed
supplement chart from prepared inputs. It does not reconstruct the raw
sources, the geography or every analysis discussed in the notes.

Three steps remain before deposit.

1. HF-Publish (`hfpub-8b0`) must reconcile the earlier source inventory
   with this handoff, resolve 13 credit vintages and two source links,
   and document how the geography and control discrepancies affect the
   results. Review rights for the combined files. All 902 sample rows
   join to the panel, and the scaled bed changes recover whole-bed changes.
2. Apply the `hfpub-t47` corrections and review all 20 notes.
   Include the boundary and access-date disclosures described below,
   explain replay limits and
   verify reader setup. Select six versioned destinations to replace the
   local links. Regenerate the reviewed handoff through `hfa-kdk`.
3. Compare the regenerated files, members and proposed destinations with
   local hashes. Recheck changed content, credits, terms and combined
   disclosures. Record the exact cleared list and run the final site
   checks against the reviewed plan. No assumed permissions were identified
   in this draft. Reassess if any final use requires an assumption.

Deposit requires separate authorization. Anonymous retrieval and replay
from the public routes remain part of `q36.5`.

### December 20 preview inventories

Neither candidate was cleared for redistribution on December 20, 2026.
The three-finding preview matched the reviewed design input byte for byte.
See the [replay review](shelter-replay-review.md) for the separate two-finding
preview and its relationship to the three-finding release.

| Candidate | Scope found | Redistribution decision |
| --- | --- | --- |
| Three-finding Tailnet shelter preview | All ten assets located, totaling 5,489,651 bytes. Three result archives, two technical archives, three median CSVs, one replay guide and its linked script. | Withhold all ten. Four side CSVs and one Parquet panel in the release-r2 technical archive include ZORI columns. |
| Sheltered-count candidate (same-year and one-year-lag findings) | Four directly linked publication assets: result bundles, study archive and HTML supplement. The release tree also contains nested result Parquet, sample panels, CSV/HTML tables, source captures, curation and pair-coverage material, verification receipts, and build outputs. | Withhold the four linked files and all nested or derivative contents pending item-level rights clearance. Narrative and supplement links point to loopback/private hosts. |

The review traced the local design-input links into their guides, script,
supplements and archives. Nested members were inspected where the referenced
archive was available, including manifests, permission records, recipes,
CSV/HTML tables, Parquet panels and derived outputs. Existing permission
metadata applies only to its recorded sources and scope. Owners and terms not
affirmatively established for an exact file are recorded as unknown and
restricted. Publicly reachable summaries and figures do not clear underlying
data. The private inventory records 14 files and 2,094 regular archive
members. We checked column names in 744 CSV and Parquet tables, including
the loose median tables. Column names alone cannot establish the lineage
of every derived value. Item-level ownership and rights review remain open.

### December 26 reassessment

**Keep both older releases and the December 23 candidate private.** We
matched every recorded size and SHA-256 against the retained files and
regular archive members. For December 23 we used the source directories
from the private plan and resolved archive members inside the named bundle.

| Inventory | Entries matched | Additional checks |
| --- | ---: | --- |
| Three-finding preview | 1,312 | All 475 table headers matched. Five contained ZORI fields. |
| Sheltered-count preview | 796 | All 269 table headers matched. |
| December 23 same-year candidate | 59 | Ownership remains unconfirmed in the inventory. |

We ran HF-Site’s credit and archive checks on the six finding packages
across these inventories. All six lack `source-credits/1` in provenance.
Each bundle passed the manifest and permissions-file hash checks, but
its permission record lacked a required `strict_use_decision`. A matching
hash cannot resolve the permissions for a particular use.

HHP-Lab completed its data-tier tooling in `irlvy.3`. HF-Publish still needs
to regenerate the affected packages (`hfpub-na7`) and rehearse the agreed
assumption checks through both release gates (`hfpub-9xq`). Recheck the
new bytes, including source lineage, applicable use decisions, notices
and derivative coverage, before approving any file list.

For a future replay, retrieve the exact approved release from its recorded
upstream release directory, verify its recorded SHA-256 values, restore the
captured recipe/environment and source versions, then run the documented
replay script and compare the expected outputs in the release manifest.
This procedure cannot currently be performed by an unauthenticated public
reader: publication URLs are loopback/private, some source inputs are not
included as redistributable files, and the available records do not
demonstrate a complete clean-environment replay for both candidates. The
existing replay and verification claims are therefore not evidence of
public retrievability or redistribution permission. HF-Analysis/HHP-Lab
owners must resolve source terms and provide a cleared file list and
replayable source set upstream before a public archive can be prepared.

### December 23 same-year candidate

The private inventory covers 26 finding files, four directly linked evidence
files and 29 regular archive members. The initial audit flagged 21 of 33
tables. The reviewed column map resolved two standalone CSVs, bringing the
total to 14 passes. On December 26, HF-Publish’s `hfpub-zju` audit recognized
the remaining 19 Backing Note citation indexes and 60 references. All 33
table checks passed. The overall audit still failed because 13 contributing
sources lacked credits. This audit covered only the retained same-year package.

**Withhold all 59 entries.** Metadata checks alone cannot establish ownership
or redistribution rights. The release still needs item-level terms decisions
covering derivatives, a cleared source set for replay and approval of a new
plan. One bundle URL and four narrative links still point to a local server.
Anonymous public retrieval and clean public replay remain unverified.

On December 23, the owner agreed to retain the same-year candidate with
disclosure of the Hawaiʻi and Maui county boundary differences and the
unknown original monthly FRED download date. The monthly comparison
matched through December 2025. Independent verification and redistribution
clearance remain conditions of that decision. The HF-Publish same-year
review record contains the proposed disclosure.
