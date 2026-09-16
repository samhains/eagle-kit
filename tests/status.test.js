import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildWorkflowStatus,
  findWorkflowArtifacts,
  formatWorkflowStatus,
} from '../lib/status.js';

function tempReports() {
  return mkdtempSync(join(tmpdir(), 'eagle-kit-status-'));
}

function writeJson(path, data) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

const doctorReadyExceptPublish = {
  ai: {
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    ready: false,
    key_env: 'OPENROUTER_API_KEY',
  },
  supabase: {
    supabase_configured: true,
  },
  schema_apply: {
    db_url_configured: false,
    db_url_env: 'SUPABASE_DB_URL',
    migration_exists: true,
    migration_matches_generated_schema: true,
  },
  readiness: {
    can_audit: true,
    can_use_local_fallback: true,
    can_prepare_proposals: true,
    can_execute_ai: false,
    can_apply_schema: false,
    can_publish_workflow: false,
    can_apply_to_eagle: true,
  },
};

test('finds and summarizes the current metadata workflow artifacts', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    generated_at: 'snapshot-at',
    source: 'supabase:eagle_items',
    row_count: 2,
    rows: [
      { eagle_id: 'item-1', is_deleted: false },
      { eagle_id: 'item-2', is_deleted: true },
    ],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      generated_at: 'audit-at',
      taxonomy_version: '0.3.2',
      active_items: 1,
      average_score: 72,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 1,
      issue_counts: {
        missing_core_facets: 1,
        missing_description: 1,
      },
      missing_facet_counts: {
        lighting: 1,
        style: 1,
      },
    },
  });
  writeJson(join(reports, 'eagle-sync-diff-2026-05-23T00-00-00-000Z.json'), {
    options: { active_only: true },
    summary: {
      added_count: 0,
      removed_count: 0,
      changed_count: 0,
      unchanged_count: 1,
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 3,
      blocked_or_vague: 1,
      split_or_prefixed: 1,
      promote_or_map: 2,
      review_or_ignore: 4,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-plan-current.json'), {
    generated_at: 'cleanup-at',
    taxonomy_version: '0.3.2',
    dry_run: true,
    writes_to_eagle: false,
    review_required: true,
    summary: {
      candidate_item_count: 5,
      item_count: 2,
      operation_count: 3,
      add_tag_count: 1,
      remove_tag_count: 3,
    },
  });
  writeJson(join(reports, 'eagle-ai-proposal-run-manual-reviewed.json'), {
    generated_at: 'proposal-at',
    provider: 'codex-manual',
    model: 'codex-visual-review',
    status: 'completed',
    proposals: [
      {
        status: 'approved',
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          safe_auto_tags: ['render'],
          review_tags: [],
          blocked_tags: [],
        },
      },
    ],
  });
  writeJson(join(reports, 'eagle-proposal-quality-manual-reviewed.json'), {
    generated_at: 'quality-at',
    run_status: 'completed',
    summary: {
      item_count: 1,
      ready_for_apply_count: 1,
      human_review_count: 1,
      error_item_count: 0,
      recommended_action_counts: { ready_for_apply_dry_run: 1 },
    },
  });
  writeJson(join(reports, 'eagle-review-packet-manual-reviewed.json'), {
    generated_at: 'packet-at',
    summary: {
      item_count: 1,
      edit_count: 1,
      issue_count: 0,
      status_counts: { approved: 1 },
    },
  });
  writeJson(join(reports, 'eagle-apply-plan-manual-reviewed.json'), {
    generated_at: 'apply-at',
    dry_run: true,
    summary: {
      planned_count: 1,
      skipped_count: 0,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const paths = findWorkflowArtifacts(reports);

  assert.equal(paths.audit.endsWith('eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), true);
  assert.equal(status.artifacts.snapshot.summary.active_rows, 1);
  assert.equal(status.artifacts.audit.summary.average_score, 72);
  assert.deepEqual(status.artifacts.audit.summary.top_missing_facets, [
    { facet: 'lighting', count: 1 },
    { facet: 'style', count: 1 },
  ]);
  assert.equal(status.artifacts.proposal.summary.executed_count, 1);
  assert.equal(status.artifacts.proposal_quality.summary.ready_for_apply_count, 1);
  assert.equal(status.artifacts.cleanup_plan.summary.operation_count, 3);
  assert.equal(status.artifacts.cleanup_plan.summary.pending_decision_count, 0);
  assert.equal(status.artifacts.apply_plan.summary.planned_count, 1);
  assert.equal(status.next_actions.some(action => action.id === 'human-review'), true);
  assert.equal(status.next_actions.some(action => action.id === 'schema-apply'), true);
  assert.deepEqual(status.next_actions.find(action => action.id === 'schema-apply').blocked_by, ['Missing SUPABASE_DB_URL']);
});

test('summarizes pending cleanup decisions from operations', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 0,
      blocked_or_vague: 0,
      split_or_prefixed: 0,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-plan-current.json'), {
    generated_at: 'cleanup-at',
    dry_run: true,
    writes_to_eagle: false,
    summary: {
      item_count: 1,
      operation_count: 2,
      low_risk_operation_count: 1,
      manual_review_operation_count: 1,
    },
    entries: [
      {
        eagle_id: 'item-1',
        operations: [
          { operation_id: 'op-1', default_decision: 'pending', review_tier: 'low_risk_replacement' },
          { operation_id: 'op-2', decision: 'approve', review_tier: 'manual_review' },
        ],
      },
    ],
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'review-cleanup-plan');

  assert.equal(status.artifacts.cleanup_plan.summary.pending_decision_count, 1);
  assert.equal(action.ready, true);
  assert.match(output, /1 items, 2 operations, 1 pending/);
});

test('summarizes grouped cleanup review as the next review surface', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 0,
      blocked_or_vague: 0,
      split_or_prefixed: 0,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-plan-reviewed.json'), {
    generated_at: 'cleanup-at',
    dry_run: true,
    writes_to_eagle: false,
    summary: {
      item_count: 1,
      operation_count: 1,
      low_risk_operation_count: 0,
      manual_review_operation_count: 1,
    },
    entries: [
      {
        eagle_id: 'item-1',
        operations: [
          { operation_id: 'op-1', default_decision: 'pending', review_tier: 'manual_review' },
        ],
      },
    ],
  });
  writeJson(join(reports, 'eagle-cleanup-review-groups-current.json'), {
    generated_at: 'groups-at',
    dry_run: true,
    writes_to_eagle: false,
    summary: {
      group_count: 1,
      pending_operation_count: 1,
      destructive_review_count: 1,
      sample_count: 2,
      sample_image_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'review-cleanup-plan');

  assert.equal(status.artifacts.cleanup_review.summary.group_count, 1);
  assert.equal(status.artifacts.cleanup_review.summary.sample_image_count, 1);
  assert.match(action.command, /eagle-cleanup-review-groups-current\.json/);
  assert.match(action.reason, /Grouped cleanup review has 1 recurring pending decision groups/);
  assert.match(output, /Cleanup grouped review:/);
  assert.match(output, /1\/2 sample images/);
});

