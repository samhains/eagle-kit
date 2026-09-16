import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildSyncPlan,
  diffSyncRows,
  fetchEagleApiItems,
  formatSyncDiffMarkdown,
  normalizeEagleItem,
  scanLibraryItems,
  upsertEagleItems,
} from '../lib/sync.js';

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => JSON.stringify(data),
  };
}

test('normalizes Eagle metadata for Supabase eagle_items', () => {
  const row = normalizeEagleItem({
    id: 'item-1',
    name: 'Image',
    ext: 'JPG',
    size: '12.8',
    width: '640.2',
    height: '480',
    tags: [' blue ', 'blue', 'render'],
    folders: ['folder'],
    isDeleted: false,
  }, { syncedAt: 'now' });

  assert.equal(row.eagle_id, 'item-1');
  assert.equal(row.ext, 'jpg');
  assert.equal(row.size, 12);
  assert.equal(row.width, 640);
  assert.deepEqual(row.tags, ['blue', 'render']);
  assert.equal(row.synced_at, 'now');
});

test('scans local Eagle library metadata files', () => {
  const root = mkdtempSync(join(tmpdir(), 'eagle-kit-sync-'));
  const itemDir = join(root, 'images', 'ITEM1.info');
  mkdirSync(itemDir, { recursive: true });
  writeFileSync(join(itemDir, 'metadata.json'), JSON.stringify({ name: 'From file', tags: ['photo'] }));

  const result = scanLibraryItems({ libraryPath: root, limit: 10 });

  assert.equal(result.ready, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'ITEM1');
});

test('fetches Eagle API items from supported response shapes', async () => {
  const result = await fetchEagleApiItems({
    baseUrl: 'http://localhost:41595',
    fetchImpl: async url => {
      assert.match(url, /\/api\/v2\/item\/get/);
      return jsonResponse({
        status: 'success',
        data: {
          data: [{ id: 'api-1', name: 'API item' }],
          total: 1,
          offset: 0,
          limit: 1000,
        },
      });
    },
  });

  assert.equal(result.ready, true);
  assert.equal(result.items[0].id, 'api-1');
  assert.equal(result.attempts[0].page.total, 1);
});

test('fetches Eagle API items across paginated V2 pages', async () => {
  const offsets = [];
  const result = await fetchEagleApiItems({
    baseUrl: 'http://localhost:41595',
    limit: 10,
    pageSize: 2,
    fetchImpl: async url => {
      const parsed = new URL(url);
      const offset = Number(parsed.searchParams.get('offset'));
      const limit = Number(parsed.searchParams.get('limit'));
      offsets.push(offset);
      const rows = offset === 0
        ? [{ id: 'api-1' }, { id: 'api-2' }]
        : [{ id: 'api-3' }];
      return jsonResponse({
        status: 'success',
        data: {
          data: rows,
          total: 3,
          offset,
          limit,
        },
      });
    },
  });

  assert.equal(result.ready, true);
  assert.deepEqual(result.items.map(item => item.id), ['api-1', 'api-2', 'api-3']);
  assert.deepEqual(offsets, [0, 2]);
  assert.equal(result.total_items, 3);
  assert.equal(result.attempts.length, 2);
});

test('Eagle API item fetch falls back to older endpoints after empty V2 get', async () => {
  const seen = [];
  const result = await fetchEagleApiItems({
    baseUrl: 'http://localhost:41595',
    fetchImpl: async url => {
      seen.push(url);
      if (url.includes('/api/v2/item/get')) {
        return jsonResponse({ status: 'success', data: { data: [], total: 0, offset: 0, limit: 1000 } });
      }
      if (url.includes('/api/v2/item/list')) {
        return jsonResponse({ data: [{ id: 'api-2', name: 'Fallback API item' }] });
      }
      throw new Error(`unexpected url ${url}`);
    },
  });

  assert.equal(result.ready, true);
  assert.equal(result.items[0].id, 'api-2');
  assert.match(seen[0], /\/api\/v2\/item\/get/);
  assert.match(seen[1], /\/api\/v2\/item\/list/);
});

