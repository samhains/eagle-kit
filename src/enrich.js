const MARKER_TAG = 'ai:eagle-kit';
const AI_BLOCK_PREFIX = 'AI description:';

export async function enrichItems({ eagle, vision, items, apply = false, log = console.log }) {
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

      if (apply) {
        await eagle.updateItem({ id: item.id, tags: mergedTags, annotation });
      }

      results.push({
        id: item.id,
        name,
        ok: true,
        applied: apply,
        addedTags: mergedTags.filter((tag) => !(item.tags || []).includes(tag)),
        description: analysis.description,
        interior: analysis.interior,
        confidence: analysis.confidence,
      });
    } catch (error) {
      results.push({ id: item.id, name, ok: false, error: error.message });
    }
  }

  return results;
}

export function normalizeAnalysis(analysis) {
  const rawTags = Array.isArray(analysis.tags) ? analysis.tags : [];
  const tags = rawTags
    .map((tag) => String(tag).trim().toLowerCase())
    .filter(Boolean)
    .filter((tag) => tag.length <= 40);

  if (analysis.interior === true && !tags.includes('interior')) {
    tags.unshift('interior');
  }

  return {
    description: String(analysis.description || '').trim().slice(0, 240),
    tags,
    interior: analysis.interior === true,
    confidence: Number.isFinite(Number(analysis.confidence)) ? Number(analysis.confidence) : null,
  };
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