test('keeps suggested cleanup previews out of real apply as a review action', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 0,
      blocked_or_vague: 0,
      split_or_prefixed: 0,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-plan-suggested-preview.json'), {
    generated_at: 'cleanup-at',
    dry_run: true,
    writes_to_eagle: false,
    suggested_review_only: true,
    summary: {
      item_count: 1,
      operation_count: 1,
      pending_decision_count: 0,
      approved_operation_count: 1,
    },
    entries: [],
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const action = status.next_actions.find(item => item.id === 'review-suggested-cleanup');
  const output = formatWorkflowStatus(status);

  assert.equal(action.ready, true);
  assert.match(action.reason, /real writes refuse suggested-review-only plans/);
  assert.match(action.command, /eagle-cleanup-plan-suggested-preview\.md/);
  assert.match(output, /suggested preview yes/);
});

test('surfaces cleanup impact reports for suggested previews', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 0,
      blocked_or_vague: 0,
      split_or_prefixed: 0,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-plan-suggested-preview.json'), {
    generated_at: 'cleanup-at',
    dry_run: true,
    writes_to_eagle: false,
    suggested_review_only: true,
    summary: { item_count: 1, operation_count: 1, pending_decision_count: 0, approved_operation_count: 1 },
    entries: [],
  });
  writeJson(join(reports, 'eagle-cleanup-apply-plan-suggested-preview.json'), {
    generated_at: 'apply-at',
    dry_run: true,
    suggested_review_only: true,
    summary: { planned_count: 1, skipped_count: 0 },
    planned: [],
  });
  writeJson(join(reports, 'eagle-cleanup-review-groups-current.json'), {
    generated_at: 'groups-at',
    dry_run: true,
    writes_to_eagle: false,
    summary: {
      group_count: 1,
      pending_operation_count: 2,
      destructive_review_count: 2,
      review_warning_count: 3,
      broad_change_group_count: 1,
      sample_count: 3,
      sample_image_count: 2,
    },
  });
  writeJson(join(reports, 'eagle-cleanup-impact-suggested-preview.json'), {
    generated_at: 'impact-at',
    dry_run: true,
    writes_to_eagle: false,
    suggested_review_only: true,
    summary: {
      planned_count: 1,
      net_tag_change: 0,
      warnings_count: 2,
      blocker_count: 1,
      review_warning_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'review-suggested-cleanup');

  assert.equal(status.artifacts.cleanup_impact.summary.warnings_count, 2);
  assert.match(action.command, /eagle-cleanup-impact-suggested-preview\.md/);
  assert.match(action.command, /eagle-cleanup-review-groups-current\.md/);
  assert.match(action.reason, /Impact report has 2 warnings/);
  assert.match(action.reason, /2\/3 sample images/);
  assert.match(action.reason, /3 in-sheet review warnings across 1 broad-change groups/);
  assert.match(output, /3 review warnings across 1 broad-change groups/);
  assert.match(output, /Cleanup impact:/);
});

