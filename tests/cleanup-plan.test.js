import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyCleanupPlanEdits,
  applyCleanupReviewSuggestions,
  buildCleanupPlan,
  buildCleanupReviewGroups,
  formatCleanupPlanMarkdown,
  formatCleanupReviewGroupsMarkdown,
} from '../lib/cleanup-plan.js';

const taxonomy = {
  version: 'test',
  blockedTags: ['textural', 'light'],
  genericTags: ['reference'],
  synonyms: {
    textural: 'texture',
    bright: 'bright lighting',
  },
  facets: {
    medium: { values: { texture: [] } },
    lighting: { values: { 'bright lighting': [] } },
    subject: { values: { creature: [] } },
    domain: { values: { fashion: ['clothing'] } },
  },
};

const report = {
  summary: { generated_at: 'audit-at' },
  items: [
    {
      eagle_id: 'item-1',
      name: 'Needs cleanup',
      score: 62,
      tags: ['Textural', 'bright', 'reference', 'Creature/Clothing', 'render'],
      issues: ['blocked_or_vague_tags', 'normalization_candidates', 'generic_tags', 'prefixed_or_review_tags'],
      tag_classifications: [
        { raw: 'Textural', normalized: 'textural', canonical: 'textural', action: 'blocked', facet: null, reason: 'blocked' },
        { raw: 'bright', normalized: 'bright', canonical: 'bright lighting', action: 'normalize', facet: 'lighting', reason: 'synonym' },
        { raw: 'reference', normalized: 'reference', canonical: 'reference', action: 'generic', facet: null, reason: 'generic' },
        { raw: 'Creature/Clothing', normalized: 'creature/clothing', canonical: 'creature/clothing', action: 'review', facet: null, reason: 'compound' },
        { raw: 'render', normalized: 'render', canonical: 'render', action: 'keep', facet: 'medium', reason: 'controlled' },
      ],
    },
  ],
};

test('builds a no-write cleanup plan from audit classifications', () => {
  const plan = buildCleanupPlan({ report, taxonomy, limit: 10 });
  const entry = plan.entries[0];

  assert.equal(plan.dry_run, true);
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.review_required, true);
  assert.equal(plan.summary.item_count, 1);
  assert.equal(plan.summary.operation_count, 4);
  assert.equal(plan.summary.low_risk_operation_count, 1);
  assert.equal(plan.summary.manual_review_operation_count, 3);
  assert.equal(plan.summary.destructive_review_count, 3);
  assert.equal(plan.summary.action_counts.replace_with_canonical, 1);
  assert.equal(plan.summary.action_counts.replace_blocked_with_canonical, 1);
  assert.equal(plan.summary.action_counts.review_remove_generic_tag, 1);
  assert.equal(plan.summary.action_counts.review_compound_or_prefixed_tag, 1);
  assert.deepEqual(entry.add_tags, ['texture', 'bright lighting']);
  assert.deepEqual(entry.remove_tags, ['Textural', 'bright', 'reference', 'Creature/Clothing']);
  assert.deepEqual(entry.low_risk_add_tags, ['bright lighting']);
  assert.deepEqual(entry.low_risk_remove_tags, ['bright']);
  assert.deepEqual(entry.manual_review_add_tags, ['texture']);
  assert.deepEqual(entry.manual_review_remove_tags, ['Textural', 'reference', 'Creature/Clothing']);
  assert.deepEqual(entry.low_risk_after_tags_preview, ['Textural', 'reference', 'Creature/Clothing', 'render', 'bright lighting']);
  assert.deepEqual(entry.after_tags_preview, ['render', 'texture', 'bright lighting']);
  assert.deepEqual(entry.approved_after_tags_preview, ['Textural', 'bright', 'reference', 'Creature/Clothing', 'render']);
  assert.equal(plan.summary.pending_decision_count, 4);
  assert.deepEqual(plan.summary.decision_counts, { pending: 4 });
  assert.equal(entry.operations[0].default_decision, 'pending');
  assert.equal(entry.operations[1].review_tier, 'low_risk_replacement');
  assert.equal(entry.operations[1].recommended_decision, 'approve');
  assert.equal(entry.review_decisions.length, 4);
});

