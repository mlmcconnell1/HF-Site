# Public evidence contract, version 1

Cross-repository proposal for HHP-Lab, HF-Analysis, HF-Publish and HF-Site

[JSON Schema](public-evidence-contract-v1.schema.json) · [Synthetic examples](public-evidence-contract-v1/)

This proposal gives public findings a stable evidence identity and makes each
claim traceable without asking the renderer to derive or guess scientific
facts. It is additive to the current HF-Site publication package. It does not
change `publication_format_version: 1`, the strict renderer schema, or its
page fields. Adoption requires coordinated producer and publication-standard
changes before any package emits this contract.

## Ownership and current gaps

| Concern | Current evidence | Gap and owner |
| --- | --- | --- |
| Page, verdict, lifecycle and release history | HF-Publish publication standard and HF-Site `publicationSchema` | HF-Publish owns release fields and format decisions. |
| Bundle/run identity, manifest, lock and redistribution inventory | HHP-Lab bundle and publication provenance | HHP-Lab owns scientific and source identity. HF-Publish owns release approval and frozen evidence mapping. |
| Claim, variant and result row address | Finding IDs and artifact `source_table`/`row_filter` exist, but no complete public address for every claim | HHP-Lab must emit stable claim addresses and row/data/method references. HF-Publish must carry them through its approved release. |
| Related findings and unavailable evidence | Pages link to a bundle and expose unavailable variant reasons | HHP-Lab supplies relationships and unavailability records. HF-Publish freezes the public subset and links. |
| Corrections, retractions and notes | The site supports supersession and retraction. HHP-Lab packages notes. | HF-Analysis and HHP-Lab own note revisions. HF-Publish must approve their release before HF-Site renders them. |

HF-Publish must adopt a versioned list of accepted fields and rules for
release approval and immutable digests. HF-Site can then review a renderer
change against the accepted public records.

## Envelope and traceability

Each JSON document has `public_evidence_contract_version: 1`, a `record_type`,
and a type-specific `record`. IDs are permanent within their namespace. A
record is immutable once released. A correction or retraction is a new record
that points to the prior record. Timestamps are UTC RFC 3339. Digests are
lowercase SHA-256 over the exact released bytes. URLs must be absolute HTTPS
URLs at release time. Synthetic examples use reserved `.example` hosts.

A finding identifies its publication slug and finding ID. Its `run` pins the
recipe, run ID and manifest digest. Its `claim_address` supplies the variant
ID and result `row_ids`. The `data_refs` array names versioned artifacts and
row selectors. The `method_ref` object names the versioned
method/recipe artifact and its digest. This is a locator, not a claim that a
reader can obtain restricted inputs. `availability` and the separate
`unavailable_source` record state that boundary explicitly. One claim may
cite multiple rows and data artifacts. Do not infer row identifiers from CSV
order or filenames.

## Backing Notes shared with HF-Analysis

The HHP-Lab publication source can map several ordered `backing_notes` entries
to the same cited result. Each has `finding`, stable `note_id`, relative Markdown `path`,
and positive note `revision`. The note revision is independent of investigation
revisions. `investigations` is an ordered list of exact `id@revision` strings.
Each list item has exactly one corresponding `investigation_records` entry in
the same order. Full records pin method, software versions, hashed replay
inputs, and either bundle result references or public evidence attachments.
The publisher preserves investigation order and does not merge versions.

A short account of abandoned work can instead carry one record with only
`kind: preliminary`, `id`, `revision` and `method`. It has no attachments.
The authored text explains what was tried and how it bears on the answer.
Use the opening heading for the investigation question or title. On pages
with multiple notes, the finding and site evidence records link directly to
`/backing-notes/<slug>/#note-<note_id>-<revision>`. Single-note links retain
the page URL. These links describe the current verified snapshot.

The package stores the note at
`backing-notes/<note_id>/r<revision>.md` and a JSON record alongside it. That
record carries the source finding, note ID, note revision, package path, exact
Markdown byte `sha256`, ordered investigation references, declared public
assets and their digests, and the pinned investigation records. The inventory
also hashes the note and attachments. A note correction creates a new note
revision and immutable package asset. Earlier packages and history continue
to identify the old revision and digest. Reusing an `id@revision` across
notes is valid only when its investigation record is identical. The optional
`markdown` field in the public projection carries the exact UTF-8 note text.
Its SHA-256 must match the packaged file. Relative evidence links resolve
from the note directory and may only target declared, hashed public assets.

HHP-Lab owns note/finding identity, scientific content, and the link from a
finding to the applicable note version. HF-Analysis owns shared investigation
review and version decisions. HF-Publish freezes the approved note bytes,
links and digests with the release. HF-Site may render only that supplied
snapshot and must not synthesize note text from other fields. Exact JSON
producer placement and Markdown sanitization remain upstream coordination
items.

The `shelter-beds-same-year` example pins note `r2` to the ordered records
`shelter-intervals@1` and `shelter-placebo@3`. The note's `revision: 2` is not
either investigation revision. A later authored correction becomes `r3`,
with a new Markdown digest and package record. Revision `r2` and its history remain
available. Corrections to a pinned investigation likewise use a new
investigation revision and a later note/package record. A retraction leaves a
public tombstone and safe lifecycle explanation, but removes claim details,
row locators, note body and private/unreleased evidence links from the public
projection. Existing format-1 site history remains governed by the current
publication contract. History must retain the note revision and digest for
each released package that includes a note.

The producer checks that the ordered reference list exactly matches the
`id@revision` values in `investigation_records`, with one record per
reference. References are unique and use positive revisions. It checks each
replay input against the verified bundle inventory, each result selector
against exactly one row and its canonical row digest, and each evidence item
against a declared public attachment and source-file digest. Package
verification checks note frontmatter identity, the ordered investigation
list, and byte digests for the Markdown and every attachment. These checks
belong to HHP-Lab and HF-Publish. HF-Site validates the public package
contract it has explicitly adopted.

## Record types

- `finding` carries the claim, complete run/variant/row/data/method
  address and optional Backing Note version.
- `related_set`: named, dated collection of finding IDs with explicit
  relationship labels and a short supplied rationale. Membership does not
  imply independence or a pooled result.
- `unavailable_source`: source identity, what was unavailable, why, and
  whether the gap blocks replay or only limits interpretation. Never expose
  credentials, private URLs or restricted bytes.
- `correction`: a dated, attributable amendment linked to an earlier finding
  or note version, with a concise public explanation and replacement refs.
- `retraction`: a dated withdrawal linked to an earlier record, with a safe
  explanation and tombstone state. It must not repeat withdrawn results.

Examples are synthetic and illustrate shape, not findings about real
communities. The schema is deliberately strict about keys. Changes to meaning
or required fields need a new contract version and coordinated producer,
publisher and consumer review.