test('surfaces persisted search index artifacts', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-search-index-current.json'), {
    generated_at: 'search-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      document_count: 1,
      with_enriched_tags_count: 1,
      with_safe_tags_count: 1,
      with_review_tags_count: 0,
      with_descriptions_count: 1,
      with_facets_count: 1,
      unique_eagle_tag_count: 1,
      unique_enriched_tag_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);

  assert.equal(status.artifacts.search_index.summary.document_count, 1);
  assert.equal(status.next_actions.some(action => action.id === 'search-index'), false);
  assert.match(output, /Search index: .*eagle-search-index-current\.json/);
  assert.match(output, /1 documents, 1 enriched/);
});

test('surfaces tag inventory as the existing metadata audit surface', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 0,
      blocked_or_vague: 0,
      split_or_prefixed: 0,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });
  writeJson(join(reports, 'eagle-tag-inventory-current.json'), {
    generated_at: 'inventory-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_audit_path: join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'),
    summary: {
      unique_tag_count: 3,
      total_tag_assignments: 10,
      review_queue_unique_count: 2,
      review_queue_assignment_count: 5,
      untagged_items: 0,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);

  assert.equal(status.artifacts.tag_inventory.summary.unique_tag_count, 3);
  assert.equal(status.next_actions.some(action => action.id === 'tag-inventory'), false);
  assert.match(output, /Tag inventory:/);
  assert.match(output, /3 unique tag entries, 10 assignments/);
});

test('surfaces description audit as the annotation gap audit surface', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 2,
    rows: [{ eagle_id: 'item-1' }, { eagle_id: 'item-2' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 2,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 1,
      missing_description_items: 1,
      issue_counts: { missing_description: 1 },
    },
  });
  writeJson(join(reports, 'eagle-description-audit-current.json'), {
    generated_at: 'description-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_snapshot_path: join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'),
    source_audit_path: join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'),
    summary: {
      active_items: 2,
      with_description_count: 1,
      missing_description_count: 1,
      weak_description_count: 1,
      usable_description_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);

  assert.equal(status.artifacts.description_audit.summary.missing_description_count, 1);
  assert.equal(status.next_actions.some(action => action.id === 'description-audit'), false);
  assert.match(output, /Description audit:/);
  assert.match(output, /1 with descriptions, 1 missing, 1 weak/);
});

