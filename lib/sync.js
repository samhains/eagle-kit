import { basename, dirname, join } from 'node:path';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { supabaseHeaders } from './supabase-publish.js';

export const DEFAULT_EAGLE_BASE_URL = 'http://localhost:41595';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function sortArray(values) {
  return cleanArray(values).sort((a, b) => a.localeCompare(b));
}

function toInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function eagleItemId(item) {
  return item?.id || item?.eagle_id || item?.raw?.id || '';
}

export function normalizeEagleItem(item, { syncedAt = new Date().toISOString() } = {}) {
  return {
    eagle_id: eagleItemId(item),
    name: item.name || item.title || null,
    ext: String(item.ext || '').toLowerCase(),
    size: toInt(item.size),
    btime: toInt(item.btime),
    mtime: toInt(item.mtime),
    modification_time: toInt(item.modificationTime ?? item.modification_time),
    width: toInt(item.width),
    height: toInt(item.height),
    url: item.url || '',
    annotation: item.annotation || '',
    tags: cleanArray(item.tags),
    folders: cleanArray(item.folders),
    is_deleted: Boolean(item.isDeleted || item.is_deleted),
    raw: item,
    synced_at: syncedAt,
  };
}

function readMetadataFile(path) {
  const item = JSON.parse(readFileSync(path, 'utf8'));
  if (!item || typeof item !== 'object') return null;
  item.id ||= basename(dirname(path)).replace(/\.info$/, '');
  return item;
}

export function scanLibraryItems({ libraryPath, limit = 1000, offset = 0 } = {}) {
  if (!libraryPath) {
    return { items: [], skipped: [], source: 'library-files', ready: false, reason: 'missing EAGLE_LIBRARY_PATH' };
  }
  const imagesPath = join(libraryPath, 'images');
  if (!existsSync(imagesPath)) {
    return { items: [], skipped: [], source: 'library-files', ready: false, reason: `missing images directory: ${imagesPath}` };
  }

  const metadataPaths = readdirSync(imagesPath, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.endsWith('.info'))
    .map(entry => join(imagesPath, entry.name, 'metadata.json'))
    .filter(path => existsSync(path))
    .sort();

  const selected = metadataPaths.slice(offset, offset + Math.max(0, limit));
  const skipped = [];
  const items = [];
  for (const path of selected) {
    try {
      const item = readMetadataFile(path);
      if (item) items.push(item);
    } catch (error) {
      skipped.push({ path, error: error.message });
    }
  }

  return {
    source: 'library-files',
    ready: true,
    library_path: libraryPath,
    total_metadata_files: metadataPaths.length,
    items,
    skipped,
  };
}

function appendToken(url, token) {
  if (!token) return url;
  const parsed = new URL(url);
  parsed.searchParams.set('token', token);
  return parsed.toString();
}

async function requestJson(url, { fetchImpl = fetch, timeoutMs = 30000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
      return { ok: false, status: response.status, error: text.slice(0, 500), data };
    }
    return { ok: true, status: response.status, data };
  } catch (error) {
    return { ok: false, status: 0, error: error.name === 'AbortError' ? 'timeout' : error.message, data: null };
  } finally {
    clearTimeout(timeout);
  }
}

function pageEndpoint(endpoint, { limit, offset }) {
  return endpoint
    .replace('{limit}', String(limit))
    .replace('{offset}', String(offset));
}

function extractItems(response) {
  if (response?.data?.status && response.data.status !== 'success') return [];
  const data = response?.data;
  if (Array.isArray(data?.data?.data)) return data.data.data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.items)) return data.data.items;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data)) return data;
  return [];
}

function extractPageInfo(response) {
  if (response?.data?.status && response.data.status !== 'success') {
    return { total: null, offset: null, limit: null };
  }
  const data = response?.data;
  const page = data?.data && !Array.isArray(data.data) ? data.data : data;
  return {
    total: toInt(page?.total),
    offset: toInt(page?.offset),
    limit: toInt(page?.limit),
  };
}

function hasRecognizedItemResponseShape(response) {
  const data = response?.data;
  if (data?.status) return data.status === 'success';
  return Boolean(
    Array.isArray(data)
    || Array.isArray(data?.data)
    || Array.isArray(data?.data?.data)
    || Array.isArray(data?.data?.items)
    || Array.isArray(data?.items)
  );
}

