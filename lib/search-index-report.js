import { writeJson, writeText } from './audit.js';

function normalize(value) {
  return String(value || '')
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function increment(map, key, amount = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + amount);
}

function topEntries(map, limit = 25) {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
}

function flattenFacetValues(facets = {}) {
  const values = [];
  for (const [facet, rawValue] of Object.entries(facets || {})) {
    const items = Array.isArray(rawValue) ? rawValue : [rawValue];
    for (const value of items) {
      if (!value) continue;
      values.push({ facet, value: String(value) });
    }
  }
  return values;
}

function addTagCounts(map, tags = []) {
  for (const tag of tags || []) increment(map, normalize(tag));
}

function countDocs(index, predicate) {
  return index.filter(predicate).length;
}

function summarizeSearchIndex(index, { topLimit = 25 } = {}) {
  const eagleTags = new Map();
  const safeTags = new Map();
  const reviewTags = new Map();
  const enrichedTags = new Map();
  const facetValues = new Map();
  const facetDocumentCounts = new Map();
  const extensionCounts = new Map();
  const enrichmentStatusCounts = new Map();

  for (const doc of index) {
    addTagCounts(eagleTags, doc.eagle_tags);
    addTagCounts(safeTags, doc.safe_tags);
    addTagCounts(reviewTags, doc.review_tags);
    addTagCounts(enrichedTags, doc.enriched_tags);
    increment(extensionCounts, normalize(doc.ext || 'unknown'));

    for (const status of doc.enrichment_statuses || []) {
      increment(enrichmentStatusCounts, normalize(status));
    }

    const seenFacets = new Set();
    for (const { facet, value } of flattenFacetValues(doc.facets)) {
      increment(facetValues, `${facet}:${normalize(value)}`);
      seenFacets.add(facet);
    }
    for (const facet of seenFacets) increment(facetDocumentCounts, facet);
  }

  return {
    document_count: index.length,
    with_eagle_tags_count: countDocs(index, doc => (doc.eagle_tags || []).length > 0),
    with_enriched_tags_count: countDocs(index, doc => (doc.enriched_tags || []).length > 0),
    with_safe_tags_count: countDocs(index, doc => (doc.safe_tags || []).length > 0),
    with_review_tags_count: countDocs(index, doc => (doc.review_tags || []).length > 0),
    with_descriptions_count: countDocs(index, doc => (doc.descriptions || []).length > 0 || Boolean(doc.annotation)),
    with_facets_count: countDocs(index, doc => flattenFacetValues(doc.facets).length > 0),
    eagle_tag_total: Array.from(eagleTags.values()).reduce((sum, count) => sum + count, 0),
    safe_tag_total: Array.from(safeTags.values()).reduce((sum, count) => sum + count, 0),
    review_tag_total: Array.from(reviewTags.values()).reduce((sum, count) => sum + count, 0),
    enriched_tag_total: Array.from(enrichedTags.values()).reduce((sum, count) => sum + count, 0),
    unique_eagle_tag_count: eagleTags.size,
    unique_safe_tag_count: safeTags.size,
    unique_review_tag_count: reviewTags.size,
    unique_enriched_tag_count: enrichedTags.size,
    top_eagle_tags: topEntries(eagleTags, topLimit),
    top_safe_tags: topEntries(safeTags, topLimit),
    top_review_tags: topEntries(reviewTags, topLimit),
    top_enriched_tags: topEntries(enrichedTags, topLimit),
    top_facet_values: topEntries(facetValues, topLimit).map(item => {
      const [facet, ...rest] = item.value.split(':');
      return { facet, value: rest.join(':'), count: item.count };
    }),
    facet_document_counts: Object.fromEntries(
      Array.from(facetDocumentCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    ),
    extension_counts: Object.fromEntries(
      Array.from(extensionCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    ),
    enrichment_status_counts: Object.fromEntries(
      Array.from(enrichmentStatusCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    ),
  };
}

export function buildSearchIndexReport({
  index,
  snapshotPath = '',
  proposalPath = '',
  proposalPaths = [],
  taxonomyPath = '',
  includePending = false,
  generatedAt = new Date().toISOString(),
  topLimit = 25,
} = {}) {
  const documents = Array.isArray(index) ? index : [];
  const proposalArtifacts = proposalPaths.length
    ? proposalPaths
    : proposalPath
      ? [proposalPath]
      : [];
  return {
    kind: 'eagle_search_index',
    schema_version: 1,
    generated_at: generatedAt,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_artifacts: {
      snapshot: snapshotPath,
      proposals: proposalArtifacts.length === 1 ? proposalArtifacts[0] : proposalArtifacts,
      proposal_paths: proposalArtifacts,
      taxonomy: taxonomyPath,
      include_pending: includePending,
    },
    summary: summarizeSearchIndex(documents, { topLimit }),
    documents,
  };
}

function tagList(items, limit = 12) {
  if (!items?.length) return 'none';
  return items
    .slice(0, limit)
    .map(item => `${item.value} (${item.count})`)
    .join(', ');
}

function facetList(items, limit = 12) {
  if (!items?.length) return 'none';
  return items
    .slice(0, limit)
    .map(item => `${item.facet}:${item.value} (${item.count})`)
    .join(', ');
}

function sourceList(value) {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  if (!values.length) return 'none';
  if (values.length === 1) return values[0];
  return `${values.length} proposal runs: ${values.join(', ')}`;
}

export function formatSearchIndexMarkdown(report) {
  const summary = report.summary || {};
  const lines = [];
  lines.push('# Eagle Search Index');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Dry run: ${report.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${report.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${report.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Sources');
  lines.push('');
  lines.push(`- snapshot: ${report.source_artifacts?.snapshot || 'missing'}`);
  lines.push(`- proposals: ${sourceList(report.source_artifacts?.proposal_paths || report.source_artifacts?.proposals)}`);
  lines.push(`- taxonomy: ${report.source_artifacts?.taxonomy || 'missing'}`);
  lines.push(`- include_pending: ${report.source_artifacts?.include_pending ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- document_count: ${summary.document_count || 0}`);
  lines.push(`- with_eagle_tags_count: ${summary.with_eagle_tags_count || 0}`);
  lines.push(`- with_enriched_tags_count: ${summary.with_enriched_tags_count || 0}`);
  lines.push(`- with_safe_tags_count: ${summary.with_safe_tags_count || 0}`);
  lines.push(`- with_review_tags_count: ${summary.with_review_tags_count || 0}`);
  lines.push(`- with_descriptions_count: ${summary.with_descriptions_count || 0}`);
  lines.push(`- with_facets_count: ${summary.with_facets_count || 0}`);
  lines.push(`- unique_eagle_tag_count: ${summary.unique_eagle_tag_count || 0}`);
  lines.push(`- unique_safe_tag_count: ${summary.unique_safe_tag_count || 0}`);
  lines.push(`- unique_review_tag_count: ${summary.unique_review_tag_count || 0}`);
  lines.push(`- unique_enriched_tag_count: ${summary.unique_enriched_tag_count || 0}`);
  lines.push('');
  lines.push('## Top Search Signals');
  lines.push('');
  lines.push(`- eagle tags: ${tagList(summary.top_eagle_tags)}`);
  lines.push(`- safe tags: ${tagList(summary.top_safe_tags)}`);
  lines.push(`- review tags: ${tagList(summary.top_review_tags)}`);
  lines.push(`- enriched tags: ${tagList(summary.top_enriched_tags)}`);
  lines.push(`- facets: ${facetList(summary.top_facet_values)}`);
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('- This artifact is read-only and writes nothing to Eagle or Supabase.');
  lines.push('- It keeps Eagle tags, reviewed safe tags, retained review-only tags, and structured facets separate for trustworthy search surfaces.');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function writeSearchIndexReport({ report, out, markdownOut = '' }) {
  writeJson(out, report);
  if (markdownOut) writeText(markdownOut, formatSearchIndexMarkdown(report));
}
