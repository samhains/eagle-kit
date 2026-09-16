import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCleanupImpactReport,
  formatCleanupImpactMarkdown,
} from '../lib/cleanup-impact.js';

const cleanupPlan = {
  generated_at: 'cleanup-at',
  suggested_review_only: true,
  entries: [
    {
      eagle_id: 'item-1',
      operations: [
        {
          action: 'review_remove_blocked_tag',
          raw_tag: 'light',
          decision: 'approve',
          add_tags: [],
          remove_tags: ['light'],
        },
      ],
    },
  ],
};

const applyPlan = {
  generated_at: 'apply-at',
  suggested_review_only: true,
  planned: [
    {
      eagle_id: 'item-1',
      before_tags: ['light', 'photo'],
      after_tags: ['photo'],
      applied_tags: [],
      removed_tags: ['light'],
    },
    {
      eagle_id: 'item-2',
      before_tags: ['Creature/Clothing'],
      after_tags: ['creature', 'fashion'],
      applied_tags: ['creature', 'fashion'],
      removed_tags: ['Creature/Clothing'],
    },
  ],
  skipped: [],
};

test('builds a no-write cleanup impact report from cleanup and apply plans', () => {
  const report = buildCleanupImpactReport({ cleanupPlan, applyPlan });

  assert.equal(report.dry_run, true);
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.suggested_review_only, true);
  assert.equal(report.summary.planned_count, 2);
  assert.equal(report.summary.add_tag_count, 2);
  assert.equal(report.summary.remove_tag_count, 2);
  assert.equal(report.summary.net_tag_change, 0);
  assert.equal(report.warnings[0].code, 'suggested_preview_only');
  assert.equal(report.review_gate.real_apply_ready, false);
  assert.equal(report.review_gate.required_actions[0].code, 'replace_suggested_preview');
  assert.equal(report.review_checklist[0].code, 'suggested_preview_only');
  assert.deepEqual(report.top_added_tags.slice(0, 2), [
    { tag: 'creature', count: 1 },
    { tag: 'fashion', count: 1 },
  ]);
  assert.equal(report.operation_groups[0].action, 'review_remove_blocked_tag');
});

test('formats cleanup impact markdown for review', () => {
  const markdown = formatCleanupImpactMarkdown(buildCleanupImpactReport({ cleanupPlan, applyPlan }));

  assert.match(markdown, /Eagle Cleanup Impact Report/);
  assert.match(markdown, /Suggested preview only: yes/);
  assert.match(markdown, /Apply Gate/);
  assert.match(markdown, /real_apply_ready: no/);
  assert.match(markdown, /Review Checklist/);
  assert.match(markdown, /suggested_preview_only/);
  assert.match(markdown, /Top Added Tags/);
  assert.match(markdown, /Highest Churn Items/);
});
