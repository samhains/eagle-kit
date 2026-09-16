import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_REQUIRED_FACETS = [
  'subject',
  'medium',
  'domain',
  'style',
  'lighting',
  'color',
  'composition',
];

export function normalizeTagText(tag) {
  return String(tag || '')
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function tagKey(tag) {
  return normalizeTagText(tag);
}

function increment(map, key, amount = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + amount);
}

function sortedEntries(map, limit = 25) {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function loadTaxonomy(path = 'metadata/taxonomy.json') {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function buildTaxonomyIndex(taxonomy) {
  const blockedTags = new Set((taxonomy.blockedTags || []).map(tagKey));
  const genericTags = new Set((taxonomy.genericTags || []).map(tagKey));
  const globalSynonyms = new Map();
  const facetLookup = new Map();
  const canonicalByKey = new Map();

  for (const [from, to] of Object.entries(taxonomy.synonyms || {})) {
    globalSynonyms.set(tagKey(from), String(to).trim());
  }

  for (const [facet, facetDef] of Object.entries(taxonomy.facets || {})) {
    for (const [canonical, aliases] of Object.entries(facetDef.values || {})) {
      const canonicalKey = tagKey(canonical);
      const entry = { canonical, facet };
      facetLookup.set(canonicalKey, entry);
      canonicalByKey.set(canonicalKey, canonical);
      for (const alias of aliases || []) {
        facetLookup.set(tagKey(alias), entry);
      }
    }
  }

  return {
    blockedTags,
    genericTags,
    globalSynonyms,
    facetLookup,
    canonicalByKey,
    requiredFacets: DEFAULT_REQUIRED_FACETS,
  };
}

export function classifyTag(rawTag, index) {
  const raw = String(rawTag || '').trim();
  const normalized = tagKey(raw);
  if (!normalized) {
    return {
      raw,
      normalized,
      canonical: '',
      action: 'empty',
      facet: null,
      reason: 'empty tag',
    };
  }

  if (index.blockedTags.has(normalized)) {
    return {
      raw,
      normalized,
      canonical: normalized,
      action: 'blocked',
      facet: null,
      reason: 'blocked or too vague',
    };
  }

  const rawSynonymTarget = index.globalSynonyms.get(normalized);
  const synonymTarget = rawSynonymTarget && tagKey(rawSynonymTarget) !== normalized
    ? rawSynonymTarget
    : null;
  const lookupKey = synonymTarget ? tagKey(synonymTarget) : normalized;
  const facetMatch = index.facetLookup.get(lookupKey);

  if (facetMatch) {
    const action = tagKey(facetMatch.canonical) === normalized && !synonymTarget
      ? 'keep'
      : 'normalize';
    return {
      raw,
      normalized,
      canonical: facetMatch.canonical,
      action,
      facet: facetMatch.facet,
      reason: action === 'keep' ? 'controlled tag' : 'synonym or variant',
    };
  }

  if (synonymTarget) {
    return {
      raw,
      normalized,
      canonical: synonymTarget,
      action: 'normalize',
      facet: null,
      reason: 'global synonym',
    };
  }

  if (index.genericTags.has(normalized)) {
    return {
      raw,
      normalized,
      canonical: normalized,
      action: 'generic',
      facet: null,
      reason: 'generic low-signal tag',
    };
  }

  if (raw.includes(':') || raw.includes('/')) {
    return {
      raw,
      normalized,
      canonical: normalized,
      action: 'review',
      facet: null,
      reason: 'compound or prefixed tag should become plain searchable tags',
    };
  }

  return {
    raw,
    normalized,
    canonical: normalized,
    action: 'unmapped',
    facet: null,
    reason: 'not in taxonomy yet',
  };
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return unique(tags.map(tag => String(tag || '').trim()).filter(Boolean));
}

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return unique(values.map(value => String(value || '').trim()).filter(Boolean));
}

function itemIdentifier(item) {
  return item.eagle_id || item.id || item.raw?.id || '';
}

function itemName(item) {
  return item.name || item.title || item.raw?.name || '';
}

function itemAnnotation(item) {
  return String(item.annotation || item.raw?.annotation || '').trim();
}

export function auditItem(item, index, taxonomy) {
  const tags = cleanTags(item.tags || item.raw?.tags || []);
  const classifications = tags.map(tag => classifyTag(tag, index));
  const facetSet = new Set(classifications.map(c => c.facet).filter(Boolean));
  const missingFacets = index.requiredFacets.filter(facet => !facetSet.has(facet));
  const hasAnnotation = itemAnnotation(item).length > 0;
  const tagPolicy = taxonomy.tagCountPolicy || {};
  const minTags = Number(tagPolicy.minimum || 5);
  const idealMin = Number(tagPolicy.idealMin || 8);
  const maxTags = Number(tagPolicy.maximum || 25);
  const actions = classifications.map(c => c.action);

  const issues = [];
  if (tags.length === 0) issues.push('untagged');
  else if (tags.length < minTags) issues.push('below_minimum_tags');
  if (tags.length > 0 && tags.length < idealMin) issues.push('thin_tags');
  if (tags.length > maxTags) issues.push('too_many_tags');
  if (!hasAnnotation) issues.push('missing_description');
  if (actions.includes('blocked')) issues.push('blocked_or_vague_tags');
  if (actions.includes('generic')) issues.push('generic_tags');
  if (actions.includes('normalize')) issues.push('normalization_candidates');
  if (actions.includes('review')) issues.push('prefixed_or_review_tags');
  if (actions.includes('unmapped')) issues.push('unmapped_tags');
  if (missingFacets.length > 0) issues.push('missing_core_facets');
  if (tags.length > 0 && classifications.every(c => ['blocked', 'generic'].includes(c.action))) {
    issues.push('generic_only');
  }

  let score = 100;
  if (tags.length === 0) score -= 35;
  else if (tags.length < minTags) score -= 18;
  if (tags.length > 0 && tags.length < idealMin) score -= 8;
  if (tags.length > maxTags) score -= 10;
  if (!hasAnnotation) score -= 12;
  score -= Math.min(20, missingFacets.length * 3);
  score -= classifications.filter(c => c.action === 'blocked').length * 8;
  score -= classifications.filter(c => c.action === 'generic').length * 4;
  score -= Math.min(10, classifications.filter(c => c.action === 'unmapped').length);
  score -= Math.min(8, classifications.filter(c => c.action === 'normalize').length * 2);
  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    eagle_id: itemIdentifier(item),
    name: itemName(item),
    ext: item.ext || item.raw?.ext || '',
    tags,
    folders: cleanArray(item.folders || item.raw?.folders || []),
    annotation_present: hasAnnotation,
    tag_count: tags.length,
    score,
    issues: unique(issues),
    missing_facets: missingFacets,
    tag_classifications: classifications,
  };
}

