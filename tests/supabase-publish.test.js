import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildApplyLogPublishRows,
  buildAuditPublishRows,
  buildProposalPublishRows,
  buildSnapshotPublishRows,
  buildTaxonomyPublishRows,
  checkSupabaseTable,
} from '../lib/supabase-publish.js';

test('builds compact taxonomy and snapshot publish rows', () => {
  const taxonomy = { slug: 'default', version: '0.3.0', facets: {} };
  const snapshot = { generated_at: 'now', source: 'supabase:eagle_items', row_count: 2, rows: [{}, {}] };

  const taxonomyRows = buildTaxonomyPublishRows(taxonomy);
  const snapshotRows = buildSnapshotPublishRows({
    snapshot,
    artifactPath: 'reports/snapshot.json',
    artifactSha256: 'abc',
    artifactBytes: 123,
    taxonomy,
  });

  assert.equal(taxonomyRows[0].slug, 'default');
  assert.equal(snapshotRows[0].item_count, 2);
  assert.equal(snapshotRows[0].snapshot.sha256, 'abc');
  assert.equal(snapshotRows[0].snapshot.rows, undefined);
});

test('builds audit publish rows with placeholder audit id for item rows', () => {
  const report = {
    summary: { active_items: 1 },
    weak_items: [{ eagle_id: 'item-1' }],
    items: [
      {
        eagle_id: 'item-1',
        name: 'Item',
        score: 50,
        issues: ['untagged'],
        missing_facets: ['subject'],
        tag_count: 0,
        annotation_present: false,
        tags: [],
        tag_classifications: [],
      },
    ],
  };

  const rows = buildAuditPublishRows({
    report,
    artifactPath: 'reports/audit.json',
    artifactSha256: 'abc',
    artifactBytes: 123,
    taxonomy: { slug: 'default', version: '0.3.0' },
  });

  assert.equal(rows.audit[0].summary.active_items, 1);
  assert.equal(rows.items[0].audit_id, '__AUDIT_ID__');
  assert.deepEqual(rows.items[0].issues, ['untagged']);
});

test('builds proposal publish rows only for executed proposal entries', () => {
  const rows = buildProposalPublishRows({
    run: {
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      prompt_version: 'test',
      status: 'completed',
      proposals: [
        { eagle_id: 'prepared-only' },
        {
          proposal: {
            eagle_id: 'item-1',
            current_tags: ['interior'],
            proposed_tags: ['blue'],
            safe_auto_tags: ['blue'],
            review_tags: [],
            facets: { color: ['blue'] },
            confidence: 0.95,
            review_needed: false,
            status: 'approved',
            review_edits: [{ edited_at: 'reviewed-at', changes: { safe_auto_tags: { before: [], after: ['blue'] } } }],
          },
        },
      ],
    },
    artifactPath: 'reports/proposals.json',
    artifactSha256: 'abc',
    artifactBytes: 123,
  });

  assert.equal(rows.run[0].status, 'completed');
  assert.equal(rows.proposals.length, 1);
  assert.equal(rows.proposals[0].run_id, '__RUN_ID__');
  assert.deepEqual(rows.proposals[0].normalized_response.review_edits, [
    { edited_at: 'reviewed-at', changes: { safe_auto_tags: { before: [], after: ['blue'] } } },
  ]);
  assert.equal(rows.proposalTags.length, 1);
  assert.equal(rows.proposalTags[0].proposal_index, 0);
  assert.equal(rows.proposalTags[0].tag, 'blue');
  assert.equal(rows.proposalTags[0].facet, 'color');
  assert.equal(rows.proposalTags[0].tag_role, 'safe_auto');
});

test('detects missing Supabase tables from PostgREST response', async () => {
  const result = await checkSupabaseTable('missing_table', {
    url: 'https://example.supabase.co',
    key: 'key',
    fetchImpl: async () => ({
      ok: false,
      status: 404,
      text: async () => '{"code":"PGRST205","message":"Could not find the table"}',
    }),
  });

  assert.equal(result.ok, false);
  assert.equal(result.missing, true);
});

test('reports Supabase fetch failures without aborting doctor/status', async () => {
  const result = await checkSupabaseTable('eagle_items', {
    url: 'https://example.supabase.co',
    key: 'key',
    fetchImpl: async () => {
      throw new Error('fetch failed');
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 0);
  assert.equal(result.error, 'fetch failed');
});

test('builds apply log publish rows from dry-run plans and real apply logs', () => {
  const dryRows = buildApplyLogPublishRows({
    applyLog: {
      generated_at: 'planned-at',
      dry_run: true,
      planned: [
        {
          proposal_id: 'proposal-1',
          eagle_id: 'item-1',
          action: 'add_tags',
          before_tags: ['interior'],
          after_tags: ['interior', 'blue'],
          applied_tags: ['blue'],
          removed_tags: [],
          skipped_tags: [],
          status: 'approved',
        },
      ],
    },
    artifactPath: 'reports/apply-plan.json',
    artifactSha256: 'abc',
    artifactBytes: 123,
  });

  assert.equal(dryRows.length, 1);
  assert.equal(dryRows[0].action, 'dry_run');
  assert.equal(dryRows[0].eagle_response.dry_run, true);
  assert.equal(dryRows[0].applied_at, 'planned-at');
  assert.deepEqual(dryRows[0].removed_tags, []);

  const appliedRows = buildApplyLogPublishRows({
    applyLog: {
      dry_run: false,
      applied: [
        {
          proposal_id: 'proposal-1',
          eagle_id: 'item-1',
          action: 'add_tags',
          before_tags: ['interior'],
          after_tags: ['interior', 'blue'],
          applied_tags: ['blue'],
          removed_tags: [],
          skipped_tags: [],
          eagle_response: { status: 'success' },
          verification: { ok: true },
          applied_at: 'applied-at',
        },
        {
          proposal_id: null,
          eagle_id: 'item-3',
          action: 'cleanup_tags',
          before_tags: ['Videogame'],
          after_tags: ['video game'],
          applied_tags: ['video game'],
          removed_tags: ['Videogame'],
          skipped_tags: [],
          eagle_response: { status: 'success' },
          verification: { ok: false },
          applied_at: 'cleanup-at',
        },
      ],
      skipped_during_apply: [
        {
          proposal_id: 'proposal-2',
          eagle_id: 'item-2',
          action: 'add_tags',
          before_tags: ['interior', 'render'],
          after_tags: ['interior', 'render'],
          applied_tags: [],
          removed_tags: [],
          skipped_tags: [],
          reason: 'all planned additive tags already present in Eagle',
        },
      ],
    },
    artifactPath: 'reports/apply-log.json',
    artifactSha256: 'def',
    artifactBytes: 456,
  });

  assert.equal(appliedRows.length, 3);
  assert.equal(appliedRows[0].action, 'add_tags');
  assert.deepEqual(appliedRows[0].eagle_response, { status: 'success' });
  assert.equal(appliedRows[0].verified_at, 'applied-at');
  assert.equal(appliedRows[1].action, 'cleanup_tags');
  assert.deepEqual(appliedRows[1].removed_tags, ['Videogame']);
  assert.equal(appliedRows[2].action, 'skipped_already_present');
  assert.equal(appliedRows[2].eagle_response.skipped, true);
  assert.match(appliedRows[2].eagle_response.reason, /already present/);
  assert.equal(appliedRows[2].eagle_response.planned_action, 'add_tags');
});