export async function fetchEagleApiItems({
  baseUrl = DEFAULT_EAGLE_BASE_URL,
  token = '',
  limit = 1000,
  offset = 0,
  pageSize = 1000,
  fetchImpl = fetch,
  timeoutMs = 30000,
} = {}) {
  const base = baseUrl.replace(/\/$/, '');
  const cappedLimit = Math.max(0, limit);
  const cappedPageSize = Math.max(1, Math.min(pageSize, cappedLimit || pageSize));
  const endpoints = [
    '/api/v2/item/get?limit={limit}&offset={offset}&orderBy=CREATEDATE',
    '/api/v2/item/list?limit={limit}&offset={offset}&orderBy=CREATEDATE',
    '/api/item/list?limit={limit}&offset={offset}&orderBy=CREATEDATE',
    '/api/item/listAll?limit={limit}&offset={offset}&orderBy=CREATEDATE',
  ];
  const attempts = [];
  for (const endpointTemplate of endpoints) {
    const items = [];
    let nextOffset = offset;
    let total = null;

    while (items.length < cappedLimit) {
      const requestLimit = Math.min(cappedPageSize, cappedLimit - items.length);
      const endpoint = pageEndpoint(endpointTemplate, { limit: requestLimit, offset: nextOffset });
      const url = appendToken(`${base}${endpoint}`, token);
      const response = await requestJson(url, { fetchImpl, timeoutMs });
      const pageItems = extractItems(response);
      const validShape = hasRecognizedItemResponseShape(response);
      const page = extractPageInfo(response);
      attempts.push({
        endpoint,
        ok: Boolean(response.ok && validShape),
        status: response.status,
        item_count: pageItems.length,
        page,
        error: response.error || (validShape ? null : response.data?.message || 'Unexpected Eagle item API response shape'),
      });

      if (!response.ok || !validShape) break;
      if (!pageItems.length) break;

      items.push(...pageItems.slice(0, cappedLimit - items.length));
      total = page.total ?? total;

      const responseLimit = page.limit || requestLimit;
      const responseOffset = page.offset ?? nextOffset;
      const nextPageOffset = responseOffset + pageItems.length;
      const totalReached = Number.isFinite(total) && nextPageOffset >= total;
      const shortPage = pageItems.length < responseLimit;
      if (items.length >= cappedLimit || totalReached || shortPage) break;
      nextOffset = nextPageOffset;
    }

    if (items.length > 0) {
      return {
        source: 'eagle-api',
        ready: true,
        items,
        attempts,
        total_items: total,
      };
    }
  }
  return { source: 'eagle-api', ready: false, items: [], attempts, reason: 'Eagle item API returned no item rows.' };
}

export async function loadSyncItems({
  source = 'auto',
  baseUrl = process.env.EAGLE_BASE_URL || DEFAULT_EAGLE_BASE_URL,
  token = process.env.EAGLE_TOKEN || '',
  libraryPath = process.env.EAGLE_LIBRARY_PATH || '',
  limit = 1000,
  offset = 0,
  fetchImpl = fetch,
} = {}) {
  if (source === 'files') return scanLibraryItems({ libraryPath, limit, offset });
  if (source === 'api') return fetchEagleApiItems({ baseUrl, token, limit, offset, fetchImpl });

  const api = await fetchEagleApiItems({ baseUrl, token, limit, offset, fetchImpl });
  if (api.ready) return api;
  const files = scanLibraryItems({ libraryPath, limit, offset });
  return {
    ...files,
    source: files.ready ? 'library-files' : 'none',
    api_attempts: api.attempts,
    api_reason: api.reason,
  };
}

export async function upsertEagleItems(rows, {
  url,
  key,
  fetchImpl = fetch,
} = {}) {
  if (!rows.length) return { ok: true, status: 204, count: 0 };
  if (!url || !key) throw new Error('Missing Supabase URL or service-role key.');
  const endpoint = `${url.replace(/\/$/, '')}/rest/v1/eagle_items?on_conflict=eagle_id`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: supabaseHeaders(key, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify(rows),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase upsert into eagle_items failed (${response.status}): ${text.slice(0, 500)}`);
  }
  return { ok: true, status: response.status, count: rows.length };
}

export async function buildSyncPlan({
  source = 'auto',
  baseUrl,
  token,
  libraryPath,
  limit = 1000,
  offset = 0,
  syncedAt = new Date().toISOString(),
  fetchImpl = fetch,
} = {}) {
  const loaded = await loadSyncItems({
    source,
    baseUrl,
    token,
    libraryPath,
    limit,
    offset,
    fetchImpl,
  });
  const rows = (loaded.items || [])
    .map(item => normalizeEagleItem(item, { syncedAt }))
    .filter(row => row.eagle_id);

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source: loaded.source,
    source_ready: Boolean(loaded.ready),
    source_detail: {
      reason: loaded.reason || null,
      library_path: loaded.library_path || null,
      total_metadata_files: loaded.total_metadata_files || null,
      total_items: loaded.total_items || null,
      skipped: loaded.skipped || [],
      api_attempts: loaded.attempts || loaded.api_attempts || [],
      api_reason: loaded.api_reason || null,
    },
    options: { source, limit, offset },
    summary: {
      loaded_count: loaded.items?.length || 0,
      normalized_count: rows.length,
      skipped_count: loaded.skipped?.length || 0,
    },
    rows,
  };
}

export function compactSyncPlan(plan, { includeRows = false } = {}) {
  if (includeRows) return plan;
  return {
    ...plan,
    rows: plan.rows.slice(0, 25),
    row_preview_count: Math.min(plan.rows.length, 25),
    row_total_count: plan.rows.length,
  };
}

export function writeSyncPlan(path, plan) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(plan, null, 2)}\n`);
}

const DIFF_FIELDS = [
  'name',
  'ext',
  'size',
  'width',
  'height',
  'url',
  'annotation',
  'tags',
  'folders',
  'is_deleted',
];

