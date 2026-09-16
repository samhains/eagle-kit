import { buildTaxonomyIndex, classifyTag, normalizeTagText, writeJson, writeText } from './audit.js';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function increment(map, key, amount = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + amount);
}

function sortedObject(map) {
  return Object.fromEntries(Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0])));
}

function sortedEntries(map) {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([value, count]) => ({ value, count }));
}

function sortedInventory(entries, limit) {
  return entries
    .sort((a, b) => b.count - a.count || a.normalized_tag.localeCompare(b.normalized_tag))
    .slice(0, limit);
}

function addExample(entry, audit, rawTag) {
  if (!audit?.eagle_id) return;
  entry.examples ||= [];
  if (entry.examples.length >= 5) return;
  entry.examples.push({
    eagle_id: audit.eagle_id,
    name: audit.name || '',
    score: audit.score ?? null,
    raw_tag: rawTag,
    current_tags: cleanArray(audit.tags).slice(0, 12),
    issues: cleanArray(audit.issues),
  });
}

function bucketForAction(action) {
  if (action === 'keep') return 'controlled';
  if (action === 'normalize') return 'normalization';
  if (action === 'blocked' || action === 'generic') return 'low_signal';
  if (action === 'review') return 'compound_or_prefixed';
  if (action === 'unmapped') return 'unmapped';
  return 'other';
}

function recommendationFor(entry) {
  if (entry.action === 'keep') return 'keep_as_is';
  if (entry.action === 'normalize') return 'review_cleanup_replacement';
  if (entry.action === 'blocked') return 'remove_or_replace_vague_tag';
  if (entry.action === 'generic') return 'replace_with_specific_tag';
  if (entry.action === 'review') return 'split_or_unprefix';
  if (entry.action === 'unmapped') return entry.count >= 25 ? 'review_for_taxonomy' : 'keep_searchable_or_ignore';
  return 'review';
}

function riskFor(entry) {
  if (entry.action === 'keep') return 'low';
  if (entry.action === 'normalize' && entry.facet) return 'low';
  if (entry.action === 'blocked' || entry.action === 'generic' || entry.action === 'review') return 'medium';
  if (entry.action === 'unmapped' && entry.count >= 25) return 'medium';
  return 'low';
}

function entryKey(classification) {
  return [
    classification.normalized || normalizeTagText(classification.raw),
    classification.action || '',
    classification.canonical || '',
    classification.facet || '',
  ].join('|');
}

function tagClassifications(report, taxonomy) {
  const index = buildTaxonomyIndex(taxonomy);
  return (report.items || []).flatMap(audit => {
    const classifications = Array.isArray(audit.tag_classifications)
      ? audit.tag_classifications
      : cleanArray(audit.tags).map(tag => classifyTag(tag, index));
    return classifications.map(classification => ({ audit, classification }));
  });
}

function summarizeFacetCoverage(report) {
  return (report.summary?.core_facet_coverage || []).map(item => ({
    facet: item.facet,
    items_with_facet: item.items_with_facet || 0,
    missing_items: item.missing_items || 0,
    coverage_pct: item.coverage_pct || 0,
  }));
}

