# Optional study area atlas handoff

The site build can include a locally generated metro atlas when `HF_SITE_ATLAS_DIR` points to an absolute path. With the atlas enabled, **Localities** appears beside **Glossary** and links to `/localities/`. Data and Methods links to both the state directory and the searchable atlas at `/study-areas/`. Leave the variable unset to omit the maps, directory and navigation links.

The state directory uses the area names from the same verified manifest as the maps. Each name must end in a comma and one or more postal abbreviations separated by hyphens. For example, Cincinnati, OH-KY-IN appears under Ohio, Kentucky and Indiana. All three entries link directly to the same HTML map. The state labels describe the official metro name. The augmented study boundary can differ.

The input directory must contain exactly:

- `index.html`
- one `augmented-NNNNN.html` file per manifest area, where `NNNNN` is its five-digit `anchor_cbsa` (the area ID is `augmented-NNNNN`)
- `atlas.js` and `atlas.css`
- `manifest.json`

The manifest uses `schema_version: 1`, an `areas` array with 98 entries (`area_id`, `area_name`, `anchor_cbsa`, and `sha256`), `index_sha256`, and `assets` containing the SHA-256 digests for `atlas.js` and `atlas.css`. `area_id` must equal `augmented-` plus the five-digit `anchor_cbsa`; each area file is named `${area_id}.html`. Digests are lowercase SHA-256 hex strings over the exact file bytes. HTML links must be relative to the atlas files or point to an in-page fragment/embedded `data:` value. Symlinks, missing files, extra files, duplicate area identifiers, and digest mismatches fail the build. The atlas link appears only after the build verifies this directory; dev output never shows the link. The build stages only this allowlisted set.

Treat `atlas.js` as trusted executable code: it runs as a same-origin site script under the site's content security policy. Use only the generated script from a trusted local atlas handoff.

Example:

```sh
HF_SITE_ATLAS_DIR=/absolute/path/to/atlas pnpm build
```

For a safe build check, use a disposable copy or isolated checkout of the site so Astro writes to that copy's `dist/`. Keep the generated atlas directory outside the copy and set `HF_SITE_ATLAS_DIR` to its absolute path. Do not run this build over a `dist/` directory whose contents need to be retained.