test('applies cleanup decisions and recomputes approved previews without writing', () => {
  const reviewed = applyCleanupPlanEdits(
    buildCleanupPlan({ report, taxonomy, limit: 10 }),
    {
      edits: [
        {
          operation_id: 'item-1:1:replace_blocked_with_canonical:textural',
          decision: 'edit',
          add_tags: ['material reference'],
          remove_tags: ['Textural'],
          reviewer_note: 'Prefer utility tag for this one.',
        },
        {
          operation_id: 'item-1:2:replace_with_canonical:bright',
          decision: 'approve',
        },
        {
          operation_id: 'item-1:3:review_remove_generic_tag:reference',
          decision: 'reject',
        },
      ],
    },
  );
  const entry = reviewed.entries[0];

  assert.equal(reviewed.dry_run, true);
  assert.equal(reviewed.writes_to_eagle, false);
  assert.equal(reviewed.summary.pending_decision_count, 1);
  assert.equal(reviewed.summary.approved_operation_count, 1);
  assert.equal(reviewed.summary.edited_operation_count, 1);
  assert.equal(reviewed.summary.rejected_operation_count, 1);
  assert.deepEqual(reviewed.summary.decision_counts, {
    approve: 1,
    edit: 1,
    pending: 1,
    reject: 1,
  });
  assert.deepEqual(entry.approved_add_tags, ['material reference', 'bright lighting']);
  assert.deepEqual(entry.approved_remove_tags, ['Textural', 'bright']);
  assert.deepEqual(entry.approved_after_tags_preview, ['reference', 'Creature/Clothing', 'render', 'material reference', 'bright lighting']);
  assert.equal(entry.review_decisions[0].decision, 'edit');
  assert.equal(entry.review_decisions[0].reviewer_note, 'Prefer utility tag for this one.');
  assert.equal(reviewed.cleanup_edit_summary.applied_count, 3);
});

test('can explicitly approve low-risk cleanup operations in a no-write review pass', () => {
  const reviewed = applyCleanupPlanEdits(
    buildCleanupPlan({ report, taxonomy, limit: 10 }),
    [],
    { approveLowRisk: true },
  );

  assert.equal(reviewed.summary.approved_operation_count, 1);
  assert.equal(reviewed.summary.pending_decision_count, 3);
  assert.equal(reviewed.cleanup_edit_summary.low_risk_approved_count, 1);
  assert.deepEqual(reviewed.entries[0].approved_add_tags, ['bright lighting']);
});

test('builds grouped cleanup review artifacts for pending manual decisions', () => {
  const reviewed = applyCleanupPlanEdits(
    buildCleanupPlan({ report, taxonomy, limit: 10 }),
    [],
    { approveLowRisk: true },
  );
  const groups = buildCleanupReviewGroups(reviewed, { sampleLimit: 2, taxonomy });

  assert.equal(groups.dry_run, true);
  assert.equal(groups.writes_to_eagle, false);
  assert.equal(groups.summary.group_count, 3);
  assert.equal(groups.summary.pending_operation_count, 3);
  assert.equal(groups.summary.destructive_review_count, 3);
  assert.equal(groups.summary.review_warning_count, 0);
  assert.equal(groups.summary.broad_change_group_count, 0);
  assert.equal(groups.summary.sample_count, 3);
  assert.equal(groups.summary.sample_image_count, 0);
  assert.equal(groups.group_decisions.length, 3);
  assert.equal(groups.groups[0].operation_count, 1);
  assert.equal(groups.groups.some(group => group.action === 'review_compound_or_prefixed_tag'), true);
  assert.equal(groups.groups.find(group => group.action === 'replace_blocked_with_canonical').add_tags[0], 'texture');
  const compound = groups.groups.find(group => group.action === 'review_compound_or_prefixed_tag');
  assert.equal(compound.suggested_decision, 'edit');
  assert.deepEqual(compound.suggested_add_tags, ['creature', 'fashion']);
  assert.match(compound.review_question, /Creature\/Clothing/);
  assert.match(compound.decision_effects.approve, /1 operation/);
  assert.equal(groups.group_decisions.find(group => group.group_id === compound.group_id).suggested_decision, 'edit');
  assert.match(groups.group_decisions.find(group => group.group_id === compound.group_id).review_question, /Creature\/Clothing/);
});

test('grouped cleanup review flags broad group changes near the decision', () => {
  const reviewed = applyCleanupPlanEdits(
    buildCleanupPlan({ report, taxonomy, limit: 10 }),
    [],
    { approveLowRisk: true },
  );
  const groups = buildCleanupReviewGroups(reviewed, {
    sampleLimit: 2,
    taxonomy,
    broadChangeThreshold: 1,
  });
  const compound = groups.groups.find(group => group.action === 'review_compound_or_prefixed_tag');
  const decision = groups.group_decisions.find(group => group.group_id === compound.group_id);
  const markdown = formatCleanupReviewGroupsMarkdown(groups);

  assert.equal(groups.summary.broad_change_group_count, 3);
  assert.equal(groups.summary.review_warning_count, 6);
  assert.equal(compound.review_warnings.length, 3);
  assert.equal(decision.review_warnings.length, 3);
  assert.match(compound.review_warnings[0].message, /would add/);
  assert.match(markdown, /review_warning_count: 6/);
  assert.match(markdown, /Review warnings:/);
  assert.match(markdown, /broad_group_addition/);
});