test('surfaces enrichment plan as the ranked proposal batch surface', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 1,
      issue_counts: { missing_description: 1 },
    },
  });
  writeJson(join(reports, 'eagle-enrichment-plan-current.json'), {
    generated_at: 'plan-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      batch_count: 2,
      proposal_batch_count: 1,
      missing_description_count: 1,
      weak_description_count: 1,
      search_eval_warning_count: 0,
    },
    batches: [{
      id: 'description-gaps',
      label: 'Generate missing visual descriptions',
      rank: 1,
      kind: 'proposal_batch',
      item_count: 1,
      prepare_command: 'node bin/eagle-kit.js propose --ids item-1 --include-images --limit 1 --out reports/eagle-ai-proposal-run-description-gaps-prepared.json',
      manifest_command: 'node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-description-gaps-prepared.json',
    }],
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);

  assert.equal(status.artifacts.enrichment_plan.summary.proposal_batch_count, 1);
  assert.equal(status.artifacts.enrichment_plan.summary.top_proposal_batch.id, 'description-gaps');
  assert.equal(status.next_actions.some(action => action.id === 'enrichment-plan'), false);
  assert.ok(status.next_actions.some(action => action.id === 'prepare-enrichment-batch'));
  assert.match(output, /Enrichment plan:/);
  assert.match(output, /2 batches, 1 proposal batches/);
});

test('preserves exact ids when recommending execution of a prepared batch', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 2,
    rows: [{ eagle_id: 'item-1' }, { eagle_id: 'item-2' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 2,
      average_score: 71,
      tagged_items: 0,
      untagged_items: 2,
      missing_description_items: 2,
      issue_counts: { missing_core_facets: 2 },
    },
  });
  writeJson(join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json'), {
    status: 'prepared',
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    selection: {
      ids: ['item-2', 'item-1'],
      limit: 2,
    },
    proposals: [
      { eagle_id: 'item-2', status: 'prepared' },
      { eagle_id: 'item-1', status: 'prepared' },
    ],
  });
  writeJson(join(reports, 'eagle-proposal-manifest-current.json'), {
    source_proposal_path: join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json'),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: false,
    run_status: 'prepared',
    summary: {
      item_count: 2,
      prompt_count: 2,
      image_requested_count: 0,
      image_available_count: 0,
      image_missing_count: 0,
    },
    items: [
      { eagle_id: 'item-2' },
      { eagle_id: 'item-1' },
    ],
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const executeAction = status.next_actions.find(action => action.id === 'execute-proposals');

  assert.ok(executeAction);
  assert.match(executeAction.command, /--from-prepared/);
  assert.match(executeAction.command, /eagle-ai-proposal-run-description-gaps-prepared\.json/);
  assert.match(executeAction.command, /eagle-ai-proposal-run-description-gaps-executed\.json/);
  assert.ok(status.next_actions.some(action => action.id === 'proposal-execution-plan'));
});