export function buildTagInventoryReport({
  report,
  taxonomy,
  topLimit = 40,
} = {}) {
  const entriesByKey = new Map();
  const actionAssignmentCounts = new Map();
  const bucketAssignmentCounts = new Map();
  const facetAssignmentCounts = new Map();
  const rawFormsByKey = new Map();

  for (const { audit, classification } of tagClassifications(report, taxonomy)) {
    const normalized = classification.normalized || normalizeTagText(classification.raw);
    if (!normalized) continue;
    const action = classification.action || 'unknown';
    const key = entryKey(classification);
    const bucket = bucketForAction(action);
    const entry = entriesByKey.get(key) || {
      normalized_tag: normalized,
      display_tag: classification.raw || normalized,
      canonical_tag: classification.canonical || normalized,
      action,
      bucket,
      facet: classification.facet || null,
      reason: classification.reason || '',
      count: 0,
      raw_forms: [],
      examples: [],
    };
    entry.count += 1;
    increment(actionAssignmentCounts, action);
    increment(bucketAssignmentCounts, bucket);
    if (classification.facet) increment(facetAssignmentCounts, classification.facet);

    const rawForms = rawFormsByKey.get(key) || new Map();
    increment(rawForms, classification.raw || normalized);
    rawFormsByKey.set(key, rawForms);
    addExample(entry, audit, classification.raw || normalized);
    entriesByKey.set(key, entry);
  }

  const inventory = Array.from(entriesByKey.entries()).map(([key, entry]) => {
    const rawForms = sortedEntries(rawFormsByKey.get(key) || new Map());
    return {
      ...entry,
      raw_forms: rawForms.slice(0, 8),
      recommendation: recommendationFor(entry),
      risk: riskFor(entry),
    };
  });

  const uniqueActionCounts = new Map();
  const uniqueBucketCounts = new Map();
  for (const entry of inventory) {
    increment(uniqueActionCounts, entry.action);
    increment(uniqueBucketCounts, entry.bucket);
  }

  const controlled = sortedInventory(inventory.filter(entry => entry.action === 'keep'), topLimit);
  const normalizations = sortedInventory(inventory.filter(entry => entry.action === 'normalize'), topLimit);
  const lowSignal = sortedInventory(
    inventory.filter(entry => entry.action === 'blocked' || entry.action === 'generic'),
    topLimit,
  );
  const compoundOrPrefixed = sortedInventory(inventory.filter(entry => entry.action === 'review'), topLimit);
  const unmapped = sortedInventory(inventory.filter(entry => entry.action === 'unmapped'), topLimit);
  const reviewQueue = sortedInventory(
    inventory.filter(entry => entry.action !== 'keep'),
    topLimit,
  );

  return {
    kind: 'eagle_tag_inventory',
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    taxonomy_slug: taxonomy?.slug || null,
    taxonomy_version: taxonomy?.version || null,
    summary: {
      active_items: report.summary?.active_items || 0,
      tagged_items: report.summary?.tagged_items || 0,
      untagged_items: report.summary?.untagged_items || 0,
      missing_description_items: report.summary?.missing_description_items || 0,
      unique_tag_count: inventory.length,
      total_tag_assignments: inventory.reduce((sum, entry) => sum + entry.count, 0),
      action_assignment_counts: sortedObject(actionAssignmentCounts),
      unique_action_counts: sortedObject(uniqueActionCounts),
      bucket_assignment_counts: sortedObject(bucketAssignmentCounts),
      unique_bucket_counts: sortedObject(uniqueBucketCounts),
      facet_assignment_counts: sortedObject(facetAssignmentCounts),
      review_queue_unique_count: inventory.filter(entry => entry.action !== 'keep').length,
      review_queue_assignment_count: inventory
        .filter(entry => entry.action !== 'keep')
        .reduce((sum, entry) => sum + entry.count, 0),
    },
    operating_recommendation: {
      preserve_existing_eagle_tags: true,
      start_fresh_by_wiping_tags: false,
      approach: 'Preserve the audited baseline, keep controlled tags, review high-impact normalizations/low-signal tags, and use AI proposals to add missing facets instead of replacing Eagle metadata wholesale.',
    },
    facet_coverage: summarizeFacetCoverage(report),
    top_controlled_tags: controlled,
    top_normalizations: normalizations,
    top_low_signal_tags: lowSignal,
    top_compound_or_prefixed_tags: compoundOrPrefixed,
    top_unmapped_tags: unmapped,
    review_queue: reviewQueue,
    tags: sortedInventory(inventory, inventory.length),
  };
}

function md(value) {
  if (value === null || value === undefined || value === '') return 'none';
  return String(value).replace(/\|/g, '\\|');
}

function formatCountMap(map) {
  const entries = Object.entries(map || {});
  if (!entries.length) return '- None.';
  return entries.map(([key, count]) => `- ${key}: ${count}`).join('\n');
}

