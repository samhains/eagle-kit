import { readFileSync } from 'node:fs';

export function loadTaxonomy(path = new URL('../metadata/taxonomy.json', import.meta.url)) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function normalizeTag(tag, taxonomy = loadTaxonomy()) {
  const clean = String(tag || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!clean) return '';
  return taxonomy.synonyms?.[clean] || clean;
}

export function normalizeTagList(tags, taxonomy = loadTaxonomy()) {
  const seen = new Set();
  const normalized = [];
  for (const tag of tags || []) {
    const clean = normalizeTag(tag, taxonomy);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    normalized.push(clean);
  }
  return normalized;
}

export function classifyTags(tags, taxonomy = loadTaxonomy()) {
  const normalizedTags = normalizeTagList(tags, taxonomy);
  const facets = Object.fromEntries(Object.keys(taxonomy.facets).map((facet) => [facet, []]));
  const matched = new Set();

  for (const tag of normalizedTags) {
    for (const [facet, values] of Object.entries(taxonomy.facets)) {
      if (values.includes(tag)) {
        facets[facet].push(tag);
        matched.add(tag);
      }
    }
  }

  const unmatched = normalizedTags.filter((tag) => !matched.has(tag));
  return { tags: normalizedTags, facets, unmatched };
}

export function flattenFacets(facets) {
  return Object.values(facets || {}).flat().filter(Boolean);
}