test('surfaces matching proposal execution plan for prepared batches', () => {
  const reports = tempReports();
  const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 0,
      untagged_items: 1,
      missing_description_items: 1,
      issue_counts: { missing_core_facets: 1 },
    },
  });
  writeJson(prepared, {
    status: 'prepared',
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    proposals: [{ eagle_id: 'item-1', status: 'prepared', prompt: '{}' }],
  });
  writeJson(join(reports, 'eagle-proposal-manifest-current.json'), {
    source_proposal_path: prepared,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: false,
    run_status: 'prepared',
    summary: {
      item_count: 1,
      prompt_count: 1,
      image_requested_count: 0,
      image_available_count: 0,
      image_missing_count: 0,
    },
    items: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-proposal-execution-plan-current.json'), {
    kind: 'eagle_proposal_execution_plan',
    generated_at: 'plan-at',
    dry_run: true,
    model_calls_made: false,
    writes_to_eagle: false,
    writes_to_supabase: false,
    prepared_run_path: prepared,
    manifest_path: join(reports, 'eagle-proposal-manifest-current.json'),
    output_path: join(reports, 'eagle-ai-proposal-run-description-gaps-executed.json'),
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    ready: false,
    blockers: [{ id: 'missing_ai_key', message: 'Missing OPENROUTER_API_KEY' }],
    summary: {
      item_count: 1,
      prepared_run_valid: true,
      manifest_valid: true,
      pending_drift_decision_count: 0,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const executeAction = status.next_actions.find(action => action.id === 'execute-proposals');

  assert.equal(status.artifacts.proposal_execution_plan.present, true);
  assert.equal(status.artifacts.proposal_execution_plan.summary.blocker_count, 1);
  assert.equal(status.next_actions.some(action => action.id === 'proposal-execution-plan'), false);
  assert.deepEqual(executeAction.blocked_by, ['Missing OPENROUTER_API_KEY']);
  assert.match(output, /Proposal execution plan:/);
  assert.match(output, /ready no, 1 blockers/);
});

test('keeps latest reviewed proposal and prepared execution batch visible separately', () => {
  const reports = tempReports();
  const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
  const reviewed = join(reports, 'eagle-ai-proposal-run-codex-visual-reviewed.json');
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 2,
    rows: [{ eagle_id: 'item-1' }, { eagle_id: 'item-2' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 2,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 1,
      missing_description_items: 1,
      issue_counts: { missing_core_facets: 1 },
    },
  });
  writeJson(prepared, {
    status: 'prepared',
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    proposals: [{ eagle_id: 'item-1', status: 'prepared', prompt: '{}' }],
  });
  writeJson(join(reports, 'eagle-proposal-manifest-current.json'), {
    source_proposal_path: prepared,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: false,
    run_status: 'prepared',
    summary: {
      item_count: 1,
      prompt_count: 1,
      image_requested_count: 0,
      image_available_count: 0,
      image_missing_count: 0,
    },
    items: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-proposal-execution-plan-current.json'), {
    kind: 'eagle_proposal_execution_plan',
    dry_run: true,
    model_calls_made: false,
    writes_to_eagle: false,
    writes_to_supabase: false,
    prepared_run_path: prepared,
    output_path: join(reports, 'eagle-ai-proposal-run-description-gaps-executed.json'),
    ready: false,
    blockers: [{ id: 'missing_ai_key', message: 'Missing OPENROUTER_API_KEY' }],
    summary: { item_count: 1, prepared_run_valid: true, manifest_valid: true },
  });
  writeJson(reviewed, {
    status: 'completed',
    provider: 'codex-manual',
    model: 'codex-visual-review',
    proposals: [{
      eagle_id: 'item-2',
      status: 'approved',
      proposal: {
        eagle_id: 'item-2',
        status: 'approved',
        safe_auto_tags: ['photo'],
        review_tags: [],
        blocked_tags: [],
      },
    }],
  });
  writeJson(join(reports, 'eagle-proposal-quality-codex-visual-reviewed.json'), {
    summary: { item_count: 1, ready_for_apply_count: 1, human_review_count: 0, error_item_count: 0 },
  });
  writeJson(join(reports, 'eagle-apply-plan-codex-visual-reviewed.json'), {
    dry_run: true,
    summary: { planned_count: 1, skipped_count: 0 },
  });
  const later = new Date('2026-05-23T00:01:00.000Z');
  utimesSync(prepared, later, later);

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const executeAction = status.next_actions.find(action => action.id === 'execute-proposals');

  assert.equal(status.artifacts.proposal.path, reviewed);
  assert.equal(status.artifacts.prepared_proposal.path, prepared);
  assert.equal(status.artifacts.proposal_quality.present, true);
  assert.equal(status.artifacts.proposal_execution_plan.present, true);
  assert.deepEqual(executeAction.blocked_by, ['Missing OPENROUTER_API_KEY']);
  assert.match(output, /Proposal run: .*codex-visual-reviewed\.json/);
  assert.match(output, /Prepared proposal run: .*description-gaps-prepared\.json/);
});

