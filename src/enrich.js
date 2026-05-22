const MARKER_TAG = 'ai:eagle-kit';
const AI_BLOCK_PREFIX = 'AI description:';

export async function enrichItems({
  eagle,
  vision,
  items,
  apply = false,
  minApplyConfidence = 0,
  forceApply = false,
  log = console.log,
}) {
  const results = [];

  for (const item of items) {
    const name = item.name || item.id;
    log(`Analyzing ${name}`);

    const thumbnailPath = await eagle.getThumbnailPath(item.id);
    if (!thumbnailPath) {
      results.push({ id: item.id, name, ok: false, error: 'No thumbnail path returned by Eagle.' });
      continue;
    }

    try {
      const analysis = normalizeAnalysis(await vision.describeImage({ imagePath: thumbnailPath, item }));
      const mergedTags = mergeTags(item.tags || [], analysis.tags);
      const annotation = mergeAnnotation(item.annotation || '', analysis.description);
      const canApply = apply && (forceApply || shouldApplyAnalysis(analysis, minApplyConfidence));

      if (canApply) {
        await eagle.updateItem({ id: item.id, tags: mergedTags, annotation });
      }

      results.push({
        id: item.id,
        name,
        ok: true,
        applied: canApply,
        addedTags: mergedTags.filter((tag) => !(item.tags || []).includes(tag)),
        proposedTags: analysis.tags,
        finalTags: mergedTags,
        finalAnnotation: annotation,
        description: analysis.description,
        facets: analysis.facets,
        interior: analysis.interior,
        confidence: analysis.confidence,
        reviewNeeded: analysis.reviewNeeded,
        skippedApplyReason: apply && !canApply ? applySkipReason(analysis, minApplyConfidence) : null,
        rawAnalysis: analysis.raw,
      });
    } catch (error) {
      results.push({ id: item.id, name, ok: false, error: error.message });
    }
  }

  return results;
}

export function normalizeAnalysis(analysis) {
  const rawTags = Array.isArray(analysis.tags) ? analysis.tags : [];
  const facets = normalizeFacets(analysis.facets || {});
  const facetTags = Object.values(facets).flat();
  const tags = dedupeTags([...rawTags, ...facetTags]
    .map((tag) => String(tag).trim().toLowerCase())
    .filter(Boolean)
    .filter((tag) => tag.length <= 40));

  if (analysis.interior === true && !tags.includes('interior')) {
    tags.unshift('interior');
  }

  return {
    description: String(analysis.description || '').trim().slice(0, 240),
    tags,
    facets,
    interior: analysis.interior === true,
    confidence: Number.isFinite(Number(analysis.confidence)) ? Number(analysis.confidence) : null,
    reviewNeeded: analysis.review_needed === true || analysis.reviewNeeded === true,
    raw: analysis,
  };
}

function dedupeTags(tags) {
  const seen = new Set();
  const deduped = [];
  for (const tag of tags) {
    if (seen.has(tag)) continue;
    seen.add(tag);
    deduped.push(tag);
  }
  return deduped;
}

function normalizeFacets(facets) {
  const normalized = {};
  for (const [key, value] of Object.entries(facets)) {
    const cleanKey = key.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    normalized[cleanKey] = Array.isArray(value)
      ? value.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean)
      : [];
  }
  return normalized;
}

function shouldApplyAnalysis(analysis, minConfidence) {
  if (analysis.reviewNeeded) return false;
  if (analysis.confidence === null) return minConfidence <= 0;
  return analysis.confidence >= minConfidence;
}

function applySkipReason(analysis, minConfidence) {
  if (analysis.reviewNeeded) return 'review_needed';
  if (analysis.confidence !== null && analysis.confidence < minConfidence) {
    return `confidence_below_${minConfidence}`;
  }
  return 'not_applied';
}

export function mergeTags(existing, generated) {
  const seen = new Set();
  const tags = [];

  for (const tag of [...existing, MARKER_TAG, ...generated]) {
    const clean = String(tag).trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    tags.push(clean);
  }

  return tags;
}

export function mergeAnnotation(existing, description) {
  const cleanDescription = String(description || '').trim();
  if (!cleanDescription) return existing;
  const withoutOldBlock = existing
    .split(/\n{2,}/)
    .filter((block) => !block.trim().startsWith(AI_BLOCK_PREFIX))
    .join('\n\n')
    .trim();
  const aiBlock = `${AI_BLOCK_PREFIX} ${cleanDescription}`;
  return withoutOldBlock ? `${withoutOldBlock}\n\n${aiBlock}` : aiBlock;
}