function comparableRow(row) {
  return {
    name: row.name || null,
    ext: row.ext || '',
    size: row.size ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
    url: row.url || '',
    annotation: row.annotation || '',
    tags: sortArray(row.tags),
    folders: sortArray(row.folders),
    is_deleted: Boolean(row.is_deleted),
  };
}

function sameValue(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function preview(items, limit = 25) {
  return items.slice(0, limit);
}

export function diffSyncRows({
  currentRows,
  snapshot,
  previewLimit = 25,
  completeSourceScan = true,
  activeOnly = false,
} = {}) {
  const previousRows = activeOnly
    ? (snapshot.rows || []).filter(row => !row.is_deleted)
    : (snapshot.rows || []);
  const scopedCurrentRows = activeOnly
    ? (currentRows || []).filter(row => !row.is_deleted)
    : (currentRows || []);
  const previousById = new Map(previousRows.map(row => [row.eagle_id, row]));
  const currentById = new Map(scopedCurrentRows.map(row => [row.eagle_id, row]));
  const added = [];
  const removed = [];
  const changed = [];
  let unchanged = 0;

  for (const current of scopedCurrentRows) {
    const previous = previousById.get(current.eagle_id);
    if (!previous) {
      added.push({
        eagle_id: current.eagle_id,
        name: current.name,
        tags: current.tags || [],
      });
      continue;
    }

    const before = comparableRow(previous);
    const after = comparableRow(current);
    const changes = {};
    for (const field of DIFF_FIELDS) {
      if (!sameValue(before[field], after[field])) {
        changes[field] = { before: before[field], after: after[field] };
      }
    }

    if (Object.keys(changes).length > 0) {
      changed.push({
        eagle_id: current.eagle_id,
        name: current.name || previous.name,
        changed_fields: Object.keys(changes),
        changes,
      });
    } else {
      unchanged += 1;
    }
  }

  if (completeSourceScan) {
    for (const previous of previousRows) {
      if (!currentById.has(previous.eagle_id)) {
        removed.push({
          eagle_id: previous.eagle_id,
          name: previous.name,
          tags: previous.tags || [],
        });
      }
    }
  }

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    baseline: {
      generated_at: snapshot.generated_at || null,
      row_count: previousRows.length,
      source: snapshot.source || null,
    },
    current: {
      source_row_count: currentRows?.length || 0,
      row_count: scopedCurrentRows.length,
      complete_source_scan: completeSourceScan,
      active_only: activeOnly,
    },
    summary: {
      added_count: added.length,
      removed_count: removed.length,
      changed_count: changed.length,
      unchanged_count: unchanged,
      compared_count: scopedCurrentRows.length,
    },
    added: preview(added, previewLimit),
    removed: preview(removed, previewLimit),
    changed: preview(changed, previewLimit),
    omitted: {
      added: Math.max(0, added.length - previewLimit),
      removed: Math.max(0, removed.length - previewLimit),
      changed: Math.max(0, changed.length - previewLimit),
    },
  };
}

export function formatSyncDiffMarkdown(diff) {
  const lines = [];
  lines.push('# Eagle Sync Drift Report');
  lines.push('');
  lines.push(`Generated: ${diff.generated_at}`);
  lines.push(`Baseline: ${diff.baseline.generated_at || 'unknown'} (${diff.baseline.row_count} rows)`);
  lines.push(`Current scan: ${diff.current.row_count} compared rows (${diff.current.source_row_count} source rows)`);
  lines.push(`Active only: ${diff.current.active_only ? 'yes' : 'no'}`);
  lines.push(`Complete source scan: ${diff.current.complete_source_scan ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Added: ${diff.summary.added_count}`);
  lines.push(`- Removed: ${diff.summary.removed_count}`);
  lines.push(`- Changed: ${diff.summary.changed_count}`);
  lines.push(`- Unchanged: ${diff.summary.unchanged_count}`);
  lines.push('');

  for (const [title, items] of [
    ['Added', diff.added],
    ['Removed', diff.removed],
    ['Changed', diff.changed],
  ]) {
    lines.push(`## ${title}`);
    lines.push('');
    if (!items.length) {
      lines.push('- None.');
      lines.push('');
      continue;
    }
    for (const item of items) {
      const suffix = item.changed_fields ? ` changed: ${item.changed_fields.join(', ')}` : '';
      lines.push(`- ${item.eagle_id} ${item.name || ''}${suffix}`.trim());
    }
    const omitted = diff.omitted[title.toLowerCase()];
    if (omitted) lines.push(`- ... ${omitted} more omitted from preview.`);
    lines.push('');
  }

  if (!diff.current.complete_source_scan) {
    lines.push('## Caution');
    lines.push('');
    lines.push('- This was not a complete source scan, so removed items may be underreported.');
  }

  return lines.join('\n');
}

export function writeSyncDiff({ out, markdownOut, diff }) {
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(diff, null, 2)}\n`);
  }
  if (markdownOut) {
    mkdirSync(dirname(markdownOut), { recursive: true });
    writeFileSync(markdownOut, `${formatSyncDiffMarkdown(diff)}\n`);
  }
}