test('does not recommend re-executing a prepared batch when its executed output is current', () => {
  const reports = tempReports();
  const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
  const executed = join(reports, 'eagle-ai-proposal-run-description-gaps-executed.json');
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 0,
      untagged_items: 1,
      missing_description_items: 1,
      issue_counts: { missing_core_facets: 1 },
    },
  });
  writeJson(prepared, {
    status: 'prepared',
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    proposals: [{ eagle_id: 'item-1', status: 'prepared', prompt: '{}' }],
  });
  writeJson(join(reports, 'eagle-proposal-manifest-current.json'), {
    source_proposal_path: prepared,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: false,
    run_status: 'prepared',
    summary: {
      item_count: 1,
      prompt_count: 1,
      image_requested_count: 1,
      image_available_count: 1,
      image_missing_count: 0,
    },
    items: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-proposal-execution-plan-current.json'), {
    kind: 'eagle_proposal_execution_plan',
    dry_run: true,
    model_calls_made: false,
    writes_to_eagle: false,
    writes_to_supabase: false,
    prepared_run_path: prepared,
    output_path: executed,
    ready: false,
    blockers: [{ id: 'missing_ai_key', message: 'Missing OPENROUTER_API_KEY' }],
    summary: { item_count: 1, prepared_run_valid: true, manifest_valid: true },
  });
  writeJson(executed, {
    status: 'completed',
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    proposals: [{
      eagle_id: 'item-1',
      status: 'pending',
      proposal: {
        eagle_id: 'item-1',
        status: 'pending',
        safe_auto_tags: ['pattern'],
        review_tags: ['decorative railing'],
        blocked_tags: [],
      },
    }],
  });
  writeJson(join(reports, 'eagle-proposal-quality-description-gaps-executed.json'), {
    summary: { item_count: 1, ready_for_apply_count: 0, human_review_count: 1, error_item_count: 0 },
  });
  writeJson(join(reports, 'eagle-review-packet-description-gaps-executed.json'), {
    summary: { item_count: 1, edit_count: 1, issue_count: 1 },
  });
  const later = new Date('2026-05-23T00:02:00.000Z');
  utimesSync(executed, later, later);

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });

  assert.equal(status.artifacts.proposal.path, executed);
  assert.equal(status.artifacts.prepared_proposal.path, prepared);
  assert.equal(status.next_actions.some(action => action.id === 'execute-proposals'), false);
  assert.equal(status.next_actions.some(action => action.id === 'human-review'), true);
});

