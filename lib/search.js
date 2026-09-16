import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { buildTaxonomyIndex, classifyTag } from './audit.js';

function normalize(value) {
  return String(value || '')
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return unique(values.map(value => String(value || '').trim()).filter(Boolean));
}

function rowId(row) {
  return row?.eagle_id || row?.id || row?.raw?.id || '';
}

function rowName(row) {
  return row?.name || row?.title || row?.raw?.name || '';
}

function flattenFacetValues(facets = {}) {
  const values = [];
  for (const [facet, value] of Object.entries(facets || {})) {
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      if (!item) continue;
      values.push({ facet, value: String(item) });
    }
  }
  return values;
}

function addFacetValue(facets, facet, value) {
  if (!facet || !value) return facets;
  const current = cleanArray(facets[facet] || []);
  facets[facet] = unique([...current, String(value)]);
  return facets;
}

function mergeFacets(...sources) {
  const facets = {};
  for (const source of sources) {
    for (const { facet, value } of flattenFacetValues(source || {})) {
      addFacetValue(facets, facet, value);
    }
  }
  return facets;
}

function buildBaselineFacets(tags, taxonomyIndex = null) {
  if (!taxonomyIndex) return {};
  const facets = {};
  for (const tag of cleanArray(tags)) {
    const classification = classifyTag(tag, taxonomyIndex);
    if (!classification.facet) continue;
    if (!['keep', 'normalize'].includes(classification.action)) continue;
    addFacetValue(facets, classification.facet, classification.canonical);
  }
  return facets;
}

function proposalStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'pending';
}

export function findLatestProposalPath(reportDir = 'reports') {
  if (!existsSync(reportDir)) return '';
  return readdirSync(reportDir)
    .filter(name => /^eagle-ai-proposal-run-.*\.json$/.test(name))
    .filter(name => !name.includes('-dry-'))
    .map(name => join(reportDir, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs || a.localeCompare(b))
    .at(-1) || '';
}

function proposalHasAcceptedMetadata(run) {
  const provider = normalize(run?.provider);
  const model = normalize(run?.model);
  if (provider.includes('fixture') || model.includes('fixture')) return false;
  const accepted = new Set(['approved', 'edited', 'applied']);
  return (run?.proposals || []).some(entry => {
    const proposal = entry.proposal;
    if (!proposal) return false;
    const status = proposalStatus(entry);
    return accepted.has(status);
  });
}

export function findReviewedProposalPaths(reportDir = 'reports') {
  if (!existsSync(reportDir)) return [];
  return readdirSync(reportDir)
    .filter(name => /^eagle-ai-proposal-run-.*-reviewed\.json$/.test(name))
    .filter(name => !name.includes('-dry-'))
    .map(name => join(reportDir, name))
    .filter(path => {
      try {
        return proposalHasAcceptedMetadata(loadJson(path));
      } catch {
        return false;
      }
    })
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs || a.localeCompare(b));
}

export function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function buildEnrichmentMap(proposalRuns = [], { includePending = false } = {}) {
  const map = new Map();
  const accepted = new Set(['approved', 'edited', 'applied']);

  for (const run of proposalRuns.filter(Boolean)) {
    for (const entry of run.proposals || []) {
      const proposal = entry.proposal;
      if (!proposal) continue;
      const status = proposalStatus(entry);
      if (!includePending && !accepted.has(status)) continue;
      const eagleId = proposal.eagle_id || entry.eagle_id;
      if (!eagleId) continue;
      const enrichment = {
        descriptions: [],
        tags: [],
        safe_tags: [],
        review_tags: [],
        facets: {},
        cleanup_suggestions: [],
        statuses: [],
      };

      if (proposal.description) enrichment.descriptions.push(proposal.description);
      enrichment.tags.push(...cleanArray(proposal.proposed_tags));
      enrichment.safe_tags.push(...cleanArray(proposal.safe_auto_tags));
      enrichment.review_tags.push(...cleanArray(proposal.review_tags));
      enrichment.cleanup_suggestions.push(...(proposal.cleanup_suggestions || []));
      enrichment.statuses.push(status);

      for (const [facet, value] of Object.entries(proposal.facets || {})) {
        const next = Array.isArray(value) ? cleanArray(value) : cleanArray([value]);
        enrichment.facets[facet] = next;
      }

      map.set(eagleId, enrichment);
    }
  }

  for (const [eagleId, enrichment] of map.entries()) {
    map.set(eagleId, {
      ...enrichment,
      descriptions: unique(enrichment.descriptions),
      tags: unique(enrichment.tags),
      safe_tags: unique(enrichment.safe_tags),
      review_tags: unique(enrichment.review_tags),
      cleanup_suggestions: enrichment.cleanup_suggestions,
      statuses: unique(enrichment.statuses),
    });
  }

  return map;
}

