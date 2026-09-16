import test from 'node:test';
import assert from 'node:assert/strict';

import { reviewProposalRun } from '../lib/review.js';

test('safe review gate approves only proposals that need no human review', () => {
  const reviewed = reviewProposalRun({
    proposals: [
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-1',
          review_needed: false,
          safe_auto_tags: ['interior'],
          review_tags: [],
          proposed_tags: ['interior'],
          status: 'pending',
        },
      },
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-2',
          review_needed: true,
          safe_auto_tags: ['interior'],
          review_tags: ['cyber reality'],
          proposed_tags: ['interior', 'cyber reality'],
          status: 'pending',
        },
      },
    ],
  }, { approveSafe: true });

  assert.equal(reviewed.review_summary.approved, 1);
  assert.equal(reviewed.review_summary.pending, 1);
  assert.equal(reviewed.proposals[0].proposal.status, 'approved');
  assert.equal(reviewed.proposals[1].proposal.status, 'pending');
});

test('explicit review can approve and promote review tags by id', () => {
  const reviewed = reviewProposalRun({
    proposals: [
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-1',
          review_needed: true,
          safe_auto_tags: ['interior'],
          review_tags: ['cyber reality'],
          proposed_tags: ['interior', 'cyber reality'],
          status: 'pending',
        },
      },
    ],
  }, {
    approveIds: ['item-1'],
    promoteReviewTags: true,
    note: 'Looks right.',
  });

  assert.equal(reviewed.review_summary.approved, 1);
  assert.equal(reviewed.proposals[0].proposal.status, 'approved');
  assert.deepEqual(reviewed.proposals[0].proposal.safe_auto_tags, ['interior', 'cyber reality']);
  assert.deepEqual(reviewed.proposals[0].proposal.review_tags, []);
  assert.equal(reviewed.proposals[0].proposal.review_needed, false);
});

test('explicit review skips prepared entries without proposal payloads', () => {
  const reviewed = reviewProposalRun({
    proposals: [{ eagle_id: 'item-1', status: 'prepared' }],
  }, { approveIds: ['item-1'] });

  assert.equal(reviewed.review_summary.approved, 0);
  assert.equal(reviewed.review_summary.pending, 1);
  assert.equal(reviewed.review_summary.skipped, 1);
});

test('review refresh preserves existing reviewed statuses in the summary', () => {
  const reviewed = reviewProposalRun({
    created_at: '2026-05-25T00:00:00.000Z',
    review_summary: {
      edited: 1,
    },
    proposals: [
      {
        status: 'approved',
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
        },
      },
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-2',
          status: 'pending',
        },
      },
      {
        status: 'rejected',
        proposal: {
          eagle_id: 'item-3',
          status: 'rejected',
        },
      },
    ],
  });

  assert.equal(reviewed.review_summary.approved, 1);
  assert.equal(reviewed.review_summary.pending, 1);
  assert.equal(reviewed.review_summary.rejected, 1);
  assert.equal(reviewed.review_summary.edited, 1);
  assert.match(reviewed.generated_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(reviewed.dry_run, true);
  assert.equal(reviewed.writes_to_eagle, false);
  assert.equal(reviewed.writes_to_supabase, false);
});

test('review edit artifact can curate tags before approval', () => {
  const reviewed = reviewProposalRun({
    proposals: [
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-1',
          description: 'Original description.',
          review_needed: true,
          safe_auto_tags: ['interior', 'render'],
          review_tags: ['cyber reality', 'specific game name'],
          proposed_tags: ['interior', 'render', 'cyber reality', 'specific game name'],
          blocked_tags: ['image'],
          status: 'pending',
        },
      },
    ],
  }, {
    reviewEdits: {
      edits: [{
        eagle_id: 'item-1',
        status: 'approved',
        safe_auto_tags: ['interior', 'render', 'wide shot'],
        review_tags: ['specific game name'],
        blocked_tags: [],
        description: 'Reviewer-approved description.',
        note: 'Keep the named-game claim out of safe tags.',
      }],
    },
  });

  const proposal = reviewed.proposals[0].proposal;
  assert.equal(reviewed.review_summary.edited, 1);
  assert.equal(reviewed.review_summary.approved, 1);
  assert.equal(reviewed.review_summary.pending, 0);
  assert.equal(proposal.status, 'approved');
  assert.deepEqual(proposal.safe_auto_tags, ['interior', 'render', 'wide shot']);
  assert.deepEqual(proposal.review_tags, ['specific game name']);
  assert.deepEqual(proposal.proposed_tags, ['interior', 'render', 'wide shot', 'specific game name']);
  assert.deepEqual(proposal.blocked_tags, []);
  assert.equal(proposal.description, 'Reviewer-approved description.');
  assert.equal(proposal.reviewer_note, 'Keep the named-game claim out of safe tags.');
  assert.equal(proposal.review_edits.length, 1);
  assert.ok(proposal.review_edits[0].changes.safe_auto_tags);
});

test('review edit can promote review tags for one item without global promote flag', () => {
  const reviewed = reviewProposalRun({
    proposals: [
      {
        status: 'pending_review',
        proposal: {
          eagle_id: 'item-1',
          review_needed: true,
          safe_auto_tags: ['interior'],
          review_tags: ['cyber reality'],
          proposed_tags: ['interior', 'cyber reality'],
          status: 'pending',
        },
      },
    ],
  }, {
    reviewEdits: [{
      eagle_id: 'item-1',
      status: 'approved',
      promote_review_tags: true,
    }],
  });

  const proposal = reviewed.proposals[0].proposal;
  assert.equal(proposal.status, 'approved');
  assert.equal(proposal.review_needed, false);
  assert.deepEqual(proposal.safe_auto_tags, ['interior', 'cyber reality']);
  assert.deepEqual(proposal.review_tags, []);
});
