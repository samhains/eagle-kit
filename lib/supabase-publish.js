import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

export function supabaseConfig(env = process.env) {
  return {
    url: env.SUPABASE_URL || '',
    key: env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

export function supabaseHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export function readJsonArtifact(path) {
  const raw = readFileSync(path, 'utf8');
  return {
    data: JSON.parse(raw),
    sha256: createHash('sha256').update(raw).digest('hex'),
    bytes: Buffer.byteLength(raw),
  };
}

export async function checkSupabaseTable(table, {
  url,
  key,
  fetchImpl = fetch,
} = {}) {
  if (!url || !key) return { table, ok: false, status: 0, missingConfig: true };
  const endpoint = `${url.replace(/\/$/, '')}/rest/v1/${table}?select=*&limit=1`;
  try {
    const response = await fetchImpl(endpoint, { headers: supabaseHeaders(key) });
    const text = await response.text();
    if (response.ok) return { table, ok: true, status: response.status };
    const missing = text.includes('PGRST205') || text.includes('Could not find the table');
    return { table, ok: false, status: response.status, missing, detail: text.slice(0, 500) };
  } catch (error) {
    return {
      table,
      ok: false,
      status: 0,
      error: error?.message || String(error),
    };
  }
}

export async function metadataDoctor({
  url,
  key,
  fetchImpl = fetch,
  reportDir = 'reports',
} = {}) {
  const tables = [
    'eagle_items',
    'eagle_taxonomies',
    'eagle_metadata_snapshots',
    'eagle_metadata_audits',
    'eagle_metadata_audit_items',
    'eagle_ai_proposal_runs',
    'eagle_ai_proposals',
    'eagle_ai_proposal_tags',
    'eagle_apply_logs',
    'eagle_item_facets',
    'eagle_item_search',
  ];
  const tableChecks = [];
  for (const table of tables) {
    tableChecks.push(await checkSupabaseTable(table, { url, key, fetchImpl }));
  }
  return {
    generated_at: new Date().toISOString(),
    supabase_configured: Boolean(url && key),
    report_dir_present: existsSync(reportDir),
    tables: tableChecks,
  };
}

export function buildTaxonomyPublishRows(taxonomy) {
  return [{
    slug: taxonomy.slug || 'default',
    version: taxonomy.version || 'unknown',
    taxonomy,
    is_active: true,
  }];
}

export function buildSnapshotPublishRows({ snapshot, artifactPath, artifactSha256, artifactBytes, taxonomy }) {
  return [{
    snapshot_type: 'baseline',
    source: snapshot.source || 'supabase:eagle_items',
    taxonomy_slug: taxonomy?.slug || null,
    taxonomy_version: taxonomy?.version || null,
    item_count: Number(snapshot.row_count || snapshot.rows?.length || 0),
    artifact_path: artifactPath,
    summary: {
      generated_at: snapshot.generated_at,
      row_count: snapshot.row_count || snapshot.rows?.length || 0,
      sha256: artifactSha256,
      bytes: artifactBytes,
    },
    snapshot: {
      generated_at: snapshot.generated_at,
      source: snapshot.source || 'supabase:eagle_items',
      row_count: snapshot.row_count || snapshot.rows?.length || 0,
      sha256: artifactSha256,
      artifact_path: artifactPath,
    },
    metadata: {
      storage: 'local-artifact',
      note: 'Full baseline snapshot remains in the artifact file; Supabase stores a checksum and summary to avoid a very large jsonb row.',
    },
  }];
}

export function buildAuditPublishRows({ report, artifactPath, artifactSha256, artifactBytes, taxonomy, includeItems = true }) {
  const audit = {
    taxonomy_slug: taxonomy?.slug || null,
    taxonomy_version: taxonomy?.version || report.summary?.taxonomy_version || null,
    artifact_path: artifactPath,
    summary: {
      ...(report.summary || {}),
      sha256: artifactSha256,
      bytes: artifactBytes,
    },
    weak_items: report.weak_items || [],
    report: {
      summary: report.summary || {},
      weak_items: report.weak_items || [],
      artifact_path: artifactPath,
      sha256: artifactSha256,
      item_count: report.items?.length || 0,
    },
  };

  const items = includeItems
    ? (report.items || []).map(item => ({
      audit_id: '__AUDIT_ID__',
      eagle_id: item.eagle_id,
      name: item.name || null,
      score: item.score,
      issues: item.issues || [],
      missing_facets: item.missing_facets || [],
      tag_count: item.tag_count || 0,
      annotation_present: Boolean(item.annotation_present),
      current_tags: item.tags || [],
      tag_classifications: item.tag_classifications || [],
    }))
    : [];

  return { audit: [audit], items };
}

export function buildProposalPublishRows({ run, artifactPath, artifactSha256, artifactBytes }) {
  const proposalRun = [{
    taxonomy_slug: run.taxonomy_slug || null,
    taxonomy_version: run.taxonomy_version || null,
    provider: run.provider,
    model: run.model,
    prompt_version: run.prompt_version,
    status: run.status === 'prepared' ? 'pending' : run.status,
    selection: {
      artifact_path: artifactPath,
      sha256: artifactSha256,
      bytes: artifactBytes,
      item_count: run.proposals?.length || 0,
    },
    summary: run.review_summary || { item_count: run.proposals?.length || 0 },
    completed_at: run.status === 'completed' ? (run.completed_at || new Date().toISOString()) : null,
  }];

  const proposals = (run.proposals || [])
    .filter(entry => entry.proposal)
    .map((entry, proposal_index) => ({
      proposal_index,
      run_id: '__RUN_ID__',
      eagle_id: entry.proposal.eagle_id || entry.eagle_id,
      current_tags: entry.proposal.current_tags || [],
      proposed_tags: entry.proposal.proposed_tags || [],
      safe_auto_tags: entry.proposal.safe_auto_tags || [],
      review_tags: entry.proposal.review_tags || [],
      facets: entry.proposal.facets || {},
      description: entry.proposal.description || null,
      annotation_suggestion: entry.proposal.annotation_suggestion || null,
      cleanup_suggestions: entry.proposal.cleanup_suggestions || [],
      confidence: entry.proposal.confidence || 0,
      review_needed: entry.proposal.review_needed !== false,
      status: entry.proposal.status || 'pending',
      raw_response: entry.proposal.raw_response || {},
      normalized_response: {
        ...(entry.proposal.normalized_response || {}),
        ...(entry.proposal.review_edits ? { review_edits: entry.proposal.review_edits } : {}),
      },
      reviewed_at: entry.proposal.reviewed_at || null,
      reviewer_note: entry.proposal.reviewer_note || null,
    }));

  const proposalTags = proposals.flatMap(proposal => buildProposalTagRows(proposal));
  const proposalRows = proposals.map(({ proposal_index, ...proposal }) => proposal);

  return { run: proposalRun, proposals: proposalRows, proposalTags };
}

export function buildApplyLogPublishRows({ applyLog, artifactPath, artifactSha256, artifactBytes }) {
  const sourceRows = applyLog.dry_run
    ? (applyLog.planned || [])
    : [
      ...(applyLog.applied || []),
      ...(applyLog.skipped_during_apply || []).map(item => ({
        ...item,
        action: 'skipped_already_present',
        planned_action: item.planned_action || item.action || null,
        eagle_response: item.eagle_response || {
          skipped: true,
          reason: item.reason || 'skipped during apply',
          planned_action: item.planned_action || item.action || null,
        },
      })),
    ];

  return sourceRows.map(item => ({
    proposal_id: item.proposal_id || null,
    eagle_id: item.eagle_id,
    action: applyLog.dry_run ? 'dry_run' : (item.action || 'add_tags'),
    before_tags: item.before_tags || [],
    after_tags: item.after_tags || [],
    applied_tags: item.applied_tags || [],
    removed_tags: item.removed_tags || [],
    skipped_tags: item.skipped_tags || [],
    eagle_response: applyLog.dry_run
      ? {
        dry_run: true,
        artifact_path: artifactPath,
        sha256: artifactSha256,
        bytes: artifactBytes,
        planned_status: item.status || null,
      }
      : (item.eagle_response || {}),
    verification: item.verification || {},
    applied_at: item.applied_at || applyLog.generated_at || new Date().toISOString(),
    verified_at: item.verification?.ok ? (item.applied_at || applyLog.generated_at || null) : null,
  }));
}

function normalizeTag(tag) {
  return String(tag || '')
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function facetForTag(tag, facets = {}) {
  const normalized = normalizeTag(tag);
  for (const [facet, value] of Object.entries(facets || {})) {
    const values = Array.isArray(value) ? value : [value];
    if (values.some(item => normalizeTag(item) === normalized)) return facet;
  }
  return null;
}

function tagRowsForRole(proposal, tags, tagRole) {
  return (tags || []).map(tag => ({
    proposal_id: `__PROPOSAL_ID_${proposal.proposal_index}__`,
    proposal_index: proposal.proposal_index,
    eagle_id: proposal.eagle_id,
    tag,
    facet: facetForTag(tag, proposal.facets),
    tag_role: tagRole,
    confidence: proposal.confidence || 0,
    status: proposal.status || 'pending',
  }));
}

function buildProposalTagRows(proposal) {
  return [
    ...tagRowsForRole(proposal, proposal.safe_auto_tags, 'safe_auto'),
    ...tagRowsForRole(proposal, proposal.review_tags, 'review'),
  ];
}

export function stripPublishPlaceholders(rows) {
  return rows.map(({ proposal_index, ...row }) => row);
}

export async function insertRows(table, rows, {
  url,
  key,
  fetchImpl = fetch,
  returning = 'representation',
} = {}) {
  if (!rows.length) return [];
  if (!url || !key) throw new Error('Missing Supabase URL or service-role key.');
  const endpoint = `${url.replace(/\/$/, '')}/rest/v1/${table}`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: supabaseHeaders(key, { Prefer: `return=${returning}` }),
    body: JSON.stringify(rows),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`Supabase insert into ${table} failed (${response.status}): ${text.slice(0, 500)}`);
  }
  return data || [];
}