export function buildSearchIndex({
  snapshot,
  proposalRuns = [],
  includePending = false,
  taxonomy = null,
} = {}) {
  const enrichments = buildEnrichmentMap(proposalRuns, { includePending });
  const taxonomyIndex = taxonomy ? buildTaxonomyIndex(taxonomy) : null;
  return (snapshot.rows || [])
    .filter(row => !row.is_deleted && !row.raw?.isDeleted)
    .map(row => {
      const eagleId = rowId(row);
      const enrichment = enrichments.get(eagleId) || {};
      const eagleTags = cleanArray(row.tags || row.raw?.tags);
      const baselineFacets = buildBaselineFacets(eagleTags, taxonomyIndex);
      const safeTags = cleanArray(enrichment.safe_tags);
      const reviewTags = cleanArray(enrichment.review_tags);
      const enrichedTags = unique([
        ...safeTags,
        ...reviewTags,
        ...cleanArray(enrichment.tags),
      ]);
      const facets = mergeFacets(baselineFacets, enrichment.facets || {});
      const facetValues = flattenFacetValues(facets);
      const descriptions = cleanArray(enrichment.descriptions);
      const folders = cleanArray(row.folders || row.raw?.folders);
      const annotation = String(row.annotation || row.raw?.annotation || '').trim();
      const parts = [
        rowName(row),
        annotation,
        ...eagleTags,
        ...folders,
        ...enrichedTags,
        ...descriptions,
        ...facetValues.flatMap(item => [item.facet, item.value]),
      ];

      return {
        eagle_id: eagleId,
        name: rowName(row),
        ext: row.ext || row.raw?.ext || '',
        width: row.width ?? row.raw?.width ?? null,
        height: row.height ?? row.raw?.height ?? null,
        url: row.url || row.raw?.url || '',
        annotation,
        folders,
        eagle_tags: eagleTags,
        enriched_tags: enrichedTags,
        safe_tags: safeTags,
        review_tags: reviewTags,
        baseline_facets: baselineFacets,
        facets,
        descriptions,
        cleanup_suggestions: enrichment.cleanup_suggestions || [],
        enrichment_statuses: enrichment.statuses || [],
        search_text: parts.map(normalize).join(' '),
      };
    });
}

function parseQueryTerms(query) {
  return unique(normalize(query).split(' ').filter(Boolean));
}

function hasTag(tags, term) {
  return tags.some(tag => normalize(tag) === term);
}

function textIncludes(value, term) {
  return normalize(value).includes(term);
}

