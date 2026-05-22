import { classifyTags, flattenFacets, loadTaxonomy, normalizeTagList } from './taxonomy.js';

const GENERIC_TAGS = new Set([
  'image',
  'img',
  'art',
  'reference',
  'misc',
  'other',
  'unknown',
  'nice',
  'cool',
  'good',
  'beautiful',
  'inspiration',
  'ai',
]);

export function auditAssets(assets, { taxonomy = loadTaxonomy(), sampleLimit = 25 } = {}) {
  const itemAudits = assets.map((asset) => auditAsset(asset, taxonomy));
  const summary = summarizeAudits(itemAudits, taxonomy, sampleLimit);
  return {
    taxonomyVersion: taxonomy.version,
    generatedAt: new Date().toISOString(),
    summary,
    items: itemAudits,
  };
}

export function auditAsset(asset, taxonomy = loadTaxonomy()) {
  const eagleTags = normalizeTagList(asset.eagle_tags || asset.tags || [], taxonomy);
  const generatedTags = normalizeTagList(asset.generated_tags || [], taxonomy);
  const allTags = normalizeTagList([...eagleTags, ...generatedTags], taxonomy);
  const classified = classifyTags(allTags, taxonomy);
  const suppliedFacets = asset.facets && typeof asset.facets === 'object' ? asset.facets : {};
  const suppliedFacetTags = normalizeTagList(flattenFacets(suppliedFacets), taxonomy);
  const combinedClassified = classifyTags([...allTags, ...suppliedFacetTags], taxonomy);

  const annotation = String(asset.annotation || '');
  const aiDescription = String(asset.ai_description || '');
  const descriptionText = `${annotation} ${aiDescription}`.trim();
  const descriptionWords = descriptionText ? descriptionText.split(/\s+/).length : 0;
  const facetCoverage = Object.entries(combinedClassified.facets)
    .filter(([, values]) => values.length > 0)
    .map(([facet]) => facet);
  const genericTags = allTags.filter((tag) => GENERIC_TAGS.has(tag));
  const duplicateCount = duplicateTagCount([...(asset.eagle_tags || []), ...(asset.generated_tags || [])], taxonomy);

  const issues = [];
  if (allTags.length === 0) issues.push('missing_tags');
  if (allTags.length > 0 && allTags.length < taxonomy.minimums.goodTagCount) issues.push('thin_tags');
  if (facetCoverage.length === 0) issues.push('missing_facets');
  if (facetCoverage.length > 0 && facetCoverage.length < taxonomy.minimums.goodFacetCount) issues.push('thin_facets');
  if (!descriptionText) issues.push('missing_description');
  if (descriptionText && descriptionWords < taxonomy.minimums.goodDescriptionWords) issues.push('thin_description');
  if (genericTags.length > 0) issues.push('generic_tags');
  if (duplicateCount > 0) issues.push('duplicate_tags');

  const score = scoreAsset({
    allTags,
    facetCoverage,
    descriptionWords,
    genericTags,
    duplicateCount,
    taxonomy,
  });

  return {
    eagle_id: asset.eagle_id || asset.id,
    name: asset.name || null,
    score,
    issues,
    tagCount: allTags.length,
    facetCount: facetCoverage.length,
    facets: combinedClassified.facets,
    matchedTags: combinedClassified.tags.filter((tag) => !combinedClassified.unmatched.includes(tag)),
    unmatchedTags: combinedClassified.unmatched,
    genericTags,
    duplicateCount,
    descriptionWords,
    recommendations: recommend(asset, issues, facetCoverage),
  };
}

function summarizeAudits(itemAudits, taxonomy, sampleLimit) {
  const issueCounts = {};
  const facetCounts = Object.fromEntries(Object.keys(taxonomy.facets).map((facet) => [facet, 0]));
  const tagCounts = new Map();
  const unmatchedCounts = new Map();
  let scoreTotal = 0;

  for (const item of itemAudits) {
    scoreTotal += item.score;
    for (const issue of item.issues) issueCounts[issue] = (issueCounts[issue] || 0) + 1;
    for (const [facet, values] of Object.entries(item.facets)) {
      if (values.length) facetCounts[facet] += 1;
      for (const value of values) tagCounts.set(value, (tagCounts.get(value) || 0) + 1);
    }
    for (const tag of item.unmatchedTags) unmatchedCounts.set(tag, (unmatchedCounts.get(tag) || 0) + 1);
  }

  const needsReview = itemAudits
    .filter((item) => item.score < 70 || item.issues.length > 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, sampleLimit);

  return {
    total: itemAudits.length,
    averageScore: itemAudits.length ? Math.round(scoreTotal / itemAudits.length) : 0,
    issueCounts,
    facetCounts,
    topTags: topEntries(tagCounts, 30),
    topUnmatchedTags: topEntries(unmatchedCounts, 40),
    needsReview,
  };
}

function scoreAsset({ allTags, facetCoverage, descriptionWords, genericTags, duplicateCount, taxonomy }) {
  let score = 0;
  score += Math.min(30, Math.round((allTags.length / taxonomy.minimums.goodTagCount) * 30));
  score += Math.min(35, Math.round((facetCoverage.length / taxonomy.minimums.strongFacetCount) * 35));
  score += Math.min(25, Math.round((descriptionWords / taxonomy.minimums.goodDescriptionWords) * 25));
  score += allTags.length > 0 ? 10 : 0;
  score -= Math.min(15, genericTags.length * 4);
  score -= Math.min(10, duplicateCount * 2);
  return Math.max(0, Math.min(100, score));
}

function recommend(asset, issues, facetCoverage) {
  const recommendations = [];
  if (issues.includes('missing_tags') || issues.includes('thin_tags')) {
    recommendations.push('generate_search_tags');
  }
  if (issues.includes('missing_facets') || issues.includes('thin_facets')) {
    recommendations.push('classify_into_scheme_facets');
  }
  if (issues.includes('missing_description') || issues.includes('thin_description')) {
    recommendations.push('generate_short_visual_description');
  }
  if (issues.includes('generic_tags') || issues.includes('duplicate_tags')) {
    recommendations.push('normalize_existing_tags');
  }
  if (!facetCoverage.includes('subject')) {
    recommendations.push('identify_subject');
  }
  if (!asset.ai_description) {
    recommendations.push('candidate_for_gemini_vision_pass');
  }
  return recommendations;
}

function duplicateTagCount(tags, taxonomy) {
  const seen = new Set();
  let duplicates = 0;
  for (const tag of tags) {
    const clean = normalizeTagList([tag], taxonomy)[0];
    if (!clean) continue;
    if (seen.has(clean)) duplicates += 1;
    seen.add(clean);
  }
  return duplicates;
}

function topEntries(map, limit) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
}