export function auditItems(items, taxonomy) {
  const index = buildTaxonomyIndex(taxonomy);
  const activeItems = items.filter(item => !item.is_deleted && !item.raw?.isDeleted);
  const itemAudits = activeItems.map(item => auditItem(item, index, taxonomy));

  const issueCounts = new Map();
  const tagCounts = new Map();
  const actionCounts = new Map();
  const facetCoverage = new Map();
  const facetItemCoverage = new Map();
  const missingFacetCounts = new Map();
  const normalizationCounts = new Map();
  const genericCounts = new Map();
  const blockedCounts = new Map();
  const unmappedCounts = new Map();

  for (const audit of itemAudits) {
    for (const issue of audit.issues) increment(issueCounts, issue);
    for (const facet of audit.missing_facets || []) increment(missingFacetCounts, facet);
    const itemFacets = new Set();
    for (const classification of audit.tag_classifications) {
      increment(tagCounts, classification.normalized);
      increment(actionCounts, classification.action);
      if (classification.facet) {
        increment(facetCoverage, classification.facet);
        itemFacets.add(classification.facet);
      }
      if (classification.action === 'normalize') {
        increment(normalizationCounts, `${classification.raw} -> ${classification.canonical}`);
      }
      if (classification.action === 'generic') increment(genericCounts, classification.normalized);
      if (classification.action === 'blocked') increment(blockedCounts, classification.normalized);
      if (classification.action === 'unmapped') increment(unmappedCounts, classification.normalized);
    }
    for (const facet of itemFacets) increment(facetItemCoverage, facet);
  }

  const scores = itemAudits.map(audit => audit.score);
  const averageScore = scores.length
    ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : 0;

  const summary = {
    generated_at: new Date().toISOString(),
    taxonomy_version: taxonomy.version || null,
    total_rows: items.length,
    active_items: activeItems.length,
    average_score: averageScore,
    tagged_items: itemAudits.filter(audit => audit.tag_count > 0).length,
    untagged_items: itemAudits.filter(audit => audit.tag_count === 0).length,
    missing_description_items: itemAudits.filter(audit => !audit.annotation_present).length,
    issue_counts: Object.fromEntries(Array.from(issueCounts.entries()).sort()),
    tag_action_counts: Object.fromEntries(Array.from(actionCounts.entries()).sort()),
    top_tags: sortedEntries(tagCounts, 40),
    top_normalization_candidates: sortedEntries(normalizationCounts, 40),
    top_generic_tags: sortedEntries(genericCounts, 30),
    top_blocked_tags: sortedEntries(blockedCounts, 30),
    top_unmapped_tags: sortedEntries(unmappedCounts, 60),
    required_facets: index.requiredFacets,
    facet_coverage: Object.fromEntries(Array.from(facetCoverage.entries()).sort()),
    facet_item_coverage: Object.fromEntries(Array.from(facetItemCoverage.entries()).sort()),
    missing_facet_counts: Object.fromEntries(Array.from(missingFacetCounts.entries()).sort()),
    core_facet_coverage: index.requiredFacets.map(facet => {
      const itemsWithFacet = facetItemCoverage.get(facet) || 0;
      const missingItems = missingFacetCounts.get(facet) || 0;
      const coveragePct = activeItems.length
        ? Math.round((itemsWithFacet / activeItems.length) * 100)
        : 0;
      return {
        facet,
        items_with_facet: itemsWithFacet,
        missing_items: missingItems,
        coverage_pct: coveragePct,
      };
    }),
  };

  const weakItems = [...itemAudits]
    .sort((a, b) => a.score - b.score || b.issues.length - a.issues.length || a.name.localeCompare(b.name))
    .slice(0, 100)
    .map(audit => ({
      eagle_id: audit.eagle_id,
      name: audit.name,
      score: audit.score,
      issues: audit.issues,
      tags: audit.tags,
      missing_facets: audit.missing_facets,
    }));

  return {
    generated_at: summary.generated_at,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary,
    weak_items: weakItems,
    items: itemAudits,
  };
}

