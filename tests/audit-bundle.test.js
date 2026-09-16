import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildAuditBundle,
  formatAuditBundle,
} from '../lib/audit-bundle.js';
import { buildWorkflowStatus } from '../lib/status.js';

function tempReports() {
  return mkdtempSync(join(tmpdir(), 'eagle-kit-audit-bundle-'));
}

function writeJson(path, data) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

const doctor = {
  ai: {
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    ready: false,
    key_env: 'OPENROUTER_API_KEY',
  },
  schema_apply: {
    db_url_configured: false,
    db_url_env: 'SUPABASE_DB_URL',
    migration_exists: true,
    migration_matches_generated_schema: true,
    schema_safety: {
      ready: true,
      table_count: 9,
      rls_enabled_count: 9,
      view_count: 2,
      security_invoker_view_count: 2,
      security_definer_count: 0,
    },
  },
  readiness: {
    can_audit: true,
    can_use_local_fallback: true,
    can_prepare_proposals: true,
    can_execute_ai: false,
    can_apply_to_eagle: true,
    can_publish_workflow: false,
  },
};

test('builds a read-only audit bundle from workflow status', () => {
  const reports = tempReports();
  writeJson(join(reports, 'eagle-baseline-snapshot-current.json'), {
    row_count: 2,
    rows: [
      { eagle_id: 'item-1', is_deleted: false },
      { eagle_id: 'item-2', is_deleted: false },
    ],
  });
  writeJson(join(reports, 'eagle-metadata-audit-current.json'), {
    summary: {
      active_items: 2,
      average_score: 71,
      untagged_items: 1,
      missing_description_items: 1,
      issue_counts: { missing_core_facets: 2 },
      missing_facet_counts: { composition: 2 },
    },
  });
  writeJson(join(reports, 'eagle-taxonomy-candidates-current.json'), {
    summary: { normalization: 1, blocked_or_vague: 0, split_or_prefixed: 0, promote_or_map: 0 },
  });
  writeJson(join(reports, 'eagle-sync-diff-current.json'), {
    summary: { added_count: 0, removed_count: 0, changed_count: 0, unchanged_count: 2 },
  });
  writeJson(join(reports, 'eagle-drift-review-current.json'), {
    summary: { review_item_count: 0, pending_decision_count: 0, high_risk_count: 0 },
    entries: [],
  });
  writeJson(join(reports, 'eagle-ai-proposal-run-current-reviewed.json'), {
    status: 'completed',
    proposals: [
      { status: 'approved', proposal: { status: 'approved', safe_auto_tags: ['render'], review_tags: [], blocked_tags: [] } },
    ],
  });
  writeJson(join(reports, 'eagle-proposal-quality-current-reviewed.json'), {
    summary: { item_count: 1, ready_for_apply_count: 1, human_review_count: 0, error_item_count: 0 },
  });
  writeJson(join(reports, 'eagle-apply-plan-current-reviewed.json'), {
    dry_run: true,
    summary: { planned_count: 1, skipped_count: 0 },
  });
  writeJson(join(reports, 'eagle-search-index-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      document_count: 2,
      with_enriched_tags_count: 1,
      with_review_tags_count: 0,
      with_facets_count: 2,
    },
  });
  writeJson(join(reports, 'eagle-search-eval-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: { query_count: 2, pass_count: 2, warning_count: 0 },
  });
  writeJson(join(reports, 'eagle-cleanup-review-groups-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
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
  writeJson(join(reports, 'eagle-cleanup-apply-plan-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: { planned_count: 1, skipped_count: 0 },
  });
  writeJson(join(reports, 'eagle-cleanup-impact-current.json'), {
    dry_run: true,
    writes_to_eagle: false,
    summary: { warnings_count: 1, blocker_count: 0 },
  });

  const status = buildWorkflowStatus({ reportDir: reports, doctor });
  const bundle = buildAuditBundle({ status });
  const markdown = formatAuditBundle(bundle);

  assert.equal(bundle.kind, 'eagle_audit_bundle');
  assert.equal(bundle.writes_to_eagle, false);
  assert.equal(bundle.writes_to_supabase, false);
  assert.equal(bundle.key_metrics.active_items, 2);
  assert.equal(bundle.key_metrics.search_eval_warning_count, 0);
  assert.equal(bundle.key_metrics.cleanup_review_warnings, 3);
  assert.equal(bundle.key_metrics.cleanup_review_broad_change_groups, 1);
  assert.equal(bundle.key_metrics.write_guard_blocker_count, 2);
  assert.equal(bundle.key_metrics.write_guard_blocked_paths, 2);
  assert.equal(bundle.safety_gates.find(item => item.label === 'Live AI execution').blocked, true);
  assert.equal(bundle.milestones.find(item => item.id === 'search_checked').status, 'done');
  assert.equal(bundle.write_guard_checks.find(item => item.id === 'proposal-apply-dry-run').status, 'verified');
  assert.equal(bundle.write_guard_checks.find(item => item.id === 'proposal-real-apply').status, 'gated');
  assert.equal(bundle.write_guard_checks.find(item => item.id === 'cleanup-real-apply').status, 'blocked');
  assert.match(bundle.write_guard_checks.find(item => item.id === 'cleanup-real-apply').evidence, /grouped cleanup operations still need review/);
  assert.equal(bundle.write_guard_checks.find(item => item.id === 'supabase-publish').status, 'blocked');
  assert.equal(bundle.trust_checklist.find(item => item.id === 'baseline-preserved').status, 'done');
  assert.equal(bundle.trust_checklist.find(item => item.id === 'live-ai-gated').status, 'blocked');
  assert.equal(bundle.trust_checklist.find(item => item.id === 'reviewed-apply-only').status, 'done');
  assert.equal(bundle.trust_checklist.find(item => item.id === 'supabase-schema-safety').status, 'done');
  assert.equal(bundle.artifact_integrity.snapshot.present, true);
  assert.equal(bundle.artifact_integrity.snapshot.sha256.length, 64);
  assert.equal(bundle.artifact_integrity.search_index.writes_to_eagle, false);
  assert.equal(bundle.artifact_integrity.search_eval.writes_to_supabase, false);
  assert.equal(bundle.key_metrics.artifact_provenance_blocker_count, 0);
  assert.ok(bundle.key_metrics.artifact_provenance_warning_count > 0);
  assert.ok(bundle.artifact_provenance_warnings.some(item => item.code === 'artifact_write_flags_unknown'));
  assert.match(markdown, /Eagle Metadata Audit Bundle/);
  assert.match(markdown, /Write Guard Checks/);
  assert.match(markdown, /Write guards: 2 blockers across 2 blocked paths/);
  assert.match(markdown, /Trust Checklist/);
  assert.match(markdown, /Artifact Provenance Warnings/);
  assert.match(markdown, /Artifact Integrity/);
  assert.match(markdown, /Cleanup grouped review: 3 in-sheet warnings across 1 broad-change groups/);
  assert.match(markdown, /snapshot/);
  assert.match(markdown, /Keep the Supabase workflow schema safe/);
  assert.match(markdown, /Preserve the current Supabase\/Eagle metadata baseline/);
  assert.match(markdown, /Missing OPENROUTER_API_KEY/);
  assert.match(markdown, /No Eagle or Supabase metadata was changed|writes nothing to Eagle or Supabase/);
});
