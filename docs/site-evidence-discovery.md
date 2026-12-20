# HF-Site evidence discovery

The site builds static JSON at `/evidence.json` and
`/findings/<slug>/evidence.json` from the validated publication index,
publication pages, verified provenance and site topic map. The portfolio
contains `schema_version: 1` and a slug-sorted `records` array. Each item is
identical to its individual document. Resolve site paths against the host
serving the JSON. See the [JSON Schema](site-evidence-discovery.schema.json).

Check status before using a claim. The latest history entry identifies the
revision. Earlier entries preserve corrections. Superseded studies link to
their successors. A withdrawn record retains its notice and safe history,
with no claims, backing notes or evidence. Private packages are excluded.

For a current claim, follow the figure and data URLs and compare the file
digests. Use the supplied source table and row filter to locate the result.
Check the bundle manifest and reproduction status before interpreting it.
An empty evidence list means no matching figure was supplied. Source hashes
omit local filenames. Distribution restrictions may prevent a full replay.
Notes are optional. Their links use the publication slug, with a separate
claim ID, note ID and revision for each pinned note.

This projection does not create scientific values or infer missing row IDs.
It covers fields available in today's packages. The broader
[public evidence contract](public-evidence-contract-v1.md) remains a proposal.

## Crawler policy

Anonymous reads require no JavaScript. Fixture and local preview pages
carry noindex directives. Loopback previews use the corresponding local
bundle route. Production retains `Disallow: /` in `public/robots.txt` and
`X-Robots-Tag: noindex, nofollow` in `public/_headers`. Both human and
machine-readable links are public, so release review must check rights,
withdrawals and the production origin before publication. This feature
grants no authority to release studies or change crawler access.
