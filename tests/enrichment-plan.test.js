import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildEnrichmentPlan,
  formatEnrichmentPlanMarkdown,
} from '../lib/enrichment-plan.js';

test('builds a no-write enrichment plan with proposal commands from audit evidence', () => {
  const auditReport = {
    summary: {
      active_items: 3,
      issue_counts: { missing_core_facets: 3 },
      core_facet_coverage: [
        { facet: 'composition', coverage_pct: 0, missing_items: 3 },
        { facet: 'lighting', coverage_pct: 33, missing_items: 2 },
      ],
    },
    items: [
      { eagle_id: 'item-1', name: 'Missing', score: 33, issues: ['missing_description', 'missing_core_facets'], missing_facets: ['composition', 'lighting'] },
      { eagle_id: 'item-2', name: 'Weak', score: 50, issues: ['missing_core_facets'], missing_facets: ['composition'] },
      { eagle_id: 'item-3', name: 'Okay', score: 80, issues: [], missing_facets: [] },
    ],
  };
  const descriptionAudit = {
    summary: {
      active_items: 3,
      missing_description_count: 1,
      weak_description_count: 2,
    },
    high_priority_enrichment: [
      { eagle_id: 'item-1', name: 'Missing', audit_score: 33, quality_score: 0, recommendation: 'generate_description', missing_facets: ['composition'] },
    ],
    missing_descriptions: [
      { eagle_id: 'item-1', name: 'Missing', audit_score: 33, quality_score: 0, recommendation: 'generate_description', missing_facets: ['composition'] },
    ],
    thin_descriptions: [
      { eagle_id: 'item-2', name: 'Weak', audit_score: 50, quality_score: 20, recommendation: 'expand_description', missing_facets: ['composition'] },
    ],
  };
  const tagInventory = {
    summary: { review_queue_assignment_count: 4 },
    review_queue: [
      { normalized_tag: 'light', display_tag: 'light', canonical_tag: 'light', action: 'blocked', recommendation: 'remove_or_replace_vague_tag' },
    ],
  };
  const searchEval = { summary: { warning_count: 0 }, results: [] };

  const plan = buildEnrichmentPlan({
    auditReport,
    descriptionAudit,
    tagInventory,
    searchEval,
    sourceArtifacts: { audit: 'reports/audit.json' },
    batchSize: 2,
    topLimit: 5,
  });
  const markdown = formatEnrichmentPlanMarkdown(plan);

  assert.equal(plan.kind, 'eagle_enrichment_plan');
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.writes_to_supabase, false);
  assert.equal(plan.operating_policy.proposal_only_before_review, true);
  assert.equal(plan.summary.proposal_batch_count, 4);
  assert.equal(plan.batches[0].id, 'description-gaps');
  assert.match(plan.batches[0].prepare_command, /propose --ids item-1/);
  assert.match(plan.batches[0].manifest_command, /proposal-manifest/);
  assert.ok(plan.batches.some(batch => batch.id === 'missing-composition'));
  assert.ok(plan.batches.some(batch => batch.id === 'legacy-tag-cleanup'));
  assert.match(markdown, /Eagle Enrichment Plan/);
  assert.match(markdown, /Prepared proposal commands still make no model calls/);
});
