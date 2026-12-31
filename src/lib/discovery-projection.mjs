const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function noteLinks(provenance, page) {
  if (page.status !== 'active' || page.distribution_status === 'private' || !Array.isArray(provenance.backing_notes)) return [];
  return provenance.backing_notes.flatMap((note) => {
    if (!isRecord(note) || typeof note.note_id !== 'string' || typeof note.finding !== 'string' || !Number.isSafeInteger(note.revision) || note.revision < 1) return [];
    const fragment = provenance.backing_notes.length > 1 ? `#note-${note.note_id}-${note.revision}` : '';
    return [{ finding: note.finding, note_id: note.note_id, revision: note.revision, url: `/backing-notes/${page.slug}/${fragment}` }];
  });
}

function claimEvidence(provenance, findingId, base) {
  const artifacts = Array.isArray(provenance.artifacts) ? provenance.artifacts : [];
  return artifacts.filter((artifact) => artifact && artifact.path?.startsWith('figures/') && artifact.path.endsWith('.svg') && artifact.row_filter?.finding_id === findingId)
    .map((figure) => ({
      figure: { url: base + figure.path, sha256: provenance.asset_sha256[figure.path] },
      data: { url: base + figure.csv_path, sha256: provenance.asset_sha256[figure.csv_path], selector: figure.row_filter, source_table: figure.source_table },
    }));
}

export function projectEvidenceRecord(record, page, topic, predecessors = []) {
  const base = `/findings/${page.slug}/`;
  const retracted = page.status === 'retracted';
  const provenance = retracted ? {} : record.provenance;
  const history = page.history.map((event) => ({
    published_at: event.published_at,
    status: event.status,
    verdict: event.headline_verdict ?? null,
    run_id: event.run_id ?? null,
    manifest_sha256: event.manifest_sha256 ?? null,
    change_note: event.change_note ?? null,
  }));
  const claims = retracted ? [] : page.findings.map((finding) => ({
    id: finding.id,
    claim: finding.claim,
    verdict: finding.base_verdict,
    compatible_with: finding.compatible_with,
    variants: finding.variants,
    evidence: claimEvidence(provenance, finding.id, base),
  }));
  const bundle = provenance.bundle ?? {};
  if (!retracted && (page.distribution_status === 'private' || bundle.distribution_status === 'private')) {
    throw new Error('Private publication cannot be projected');
  }
  if (!retracted && (bundle.run_id !== history.at(-1).run_id || bundle.manifest_sha256 !== history.at(-1).manifest_sha256
    || bundle.distribution_status !== page.distribution_status)) {
    throw new Error(`[${page.slug}] Release identity or distribution differs from verified bundle`);
  }
  return {
    schema_version: 1,
    slug: page.slug,
    title: page.title,
    question: page.question,
    status: page.status,
    verdict: retracted ? null : page.headline_verdict,
    headline: retracted ? null : page.headline_text,
    limitations: retracted ? [] : page.limitations,
    published_at: page.published_at,
    canonical_url: base,
    evidence_url: base + 'evidence.json',
    retraction_note: retracted ? page.retraction_note : null,
    revision: history.at(-1),
    history,
    supersedes: retracted ? [] : predecessors,
    superseded_by: !retracted && page.status === 'superseded' ? page.superseded_by : null,
    topics: topic ? [topic.primary, ...topic.other] : [],
    related: topic?.related.map(({ slug }) => slug) ?? [],
    claims,
    backing_notes: noteLinks(provenance, page),
    evidence: retracted ? null : {
      release: { recipe_id: bundle.recipe_id ?? null, run_id: bundle.run_id ?? null, manifest_sha256: bundle.manifest_sha256 ?? null, bundle_url: bundle.public_url ?? null, doi: bundle.doi ?? null },
      restrictions: { distribution_status: page.distribution_status },
      reproduction: {
        status: page.reproducibility, reasons: provenance.reproducibility?.reasons ?? [],
        instructions: 'Check the extracted bundle with hhplab results verify <extracted-bundle> --json. Compare run ID, manifest digest and selected rows. Report missing inputs and any checks you could not reproduce.',
      },
      data_hashes: Object.fromEntries(Object.entries(provenance.asset_sha256 ?? {}).filter(([path]) => path.startsWith('data/'))),
      source_hashes: [...new Set(Object.values(provenance.source_files ?? {}))].sort(),
    },
  };
}