export function snapshotRows(items) {
  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source: 'supabase:eagle_items',
    row_count: items.length,
    rows: items.map(item => ({
      eagle_id: itemIdentifier(item),
      name: itemName(item),
      ext: item.ext || item.raw?.ext || '',
      size: item.size ?? item.raw?.size ?? null,
      width: item.width ?? item.raw?.width ?? null,
      height: item.height ?? item.raw?.height ?? null,
      url: item.url || item.raw?.url || '',
      annotation: item.annotation || item.raw?.annotation || '',
      tags: cleanTags(item.tags || item.raw?.tags || []),
      folders: cleanArray(item.folders || item.raw?.folders || []),
      is_deleted: Boolean(item.is_deleted || item.raw?.isDeleted),
      synced_at: item.synced_at || null,
      raw: item.raw || {},
    })),
  };
}

export function formatAuditMarkdown(report) {
  const { summary } = report;
  const lines = [];
  lines.push('# Eagle Metadata Audit');
  lines.push('');
  lines.push(`Generated: ${summary.generated_at}`);
  lines.push(`Taxonomy: ${summary.taxonomy_version || 'unknown'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Active items: ${summary.active_items}`);
  lines.push(`- Average metadata score: ${summary.average_score}/100`);
  lines.push(`- Tagged items: ${summary.tagged_items}`);
  lines.push(`- Untagged items: ${summary.untagged_items}`);
  lines.push(`- Missing descriptions/annotations: ${summary.missing_description_items}`);
  lines.push('');
  lines.push('## Issue Counts');
  lines.push('');
  for (const [issue, count] of Object.entries(summary.issue_counts)) {
    lines.push(`- ${issue}: ${count}`);
  }
  lines.push('');
  lines.push('## Core Facet Coverage');
  lines.push('');
  lines.push('| Facet | Items with facet | Missing items | Coverage |');
  lines.push('| --- | ---: | ---: | ---: |');
  for (const item of summary.core_facet_coverage || []) {
    lines.push(`| ${item.facet} | ${item.items_with_facet} | ${item.missing_items} | ${item.coverage_pct}% |`);
  }
  lines.push('');
  lines.push('## Tag Classification');
  lines.push('');
  for (const [action, count] of Object.entries(summary.tag_action_counts)) {
    lines.push(`- ${action}: ${count}`);
  }
  lines.push('');
  lines.push('## Top Normalization Candidates');
  lines.push('');
  for (const item of summary.top_normalization_candidates.slice(0, 20)) {
    lines.push(`- ${item.value}: ${item.count}`);
  }
  lines.push('');
  lines.push('## Top Blocked Or Vague Tags');
  lines.push('');
  for (const item of summary.top_blocked_tags.slice(0, 20)) {
    lines.push(`- ${item.value}: ${item.count}`);
  }
  lines.push('');
  lines.push('## Top Unmapped Tags');
  lines.push('');
  for (const item of summary.top_unmapped_tags.slice(0, 30)) {
    lines.push(`- ${item.value}: ${item.count}`);
  }
  lines.push('');
  lines.push('## Weakest Items');
  lines.push('');
  lines.push('| Score | Name | Issues | Tags |');
  lines.push('| ---: | --- | --- | --- |');
  for (const item of report.weak_items.slice(0, 30)) {
    const name = String(item.name || item.eagle_id || '').replace(/\|/g, '\\|');
    const issues = item.issues.join(', ').replace(/\|/g, '\\|');
    const tags = item.tags.slice(0, 12).join(', ').replace(/\|/g, '\\|');
    lines.push(`| ${item.score} | ${name} | ${issues} | ${tags} |`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function writeJson(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

export function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