function scoreDocument(doc, terms, phrase) {
  let score = 0;
  const matched = new Set();
  const normalizedPhrase = normalize(phrase);
  const facetValues = flattenFacetValues(doc.facets);

  if (normalizedPhrase && doc.search_text.includes(normalizedPhrase)) score += 15;
  if (normalizedPhrase && hasTag(doc.safe_tags, normalizedPhrase)) score += 25;
  if (normalizedPhrase && hasTag(doc.review_tags, normalizedPhrase)) score += 16;
  if (normalizedPhrase && hasTag(doc.enriched_tags, normalizedPhrase)) score += 12;
  if (normalizedPhrase && hasTag(doc.eagle_tags, normalizedPhrase)) score += 18;
  if (normalizedPhrase && facetValues.some(item => normalize(item.value) === normalizedPhrase)) score += 18;

  for (const term of terms) {
    let termScore = 0;
    if (hasTag(doc.safe_tags, term)) termScore += 12;
    if (hasTag(doc.review_tags, term)) termScore += 6;
    if (hasTag(doc.enriched_tags, term)) termScore += 3;
    if (hasTag(doc.eagle_tags, term)) termScore += 9;
    if (facetValues.some(item => normalize(item.value) === term || normalize(item.facet) === term)) termScore += 8;
    if (textIncludes(doc.name, term)) termScore += 5;
    if (doc.descriptions.some(description => textIncludes(description, term))) termScore += 5;
    if (textIncludes(doc.annotation, term)) termScore += 3;
    if (doc.folders.some(folder => textIncludes(folder, term))) termScore += 1;
    if (!termScore && doc.search_text.includes(term)) termScore += 1;
    if (termScore > 0) matched.add(term);
    score += termScore;
  }

  if (doc.enriched_tags.length > 0) score += 3;
  if (doc.descriptions.length > 0) score += 2;

  return { score, matched_terms: Array.from(matched) };
}

function passesFilters(doc, {
  tags = [],
  safeTags = [],
  reviewTags = [],
  facets = [],
} = {}) {
  const allTags = [...doc.eagle_tags, ...doc.enriched_tags].map(normalize);
  for (const tag of tags.map(normalize).filter(Boolean)) {
    if (!allTags.includes(tag)) return false;
  }
  const safe = (doc.safe_tags || []).map(normalize);
  for (const tag of safeTags.map(normalize).filter(Boolean)) {
    if (!safe.includes(tag)) return false;
  }
  const review = (doc.review_tags || []).map(normalize);
  for (const tag of reviewTags.map(normalize).filter(Boolean)) {
    if (!review.includes(tag)) return false;
  }

  for (const filter of facets) {
    const [facet, ...rest] = String(filter || '').split(':');
    const wanted = normalize(rest.join(':'));
    if (!facet || !wanted) continue;
    const values = cleanArray(doc.facets[facet] || []).map(normalize);
    if (!values.includes(wanted)) return false;
  }

  return true;
}

export function searchIndex(index, {
  query = '',
  limit = 20,
  requireAllTerms = false,
  tags = [],
  safeTags = [],
  reviewTags = [],
  facets = [],
} = {}) {
  const terms = parseQueryTerms(query);
  return index
    .filter(doc => passesFilters(doc, { tags, safeTags, reviewTags, facets }))
    .map(doc => ({ ...doc, ...scoreDocument(doc, terms, query) }))
    .filter(doc => {
      if (!terms.length) return true;
      if (requireAllTerms) return terms.every(term => doc.matched_terms.includes(term));
      return doc.score > 0;
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, Math.max(0, limit));
}

export function formatSearchResults(results, { query = '' } = {}) {
  const lines = [];
  lines.push(`Found ${results.length} result${results.length === 1 ? '' : 's'}${query ? ` for "${query}"` : ''}.`);
  for (const [index, result] of results.entries()) {
    const dimensions = result.width && result.height ? ` ${result.width}x${result.height}` : '';
    lines.push('');
    lines.push(`${index + 1}. ${result.eagle_id} ${result.name}${dimensions} score=${result.score}`);
    if (result.eagle_tags?.length) lines.push(`   eagle tags: ${result.eagle_tags.slice(0, 18).join(', ')}`);
    if (result.safe_tags?.length) lines.push(`   safe tags: ${result.safe_tags.slice(0, 18).join(', ')}`);
    if (result.review_tags?.length) lines.push(`   review tags: ${result.review_tags.slice(0, 18).join(', ')}`);
    const facetPreview = flattenFacetValues(result.facets)
      .slice(0, 10)
      .map(item => `${item.facet}=${item.value}`);
    if (facetPreview.length) lines.push(`   facets: ${facetPreview.join('; ')}`);
    const description = result.descriptions[0] || result.annotation;
    if (description) lines.push(`   note: ${description.slice(0, 220)}`);
  }
  return lines.join('\n');
}