function tableRows(entries, { includeFacet = true } = {}) {
  const lines = [];
  lines.push(includeFacet
    ? '| Tag | Action | Canonical | Facet | Count | Recommendation | Example |'
    : '| Tag | Action | Canonical | Count | Recommendation | Example |');
  lines.push(includeFacet
    ? '| --- | --- | --- | --- | ---: | --- | --- |'
    : '| --- | --- | --- | ---: | --- | --- |');
  for (const entry of entries) {
    const example = entry.examples?.[0]
      ? `${entry.examples[0].eagle_id} ${entry.examples[0].name || ''}`.trim()
      : '';
    const row = includeFacet
      ? [
          entry.display_tag || entry.normalized_tag,
          entry.action,
          entry.canonical_tag,
          entry.facet || '',
          entry.count,
          entry.recommendation,
          example,
        ]
      : [
          entry.display_tag || entry.normalized_tag,
          entry.action,
          entry.canonical_tag,
          entry.count,
          entry.recommendation,
          example,
        ];
    lines.push(`| ${row.map(md).join(' | ')} |`);
  }
  if (!entries.length) lines.push(includeFacet ? '| none |  |  |  | 0 |  |  |' : '| none |  |  | 0 |  |  |');
  return lines.join('\n');
}

export function formatTagInventoryMarkdown(report) {
  const lines = [];
  const summary = report.summary || {};

  lines.push('# Eagle Existing Tag Inventory');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Taxonomy: ${report.taxonomy_version || 'unknown'}`);
  lines.push(`Writes to Eagle: ${report.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${report.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Recommendation');
  lines.push('');
  lines.push(`- Preserve existing Eagle tags: ${report.operating_recommendation?.preserve_existing_eagle_tags ? 'yes' : 'no'}`);
  lines.push(`- Wipe and start fresh: ${report.operating_recommendation?.start_fresh_by_wiping_tags ? 'yes' : 'no'}`);
  lines.push(`- Approach: ${report.operating_recommendation?.approach || ''}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Active items: ${summary.active_items}`);
  lines.push(`- Tagged items: ${summary.tagged_items}`);
  lines.push(`- Untagged items: ${summary.untagged_items}`);
  lines.push(`- Missing descriptions: ${summary.missing_description_items}`);
  lines.push(`- Unique normalized tag entries: ${summary.unique_tag_count}`);
  lines.push(`- Total tag assignments: ${summary.total_tag_assignments}`);
  lines.push(`- Review queue: ${summary.review_queue_unique_count} unique entries, ${summary.review_queue_assignment_count} assignments`);
  lines.push('');
  lines.push('## Action Assignment Counts');
  lines.push('');
  lines.push(formatCountMap(summary.action_assignment_counts));
  lines.push('');
  lines.push('## Bucket Assignment Counts');
  lines.push('');
  lines.push(formatCountMap(summary.bucket_assignment_counts));
  lines.push('');
  lines.push('## Core Facet Coverage');
  lines.push('');
  lines.push('| Facet | Items with facet | Missing items | Coverage |');
  lines.push('| --- | ---: | ---: | ---: |');
  for (const item of report.facet_coverage || []) {
    lines.push(`| ${md(item.facet)} | ${item.items_with_facet} | ${item.missing_items} | ${item.coverage_pct}% |`);
  }
  lines.push('');
  lines.push('## Top Review Queue');
  lines.push('');
  lines.push(tableRows(report.review_queue || []));
  lines.push('');
  lines.push('## Top Normalizations');
  lines.push('');
  lines.push(tableRows(report.top_normalizations || []));
  lines.push('');
  lines.push('## Top Low-Signal Tags');
  lines.push('');
  lines.push(tableRows(report.top_low_signal_tags || []));
  lines.push('');
  lines.push('## Top Compound Or Prefixed Tags');
  lines.push('');
  lines.push(tableRows(report.top_compound_or_prefixed_tags || []));
  lines.push('');
  lines.push('## Top Unmapped Tags');
  lines.push('');
  lines.push(tableRows(report.top_unmapped_tags || []));
  lines.push('');
  lines.push('## Top Controlled Tags');
  lines.push('');
  lines.push(tableRows(report.top_controlled_tags || [], { includeFacet: true }));
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('- This report is read-only and writes nothing to Eagle or Supabase.');
  lines.push('- It audits current Eagle-visible tags only; proposed AI tags stay in proposal/review artifacts.');
  lines.push('- Use the review queue to decide taxonomy/cleanup work before any real cleanup apply.');
  return `${lines.join('\n')}\n`;
}

export function writeTagInventoryReport({ report, out, markdownOut }) {
  if (out) writeJson(out, report);
  if (markdownOut) writeText(markdownOut, formatTagInventoryMarkdown(report));
}
