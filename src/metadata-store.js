import { auditAssets } from './audit.js';

const ASSET_AUDIT_COLUMNS = [
  'eagle_id',
  'name',
  'eagle_tags',
  'generated_tags',
  'all_tags',
  'annotation',
  'ai_description',
  'facets',
].join(',');

export async function fetchAssetsForAudit(supabase, { limit = 1000, pageSize = 500 } = {}) {
  const assets = [];
  const max = Math.max(1, limit);
  const size = Math.max(1, Math.min(pageSize, 1000));
  let offset = 0;

  while (assets.length < max) {
    const rows = await supabase.select('eagle_assets', {
      columns: ASSET_AUDIT_COLUMNS,
      limit: Math.min(size, max - assets.length),
      offset,
      order: 'synced_at.desc',
    });
    if (!Array.isArray(rows) || rows.length === 0) break;
    assets.push(...rows);
    if (rows.length < Math.min(size, max - assets.length + rows.length)) break;
    offset += rows.length;
  }

  return assets;
}

export async function writeTaxonomyToSupabase(supabase, taxonomy, { active = true } = {}) {
  if (active) {
    await supabase.update('eagle_metadata_taxonomies', 'active=eq.true', { active: false });
  }
  await supabase.upsert('eagle_metadata_taxonomies', [{
    version: taxonomy.version,
    taxonomy,
    active,
  }], { onConflict: 'version' });
}

export async function auditSupabaseAssets(supabase, {
  taxonomy,
  limit = 1000,
  pageSize = 500,
  sampleLimit = 25,
} = {}) {
  const assets = await fetchAssetsForAudit(supabase, { limit, pageSize });
  return auditAssets(assets, { taxonomy, sampleLimit });
}

export async function writeAuditToSupabase(supabase, audit) {
  const rows = await supabase.insert('eagle_metadata_audits', [{
    taxonomy_version: audit.taxonomyVersion,
    total_assets: audit.summary.total,
    average_score: audit.summary.averageScore,
    summary: audit.summary,
    report: audit,
  }]);
  return rows?.[0] || null;
}
