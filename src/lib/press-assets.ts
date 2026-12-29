import type { MarkdownFigure } from './markdown';
import { httpEvidenceUrl } from './site-routes.ts';

export type VerifiedPackage = {
  slug: string;
  frontmatter: { status: string; distribution_status?: string };
  provenance: {
    bundle?: { distribution_status?: string; run_id: string };
    artifacts?: Array<{
      path: string;
      csv_path?: string;
      source_table: string;
      strict_disposition: string;
      row_filter?: { finding_id?: string };
    }>;
    permission_decisions?: Array<{
      path: string;
      strict_disposition: string;
      sources?: Record<string, { aggregate?: string; row_level?: string }>;
      assumed_sources?: string[];
    }>;
    asset_sha256?: Record<string, string>;
  };
  svgMetadata: Map<string, { title: string }>;
  sourceCredits?: { sources?: Array<{ source_id: string; license_url?: string; artifacts?: Array<{ path: string }> }> } | null;
};

export type PressAsset = {
  findingId: string;
  title: string;
  chartHref: string;
  dataHref: string;
  terms: Array<{ label: string; href: string }>;
};

function hasAllowedSourceTerms(record: VerifiedPackage, sourceTable: string): boolean {
  const decisions = record.provenance.permission_decisions ?? [];
  const decision = decisions.find((item) => item.path === sourceTable);
  const sources = decision?.sources;
  const scope = /^(panels|samples)\//.test(sourceTable) ? 'row_level' : 'aggregate';
  return Boolean(
    decision?.strict_disposition === 'included'
    && sources
    && Object.keys(sources).length > 0
    && (decision.assumed_sources ?? []).length === 0
    && Object.values(sources).every((terms) => terms[scope] === 'allowed'),
  );
}

function assetHref(slug: string, path: string): string {
  return `/findings/${slug}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Pair only explicitly rendered figures with verified, publicly distributable assets and terms. */
export function availablePressAssets(record: VerifiedPackage, figures: MarkdownFigure[]): PressAsset[] {
  if (record.frontmatter.status !== 'active'
    || record.frontmatter.distribution_status !== 'full'
    || record.provenance.bundle?.distribution_status !== 'full') return [];

  const artifacts = record.provenance.artifacts ?? [];
  const hashes = record.provenance.asset_sha256 ?? {};
  const result: PressAsset[] = [];

  for (const figure of figures) {
    const chart = artifacts.find((item) => item.path === figure.path && item.path.startsWith('figures/') && item.path.endsWith('.svg'));
    const data = artifacts.find((item) => item.path === figure.csvPath && item.path.startsWith('data/') && item.path.endsWith('.csv'));
    if (!chart || !data || chart.csv_path !== data.path || chart.row_filter?.finding_id !== figure.findingId) continue;
    if (chart.strict_disposition !== 'included' || data.strict_disposition !== 'included') continue;
    if (data.row_filter?.finding_id && data.row_filter.finding_id !== figure.findingId) continue;
    if (!hashes[chart.path] || !hashes[data.path]) continue;
    if (!hasAllowedSourceTerms(record, chart.source_table) || !hasAllowedSourceTerms(record, data.source_table)) continue;

    const title = record.svgMetadata.get(chart.path)?.title;
    if (!title) continue;
    const terms = (record.sourceCredits?.sources ?? []).flatMap((source, index) => {
      if (!source.artifacts?.some((item) => item.path === chart.path || item.path === data.path)) return [];
      const direct = httpEvidenceUrl(source.license_url ?? '')?.href;
      return [{ label: `Terms for ${source.source_id}`, href: direct ?? `#dataset-credit-${index}` }];
    });
    result.push({
      findingId: figure.findingId,
      title,
      chartHref: assetHref(record.slug, chart.path),
      dataHref: assetHref(record.slug, data.path),
      terms,
    });
  }

  return result;
}
