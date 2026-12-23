# Synthetic Zenodo pilot

This pilot checks a deliberately small, synthetic two-version release with
Python's standard library. It makes no network requests in local mode and
never uploads files. The optional sandbox mode makes anonymous HTTPS GET
requests for two record IDs that a person has already published. It does not
accept credentials or make deposits.

## Local check

Use a fresh output path whose parent already exists. The command refuses to
write into an existing path and leaves the generated files for inspection.

```sh
trial="$(mktemp -d)/release"
python3 -B scripts/zenodo-pilot.py local --output "$trial"
python3 -B -m unittest tests/test_zenodo_pilot.py tests/test_archive_handoff.py
```

The fixture contains `replay-guide.md` and `payload.csv` in each version. Their
names and the guide's relative link stay stable. The CSV bytes change in v2.
Each version has its own SHA-256 manifest. The pilot checks both sets of files,
then reads and checks v1 again after writing v2. It exits nonzero for a reused
output path, wrong digest, missing or extra file, or a guide link that is not
the single relative `payload.csv` link.

The tests also use an ephemeral HTTP server bound to loopback. They exercise
the generated manifest end to end with Zenodo's `links.self` content URL,
anonymous retrieval, same-origin redirects, filename and digest mismatches,
invalid version identities, malformed relative links, and unsafe record IDs.
No Zenodo service is contacted by the tests. Local fixture tests write to
unique `/tmp/zenodo-pilot-*` directories and intentionally leave them in place.

## Results and hosting decision, 13 December 2026

**Continue the Zenodo pilot.** The local two-version test passed, including
retrieval of the first version after the second. The independent handoff
test built two synthetic tarballs and passed each through the sibling
HF-Publish archive verifier, which checks file digests and the internal
manifest. That test skips when the companion checkout is absent. Neither
test is a scientific replay or a remote publication.

