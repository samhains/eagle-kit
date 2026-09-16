import test from 'node:test';
import assert from 'node:assert/strict';

import { planApplyFromProposalRun } from '../lib/apply.js';
import {
  buildReviewPacket,
  findMatchingProposalQualityPath,
  formatReviewPacketMarkdown,
} from '../lib/review-export.js';
import { reviewProposalRun } from '../lib/review.js';

const run = {
  provider: 'gemini',
  model: 'gemini-3.5-flash',
  status: 'completed',
  taxonomy_slug: 'default',
  taxonomy_version: '0.3.2',
  proposals: [
    {
      status: 'pending_review',
      proposal: {
        eagle_id: 'item-1',
        name: 'Amber Hall',
        status: 'pending',
        confidence: 0.86,
        review_needed: true,
        description: 'A warm rendered hallway.',
        current_tags: ['interior'],
        proposed_tags: ['interior', 'render', 'warm lighting', 'cyber reality'],
        safe_auto_tags: ['render', 'warm lighting'],
        review_tags: ['cyber reality'],
        blocked_tags: [],
      },
    },
    {
      status: 'prepared',
      eagle_id: 'item-2',
      name: 'Prepared Only',
    },
  ],
};

const qualityReport = {
  summary: { item_count: 2, human_review_count: 1 },
  items: [
    {
      eagle_id: 'item-1',
      recommended_action: 'human_review',
      issue_count: 1,
      issues: [{
        code: 'review_tags_present',
        severity: 'warning',
        message: 'Review tags still need a decision.',
      }],
    },
    {
      eagle_id: 'item-2',
      recommended_action: 'execute_model',
      issue_count: 1,
      issues: [],
    },
  ],
};

test('builds editable review packet with quality context', () => {
  const packet = buildReviewPacket({ run, qualityReport, limit: 10 });

  assert.equal(packet.kind, 'eagle_review_packet');
  assert.equal(packet.dry_run, true);
  assert.equal(packet.writes_to_eagle, false);
  assert.equal(packet.writes_to_supabase, false);
  assert.equal(packet.summary.item_count, 2);
  assert.equal(packet.summary.edit_count, 1);
  assert.equal(packet.items[0].recommended_action, 'human_review');
  assert.deepEqual(packet.edits[0], {
    eagle_id: 'item-1',
    status: 'pending',
    recommended_status: 'pending',
    safe_auto_tags: ['render', 'warm lighting'],
    review_tags: ['cyber reality'],
    blocked_tags: [],
    description: 'A warm rendered hallway.',
    note: '',
  });
  assert.equal(packet.items[1].edit_template, null);
});

test('formats review packet markdown for human review', () => {
  const packet = buildReviewPacket({ run, qualityReport });
  const markdown = formatReviewPacketMarkdown(packet);

  assert.match(markdown, /Eagle Proposal Review Packet/);
  assert.match(markdown, /Amber Hall/);
  assert.match(markdown, /Review tags: cyber reality/);
  assert.match(markdown, /review_tags_present \(warning\):/);
});

test('can include local image paths and markdown previews for visual review', () => {
  const packet = buildReviewPacket({
    run,
    qualityReport,
    includeImages: true,
    imagePathById: eagleId => `/tmp/eagle review/${eagleId}.jpg`,
  });
  const markdown = formatReviewPacketMarkdown(packet);

  assert.equal(packet.items[0].image_path, '/tmp/eagle review/item-1.jpg');
  assert.equal(packet.items[0].has_image, true);
  assert.match(markdown, /!\[item-1 Amber Hall\]\(<\/tmp\/eagle review\/item-1\.jpg>\)/);
  assert.match(markdown, /Image path: \/tmp\/eagle review\/item-1\.jpg/);
});

test('review packet edits feed safe-tag-only apply planning', () => {
  const packet = buildReviewPacket({ run, qualityReport });
  const reviewed = reviewProposalRun(run, {
    reviewEdits: {
      edits: [{
        ...packet.edits[0],
        status: 'approved',
        safe_auto_tags: ['render'],
        review_tags: ['cyber reality'],
        note: 'Only render is safe enough for the first apply.',
      }],
    },
  });
  const plan = planApplyFromProposalRun(reviewed);

  assert.equal(reviewed.review_summary.edited, 1);
  assert.equal(reviewed.review_summary.approved, 1);
  assert.deepEqual(plan.planned[0].applied_tags, ['render']);
  assert.deepEqual(plan.planned[0].skipped_tags, ['cyber reality']);
});

test('finds matching proposal quality report path by naming convention', () => {
  assert.equal(
    findMatchingProposalQualityPath('reports/eagle-ai-proposal-run-manual-codex-visual-sample-reviewed.json'),
    'reports/eagle-proposal-quality-manual-codex-visual-sample-reviewed.json',
  );
  assert.equal(findMatchingProposalQualityPath('reports/custom.json'), '');
});
