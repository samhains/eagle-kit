export function eagleItemToAssetRow(item, { libraryId = null, thumbnailPath = null, generatedTags, aiDescription, facets } = {}) {
  const eagleTags = normalizeTags(item.tags);
  const cleanGeneratedTags = normalizeTags(generatedTags);
  const folders = normalizeFolders(item.folders || item.folderIds || item.foldersId);

  return {
    eagle_id: item.id,
    library_id: libraryId,
    name: item.name || null,
    extension: item.ext || item.extension || null,
    file_path: item.filePath || item.path || item.url || null,
    thumbnail_path: thumbnailPath || item.thumbnailPath || null,
    source_url: item.website || item.sourceUrl || item.sourceURL || null,
    width: numberOrNull(item.width),
    height: numberOrNull(item.height),
    size_bytes: numberOrNull(item.size),
    rating: numberOrNull(item.star || item.rating),
    folders,
    eagle_tags: eagleTags,
    generated_tags: cleanGeneratedTags,
    all_tags: mergeTags(eagleTags, cleanGeneratedTags),
    annotation: item.annotation || null,
    ai_description: aiDescription || null,
    facets: facets || {},
    raw_metadata: item,
    is_deleted: Boolean(item.isDeleted),
    eagle_created_at: toIsoOrNull(item.btime || item.createdAt || item.created_at),
    eagle_updated_at: toIsoOrNull(item.mtime || item.modifiedAt || item.updatedAt || item.updated_at),
    synced_at: new Date().toISOString(),
  };
}

function mergeTags(...tagGroups) {
  return normalizeTags(tagGroups.flat());
}

export function eagleLibraryToRow(info) {
  const libraryId = info?.id || info?.path || info?.name || 'default';
  return {
    library_id: String(libraryId),
    name: info?.name || null,
    path: info?.path || null,
    raw_metadata: info || {},
    synced_at: new Date().toISOString(),
  };
}

export async function collectEagleItems(eagle, { limit = 100, pageSize = 100, selected = false } = {}) {
  const items = [];
  let offset = 0;
  const max = Math.max(1, limit);
  const size = Math.max(1, Math.min(pageSize, 500));

  while (items.length < max) {
    const remaining = max - items.length;
    const page = await eagle.listItems({
      selected,
      offset,
      limit: Math.min(size, remaining),
    });

    if (!page.items.length) break;
    items.push(...page.items);
    if (page.items.length < Math.min(size, remaining)) break;
    offset += page.items.length;
  }

  return items;
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const normalized = [];
  for (const tag of tags) {
    const clean = String(tag).trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    normalized.push(clean);
  }
  return normalized;
}

function normalizeFolders(folders) {
  if (!Array.isArray(folders)) return [];
  return folders
    .map((folder) => {
      if (typeof folder === 'string') return folder;
      return folder?.name || folder?.id || '';
    })
    .map((folder) => String(folder).trim())
    .filter(Boolean);
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toIsoOrNull(value) {
  if (!value) return null;
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}
