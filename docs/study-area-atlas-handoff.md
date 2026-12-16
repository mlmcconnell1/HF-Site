# Optional study area atlas handoff

The site build can include a locally generated metro atlas when `HF_SITE_ATLAS_DIR` points to an absolute path. With the atlas enabled, **Localities** appears beside **Glossary** and links to `/localities/`. Data and Methods links to both the state directory and the searchable atlas at `/study-areas/`. Leave the variable unset to omit the maps, directory and navigation links.

The state directory uses the area names from the same verified manifest as the maps. Each name must end in a comma and one or more postal abbreviations separated by hyphens. For example, Cincinnati, OH-KY-IN appears under Ohio, Kentucky and Indiana. All three entries link directly to the same HTML map. The state labels describe the official metro name. The augmented study boundary can differ.

The input directory must contain exactly:

- `index.html`
- one `augmented-NNNNN.html` file per manifest area, where `NNNNN` is its five-digit `anchor_cbsa` (the area ID is `augmented-NNNNN`)
- `atlas.js` and `atlas.css`
- `manifest.json`

HHP-Lab supplies manifest version 2 with `area_count`, `annual_sample_count`, `count_window_years` and an `areas` array. The current release maps 108 areas, of which 98 contributed annual comparisons. Each entry carries `in_annual_sample`, `observed_unsheltered_years`, `biennial_coverage` and a plain-text `footnote`. Localities marks every metro with a nonblank footnote with an asterisk under each applicable state. The key reads “Less complete data”. An area can have a gap in recent coverage and still have contributed earlier annual comparisons.

After verifying the handoff, the site moves the supplied explanation from the map sidebar to a footnote below the interactive map. The asterisk in the map title links to that footnote. Sample membership stays in the sidebar. The staged HTML for annotated maps therefore differs from the input hashes. The original handoff stays intact. Update the HHP-Lab release and regenerate the atlas to change notes or data years.

Each entry also includes `area_id`, `area_name`, `anchor_cbsa` and `sha256`. The ID is `augmented-` followed by the five-digit CBSA. The build verifies file bytes against the entry hashes, `index_sha256` and `assets` hashes. It rejects symlinks, extra or missing files, duplicate IDs, inconsistent counts and missing required footnotes. Use relative links within the atlas. Only verified maps and their shared assets are staged. The navigation link appears in the built site.

Treat `atlas.js` as trusted executable code: it runs as a same-origin site script under the site's content security policy. Use only the generated script from a trusted local atlas handoff.

Example:

```sh
HF_SITE_ATLAS_DIR=/absolute/path/to/atlas pnpm build
```

For a safe build check, use a disposable copy or isolated checkout of the site so Astro writes to that copy's `dist/`. Keep the generated atlas directory outside the copy and set `HF_SITE_ATLAS_DIR` to its absolute path. Do not run this build over a `dist/` directory whose contents need to be retained.