test('Eagle API item fetch flags unexpected 200 response shapes', async () => {
  const result = await fetchEagleApiItems({
    baseUrl: 'http://localhost:41593',
    fetchImpl: async () => jsonResponse({ appVersion: '4.0.0' }),
  });

  assert.equal(result.ready, false);
  assert.equal(result.attempts[0].ok, false);
  assert.match(result.attempts[0].error, /Unexpected Eagle item API response shape/);
});

test('auto sync plan falls back from API to library files', async () => {
  const root = mkdtempSync(join(tmpdir(), 'eagle-kit-sync-fallback-'));
  const itemDir = join(root, 'images', 'ITEM2.info');
  mkdirSync(itemDir, { recursive: true });
  writeFileSync(join(itemDir, 'metadata.json'), JSON.stringify({ id: 'ITEM2', name: 'Fallback item' }));

  const plan = await buildSyncPlan({
    source: 'auto',
    libraryPath: root,
    limit: 5,
    fetchImpl: async () => jsonResponse({ status: 'success', data: [] }),
    syncedAt: 'now',
  });

  assert.equal(plan.source, 'library-files');
  assert.equal(plan.summary.normalized_count, 1);
  assert.equal(plan.rows[0].eagle_id, 'ITEM2');
  assert.equal(plan.dry_run, true);
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.writes_to_supabase, false);
});

test('upserts Eagle rows through Supabase PostgREST merge', async () => {
  const calls = [];
  const result = await upsertEagleItems([{ eagle_id: 'item-1' }], {
    url: 'https://example.supabase.co',
    key: 'service-key',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 201, text: async () => '' };
    },
  });

  assert.equal(result.count, 1);
  assert.match(calls[0].url, /\/rest\/v1\/eagle_items\?on_conflict=eagle_id$/);
  assert.equal(calls[0].options.method, 'POST');
  assert.match(calls[0].options.headers.Prefer, /resolution=merge-duplicates/);
});

test('diffs current sync rows against a baseline snapshot', () => {
  const diff = diffSyncRows({
    currentRows: [
      { eagle_id: 'same', name: 'Same', ext: 'jpg', tags: ['blue'], folders: [], is_deleted: false },
      { eagle_id: 'changed', name: 'Changed', ext: 'jpg', tags: ['blue', 'render'], folders: [], is_deleted: false },
      { eagle_id: 'added', name: 'Added', ext: 'png', tags: [], folders: [], is_deleted: false },
    ],
    snapshot: {
      generated_at: 'baseline',
      rows: [
        { eagle_id: 'same', name: 'Same', ext: 'jpg', tags: ['blue'], folders: [], is_deleted: false },
        { eagle_id: 'changed', name: 'Changed', ext: 'jpg', tags: ['blue'], folders: [], is_deleted: false },
        { eagle_id: 'removed', name: 'Removed', ext: 'gif', tags: [], folders: [], is_deleted: false },
      ],
    },
  });

  assert.equal(diff.summary.added_count, 1);
  assert.equal(diff.summary.removed_count, 1);
  assert.equal(diff.summary.changed_count, 1);
  assert.equal(diff.summary.unchanged_count, 1);
  assert.deepEqual(diff.changed[0].changed_fields, ['tags']);
});

test('sync diff can compare active rows only', () => {
  const diff = diffSyncRows({
    activeOnly: true,
    currentRows: [
      { eagle_id: 'active', name: 'Active', ext: 'jpg', tags: [], folders: [], is_deleted: false },
      { eagle_id: 'deleted-local', name: 'Deleted', ext: 'jpg', tags: [], folders: [], is_deleted: true },
    ],
    snapshot: {
      rows: [
        { eagle_id: 'active', name: 'Active', ext: 'jpg', tags: [], folders: [], is_deleted: false },
      ],
    },
  });

  assert.equal(diff.summary.added_count, 0);
  assert.equal(diff.summary.compared_count, 1);
  assert.equal(diff.current.source_row_count, 2);
  assert.equal(diff.current.active_only, true);
});

test('formats sync drift report markdown', () => {
  const diff = diffSyncRows({
    currentRows: [{ eagle_id: 'added', name: 'Added', ext: 'png', tags: [], folders: [], is_deleted: false }],
    snapshot: { rows: [] },
  });
  const markdown = formatSyncDiffMarkdown(diff);

  assert.match(markdown, /Eagle Sync Drift Report/);
  assert.match(markdown, /Added: 1/);
  assert.match(markdown, /added Added/);
});
