import { eagleItemToAssetRow, eagleLibraryToRow } from './catalog.js';

export async function syncEagleToSupabase({
  eagle,
  supabase,
  limit = 100,
  pageSize = 100,
  includeThumbnails = false,
  log = console.log,
}) {
  const libraryInfo = await eagle.libraryInfo().catch(() => null);
  const libraryRow = eagleLibraryToRow(libraryInfo);
  await supabase.upsert('eagle_libraries', [libraryRow], { onConflict: 'library_id' });

  let synced = 0;
  let offset = 0;
  const max = Math.max(1, limit);
  const size = Math.max(1, Math.min(pageSize, 500));

  while (synced < max) {
    const remaining = max - synced;
    const page = await eagle.listItems({ limit: Math.min(size, remaining), offset });
    if (!page.items.length) break;

    const rows = [];
    for (const item of page.items) {
      const thumbnailPath = includeThumbnails ? await eagle.getThumbnailPath(item.id) : null;
      rows.push(eagleItemToAssetRow(item, { libraryId: libraryRow.library_id, thumbnailPath }));
    }

    await supabase.upsert('eagle_assets', rows, { onConflict: 'eagle_id' });
    synced += rows.length;
    offset += page.items.length;
    log(`Synced ${synced} item(s) to Supabase`);

    if (page.items.length < Math.min(size, remaining)) break;
  }

  return { synced, library: libraryRow };
}