test('matches review/apply artifacts to the reviewed lane while prepared execution stays separate', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 2,
    rows: [{ eagle_id: 'item-1' }, { eagle_id: 'item-2' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 2,
      average_score: 71,
      tagged_items: 0,
      untagged_items: 2,
      missing_description_items: 2,
      issue_counts: { missing_core_facets: 2 },
    },
  });
  writeJson(join(reports, 'eagle-ai-proposal-run-old-reviewed.json'), {
    status: 'completed',
    proposals: [{ eagle_id: 'old-item', proposal: { eagle_id: 'old-item', safe_auto_tags: ['render'] } }],
  });
  writeJson(join(reports, 'eagle-proposal-quality-old-reviewed.json'), {
    summary: { item_count: 1, ready_for_apply_count: 1, human_review_count: 0, error_item_count: 0 },
  });
  writeJson(join(reports, 'eagle-review-packet-old-reviewed.json'), {
    summary: { item_count: 1, edit_count: 1, issue_count: 0 },
  });
  writeJson(join(reports, 'eagle-apply-plan-old-reviewed.json'), {
    dry_run: true,
    summary: { planned_count: 1, skipped_count: 0 },
  });
  writeJson(join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json'), {
    status: 'prepared',
    proposals: [
      { eagle_id: 'item-1', status: 'prepared' },
      { eagle_id: 'item-2', status: 'prepared' },
    ],
  });
  writeJson(join(reports, 'eagle-proposal-manifest-current.json'), {
    source_proposal_path: join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json'),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: { item_count: 2, prompt_count: 2, image_requested_count: 2, image_available_count: 2 },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);

  assert.equal(status.artifacts.proposal.path, join(reports, 'eagle-ai-proposal-run-old-reviewed.json'));
  assert.equal(status.artifacts.prepared_proposal.path, join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json'));
  assert.equal(status.artifacts.proposal.summary.item_count, 1);
  assert.equal(status.artifacts.proposal_manifest.present, true);
  assert.equal(status.artifacts.proposal_quality.present, true);
  assert.equal(status.artifacts.review_packet.present, true);
  assert.equal(status.artifacts.apply_plan.present, true);
  assert.match(output, /Proposal run: .*old-reviewed\.json/);
  assert.match(output, /Prepared proposal run: .*description-gaps-prepared\.json/);
});

test('surfaces search evaluation warnings as enrichment targets', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-search-index-current.json'), {
    generated_at: 'search-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: { document_count: 1, with_enriched_tags_count: 0, with_safe_tags_count: 0, with_review_tags_count: 0, with_facets_count: 1 },
  });
  writeJson(join(reports, 'eagle-search-eval-current.json'), {
    generated_at: 'eval-at',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      document_count: 1,
      query_count: 2,
      pass_count: 1,
      low_recall_count: 1,
      zero_result_count: 0,
      warning_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'review-search-eval');

  assert.equal(status.artifacts.search_eval.summary.warning_count, 1);
  assert.equal(action.ready, true);
  assert.match(action.reason, /Search evaluation has 1 warning checks/);
  assert.match(output, /Search evaluation:/);
});

test('marks schema apply action blocked when the database url is missing', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'schema-apply');

  assert.equal(action.ready, false);
  assert.deepEqual(action.blocked_by, ['Missing SUPABASE_DB_URL']);
  assert.match(output, /Apply the Supabase workflow schema \[blocked: Missing SUPABASE_DB_URL\]/);
});

test('recommends AI enrichment after taxonomy promotion candidates are clear', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: { missing_core_facets: 1 },
      missing_facet_counts: { lighting: 1 },
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: {
      normalization: 2,
      blocked_or_vague: 1,
      split_or_prefixed: 1,
      promote_or_map: 0,
      review_or_ignore: 0,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const action = status.next_actions.find(item => item.id === 'execute-ai-batch');
  const cleanup = status.next_actions.find(item => item.id === 'cleanup-plan');

  assert.equal(cleanup.ready, true);
  assert.equal(action.ready, false);
  assert.deepEqual(action.blocked_by, ['Missing OPENROUTER_API_KEY']);
});

test('turns drift into a review packet action before enrichment', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-sync-diff-current.json'), {
    summary: {
      added_count: 0,
      removed_count: 1,
      changed_count: 0,
      unchanged_count: 0,
    },
    current: { complete_source_scan: true },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const action = status.next_actions.find(item => item.id === 'resolve-drift');

  assert.equal(action.ready, true);
  assert.match(action.command, /drift-review --diff/);
});

test('prefers active drift reports over full include-deleted evidence reports', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-sync-diff-api-current.json'), {
    summary: {
      added_count: 0,
      removed_count: 1,
      changed_count: 0,
      unchanged_count: 2,
    },
  });
  writeJson(join(reports, 'eagle-sync-diff-current-full.json'), {
    summary: {
      added_count: 10,
      removed_count: 0,
      changed_count: 1,
      unchanged_count: 2,
    },
  });

  const paths = findWorkflowArtifacts(reports);

  assert.equal(paths.drift.endsWith('eagle-sync-diff-api-current.json'), true);
});