test('can add local image previews to grouped cleanup samples without writing', () => {
  const plan = buildCleanupPlan({ report, taxonomy, limit: 10 });
  const groups = buildCleanupReviewGroups(plan, {
    includeImages: true,
    imagePathById: eagleId => `/tmp/eagle review/${eagleId}.jpg`,
    taxonomy,
  });
  const markdown = formatCleanupReviewGroupsMarkdown(groups);

  assert.equal(groups.writes_to_eagle, false);
  assert.equal(groups.summary.sample_image_count, groups.summary.sample_count);
  assert.equal(groups.groups[0].samples[0].image_path, '/tmp/eagle review/item-1.jpg');
  assert.match(markdown, /!\[item-1/);
  assert.match(markdown, /Image path: \/tmp\/eagle review\/item-1\.jpg/);
  assert.match(markdown, /sample_image_count:/);
});

test('applies grouped cleanup decisions through operation ids', () => {
  const plan = buildCleanupPlan({ report, taxonomy, limit: 10 });
  const groupReview = buildCleanupReviewGroups(plan);
  const genericGroup = groupReview.group_decisions.find(group => group.raw_tag === 'reference');
  genericGroup.decision = 'reject';
  genericGroup.reviewer_note = 'Keep this collection signal for now.';

  const reviewed = applyCleanupPlanEdits(plan, groupReview);
  const operation = reviewed.entries[0].operations.find(item => item.raw_tag === 'reference');

  assert.equal(operation.decision, 'reject');
  assert.equal(operation.reviewer_note, 'Keep this collection signal for now.');
  assert.equal(reviewed.summary.rejected_operation_count, 1);
});

test('suggested grouped cleanup decisions produce preview-only cleanup plans', () => {
  const plan = buildCleanupPlan({ report, taxonomy, limit: 10 });
  const groupReview = applyCleanupReviewSuggestions(buildCleanupReviewGroups(plan, { taxonomy }), {
    minConfidence: 0.7,
  });
  const reviewed = applyCleanupPlanEdits(plan, groupReview);

  assert.equal(groupReview.suggested_review_only, true);
  assert.equal(groupReview.suggestion_accept_summary.accepted_count, 2);
  assert.equal(reviewed.suggested_review_only, true);
  assert.equal(reviewed.review_required, true);
  assert.equal(reviewed.summary.pending_decision_count, 2);
  assert.equal(reviewed.summary.approved_operation_count, 1);
  assert.equal(reviewed.summary.edited_operation_count, 1);
});

test('rejects invalid cleanup decisions', () => {
  assert.throws(
    () => applyCleanupPlanEdits(
      buildCleanupPlan({ report, taxonomy, limit: 10 }),
      [{ operation_id: 'item-1:2:replace_with_canonical:bright', decision: 'accept_eagle_change' }],
    ),
    /Invalid cleanup decision/,
  );
});

test('formats cleanup plan markdown for review', () => {
  const markdown = formatCleanupPlanMarkdown(buildCleanupPlan({ report, taxonomy, limit: 10 }));

  assert.match(markdown, /Eagle Tag Cleanup Review Plan/);
  assert.match(markdown, /Writes to Eagle: no/);
  assert.match(markdown, /low_risk_operation_count: 1/);
  assert.match(markdown, /manual_review_operation_count: 3/);
  assert.match(markdown, /pending_decision_count: 4/);
  assert.match(markdown, /Low-risk preview/);
  assert.match(markdown, /Approved preview/);
  assert.match(markdown, /Review tier: low_risk_replacement; recommended: approve; decision: pending/);
  assert.match(markdown, /replace_blocked_with_canonical/);
  assert.match(markdown, /review_compound_or_prefixed_tag/);
  assert.match(markdown, /Do not apply removals or replacements to Eagle without human review/);
});

test('formats grouped cleanup review markdown', () => {
  const markdown = formatCleanupReviewGroupsMarkdown(buildCleanupReviewGroups(buildCleanupPlan({ report, taxonomy, limit: 10 }), { taxonomy }));

  assert.match(markdown, /Eagle Cleanup Grouped Review/);
  assert.match(markdown, /Writes to Eagle: no/);
  assert.match(markdown, /How To Review/);
  assert.match(markdown, /approve` to use the listed add\/remove tags/);
  assert.match(markdown, /pending_operation_count: 4/);
  assert.match(markdown, /sample_count: 4/);
  assert.match(markdown, /review_compound_or_prefixed_tag: Creature\/Clothing/);
  assert.match(markdown, /Question: Should "Creature\/Clothing" be replaced with/);
  assert.match(markdown, /Decision effects:/);
  assert.match(markdown, /Sample items/);
});

test('formats copied suggestion decisions instead of always showing pending', () => {
  const plan = buildCleanupPlan({ report, taxonomy, limit: 10 });
  const suggested = applyCleanupReviewSuggestions(buildCleanupReviewGroups(plan, { taxonomy }), {
    minConfidence: 0.7,
  });
  const markdown = formatCleanupReviewGroupsMarkdown(suggested);

  assert.match(markdown, /Suggested preview only: yes/);
  assert.match(markdown, /Decision: edit/);
  assert.match(markdown, /Reviewer note: Suggested cleanup preview only/);
});