An anonymous check of an [existing sandbox record](https://sandbox.zenodo.org/records/659671)
retrieved the same 73-byte CSV via the API file link and the browser
download route. Both returned HTTP 200 and identical SHA-256. The record
belongs to another depositor and may disappear. Our tests do not rely on it.

| Purpose | URL form | Observed outcome |
| --- | --- | --- |
| Public `bundle.public_url` | `https://sandbox.zenodo.org/records/<version-id>/files/pilot.tar.gz?download=1` | HF-Publish matched the basename `pilot.tar.gz` in the synthetic handoff. |
| API verification | `https://sandbox.zenodo.org/api/records/<version-id>/files/pilot.tar.gz/content` | Zenodo supplies this form in `links.self`. HF-Publish looks for a file named `content` if this is used as the bundle URL. |

Use the specific version DOI for citation. Before promotion, confirm the
record ID and final filename route from the draft metadata. Check the
published download against the approved bytes before publishing the site.
If the route cannot be known in advance, use the versioned mirror option
in the [evidence plan](public-evidence.md). Keep relative replay links in
the same directory when downloading. For browser readers, link the
individual files directly because a downloaded Markdown guide alone
does not bring its siblings with it.

## HHP-Lab sandbox results, 23 December 2026

Both records share concept ID `669370` and list HHP-Lab as creator, open
access and CC0 for the synthetic files. Zenodo is the preferred archive.

| Version | Sandbox DOI | CSV value |
| --- | --- | --- |
| [1.0](https://sandbox.zenodo.org/records/669371) | `10.5072/zenodo.669371` | 1 |
| [2.0](https://sandbox.zenodo.org/records/669372) | `10.5072/zenodo.669372` | 2 |

We downloaded v2 and then v1 anonymously after both were published. The
API and filename-preserving browser routes returned the expected SHA-256
for each 56-byte guide and 23-byte CSV. The sibling CSV route also worked
without the download query. The original CSV remained unchanged.
Responses included rate-limit headers. No throttling occurred during these
reads. On HTTP 429, pause according to the service response and retry later.

The sandbox check covers published records only. Draft URL assignment,
production storage redirects, custody and real evidence rights still need
confirmation for the first live release. Sandbox DOIs are test identifiers.
Changed files need a new linked version. A rights withdrawal requires
holding the affected material, coordinating with the archive custodian and
linking the public withdrawal notice to the affected version.

## Optional sandbox check (manual publishing required)

Zenodo's sandbox is separate from production and requires a separate
registration. It may be cleared at any time and assigns test DOIs with the
`10.5072` prefix. A person must do the publishing steps below; this tool does
not use the deposit API or a token. Sandbox quick start and API guidance:
[Zenodo quick start](https://help.zenodo.org/docs/get-started/quickstart/),
[Zenodo developer documentation](https://developers.zenodo.org/).

1. Run the local check above. Review both generated version directories and
   their manifests. Use only these synthetic files for this pilot.
2. In a browser, create or sign into a separate account at
   [sandbox.zenodo.org](https://sandbox.zenodo.org). Keep account recovery
   with the designated lab custodian. Never put account credentials or API
   tokens in the generated fixture, command line, repository, or issue.
3. Start a new upload. Upload **only** `v1/replay-guide.md` and
   `v1/payload.csv`. Enter clearly synthetic metadata and publish the record.
   Publishing is an external public action and requires the responsible
   human's authorization. Record its numeric sandbox record ID.
4. From that record, create a **new version**. In its draft, keep the v1
   `replay-guide.md`, replace `payload.csv` with the v2 file, and confirm the
   file list has exactly those two names. Review the changed bytes and publish.
   Record the new numeric record ID. Zenodo versions have separate record
   identifiers and files; use the new-version workflow rather than editing
   the v1 citation.
   See [Manage versions](https://help.zenodo.org/docs/deposit/manage-versions/)
   and [About records](https://help.zenodo.org/docs/deposit/about-records/).
5. Run the anonymous retrieval check, replacing IDs with the two IDs just
   recorded:

   ```sh
   python3 scripts/zenodo-pilot.py verify-sandbox \
     --manifest "$trial/manifest.json" \
     --v1-id 12345 --v2-id 12346
   ```

   The local command writes each version's manifest to
   `v1/manifest.json` and `v2/manifest.json`. The root `manifest.json` has the
   `versions` object read by this command. It GETs the public record metadata
   and each file, accepts Zenodo's `links.download` or `links.self` content
   URL, and requires initial file links to use the sandbox API origin.
   A file response may redirect to HTTPS on `zenodo-download-test.cern.ch`
   only at the storage path matching the API file UUID. No further redirect
   from storage is allowed. It checks record IDs, the shared concept record ID,
   distinct version DOIs, exact filenames, and downloaded SHA-256 values.
   Run it from a signed-out browser session or a clean client to independently
   check the public landing pages and file links as well.

The sandbox may be unavailable, records may be cleared, and its behavior can
differ from production. The record endpoint is a read-only public API request;
Zenodo's developer page has broad authentication language alongside examples
of public record retrieval. If anonymous retrieval is denied, record that as
a failed check. Changes to the storage host or path require a new review.
This small check does not measure
rate limits, long-term preservation, DOI registration reliability, source
attribution, licensing, archive contents, site links, or scientific
reproducibility.

## Custody, cost, fallback, and decision

For a sandbox-only rehearsal, the account holder owns the temporary test
records and account access. Keep the account in a lab-controlled identity,
document recovery ownership and succession, and have a second custodian know
where the account is managed. Do not upload research studies or private
material. Sandbox records are disposable and do not establish production
retention or an operational service commitment.

The fixture and local checks have no service cost. Zenodo's current terms say
eligible uploads are free of charge, and the current default record quota is
50 GB and 100 files; confirm the [terms](https://about.zenodo.org/terms/) and
[current limits](https://support.zenodo.org/help/en-gb/1-upload-deposit/80-what-are-the-size-limitations-of-zenodo)
before a real deposit. Staff time, account custody, bandwidth and any mirror
or review process still have costs. The sandbox is for testing and may be
cleaned, so it is not a fallback archive.

If the sandbox flow or anonymous checks fail, keep this as a local pilot and
do not infer production readiness. For a later approved release, evaluate a
versioned [GitHub release](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
asset or a public [Cloudflare R2 bucket](https://developers.cloudflare.com/r2/buckets/public-buckets/)
as a separately operated mirror. Confirm rights and access paths first, then
verify every mirrored file against the approved SHA-256 inventory.

This pilot completes only the synthetic storage experiment. Rights inventory
and redistribution decisions (`q36.1`), actual study replay or withholding
(`q36.3`), approved-evidence upload controls (`q36.4`), and authorized
migration with independent off-network verification (`q36.5`) remain open.
No real study, production account, production deposit, DOI, or archive of
record is approved by this work.