test('opens pending drift review decisions when review packet exists', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-sync-diff-current.json'), {
    summary: {
      added_count: 0,
      removed_count: 1,
      changed_count: 0,
      unchanged_count: 0,
    },
    current: { complete_source_scan: true },
  });
  writeJson(join(reports, 'eagle-drift-review-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      review_item_count: 1,
      pending_decision_count: 1,
      high_risk_count: 1,
    },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const action = status.next_actions.find(item => item.id === 'review-drift');

  assert.equal(action.ready, true);
  assert.match(action.command, /eagle-drift-review-current\.json/);
  assert.equal(status.artifacts.drift_review.summary.pending_decision_count, 1);
});

test('offers no-write safe drift suggestion acceptance before manual drift review', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });
  writeJson(join(reports, 'eagle-sync-diff-current.json'), {
    summary: {
      added_count: 0,
      removed_count: 0,
      changed_count: 1,
      unchanged_count: 0,
    },
    current: { complete_source_scan: true },
  });
  writeJson(join(reports, 'eagle-drift-review-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      review_item_count: 1,
      pending_decision_count: 1,
      high_risk_count: 0,
    },
    entries: [
      {
        review_id: 'changed:item-1:1',
        drift_type: 'changed',
        decision: 'pending',
        suggested_decision: 'accept_eagle_change',
        can_auto_accept_suggestion: true,
      },
    ],
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor: doctorReadyExceptPublish });
  const action = status.next_actions.find(item => item.id === 'review-drift');
  const output = formatWorkflowStatus(status);

  assert.equal(action.ready, true);
  assert.match(action.command, /--accept-safe-suggestions/);
  assert.equal(status.artifacts.drift_review.summary.safe_suggestion_count, 1);
  assert.match(output, /1 safe suggestions/);
});

test('recommends baseline audit first when reports are missing', () => {
  const status = buildWorkflowStatus({
    reportDir: tempReports(),
    doctor: {
      readiness: {
        can_audit: false,
      },
    },
  });

  assert.equal(status.next_actions[0].id, 'audit-baseline');
  assert.equal(status.next_actions[0].ready, false);
  assert.deepEqual(status.next_actions[0].blocked_by, ['Supabase eagle_items is not ready']);
});

test('surfaces unexpected Eagle Web API response shapes as a next action', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 0,
      issue_counts: {},
    },
  });

  const status = buildWorkflowStatus({
    reportDir: reports,
    doctor: {
      ...doctorReadyExceptPublish,
      eagle: {
        reachable: true,
        response_shape_ok: false,
        base_url: 'http://localhost:41593',
        diagnosis: {
          code: 'generic_app_payload',
          message: 'The configured URL is returning Eagle app metadata for every endpoint, not Web API V2.',
        },
      },
      readiness: {
        ...doctorReadyExceptPublish.readiness,
        can_apply_to_eagle: false,
      },
    },
  });
  const output = formatWorkflowStatus(status);
  const action = status.next_actions.find(item => item.id === 'fix-eagle-web-api');

  assert.equal(action.ready, true);
  assert.match(action.reason, /returning Eagle app metadata/);
  assert.match(output, /Eagle Web API response shape: unexpected/);
});

test('formats workflow status for quick handoff reading', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), {
    row_count: 1,
    rows: [{ eagle_id: 'item-1' }],
  });
  writeJson(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), {
    summary: {
      active_items: 1,
      average_score: 71,
      tagged_items: 1,
      untagged_items: 0,
      missing_description_items: 1,
      issue_counts: { missing_description: 1 },
      missing_facet_counts: { composition: 1 },
    },
  });

  const output = formatWorkflowStatus(buildWorkflowStatus({
    reportDir: reports,
    doctor: doctorReadyExceptPublish,
  }));

  assert.match(output, /Eagle Metadata Workflow Status/);
  assert.match(output, /execute AI \(openrouter\/google\/gemini-3\.5-flash\): no/);
  assert.match(output, /Metadata audit:/);
  assert.match(output, /Top Audit Issues/);
  assert.match(output, /Top Missing Facets/);
  assert.match(output, /composition: 1/);
  assert.match(output, /Next Actions/);
});
