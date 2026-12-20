export type ReviewScopeFinding = { slug: string; title: string; question: string; publishedAt: string; runId: string };

/** Build portable instructions for reviewing a finding or an editorially mapped set. */
export function independentReviewInstructions(findings: readonly ReviewScopeFinding[], origin: string): string {
  if (findings.length === 0) throw new Error('Independent review needs at least one finding.');
  const unique = [...new Map(findings.map((finding) => [finding.slug, finding])).values()];
  const scope = unique.map(({ title, question, slug, publishedAt, runId }) => {
    const pageUrl = new URL(`/findings/${slug}/`, origin).href;
    const evidenceUrl = new URL(`/findings/${slug}/evidence.json`, origin).href;
    return `- ${question}\n  ${title}. HHP-Lab Findings. ${pageUrl} Published ${publishedAt}. Run ${runId}. Evidence: ${evidenceUrl}`;
  }).join('\n');
  return [
    `Review scope (${unique.length === 1 ? 'one finding' : `${unique.length} findings`}):`,
    'Please cite this review scope:',
    scope,
    '',
    'Check the claims against the linked records. Cite the data and methods you used. Examine timing, possible sample overlap, source limits, uncertainty and plausible alternative explanations. Identify missing evidence.',
    'Separate verified claims from unresolved claims. Explain disagreements and cite the evidence for each interpretation.',
  ].join('\n');
}
