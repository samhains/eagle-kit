import test from 'node:test';
import assert from 'node:assert/strict';

import {
  acceptSafeDriftSuggestions,
  applyDriftReviewEdits,
  buildDriftReview,
  formatDriftReviewMarkdown,
} from '../lib/drift-review.js';

const diff = {
  generated_at: 'diff-at',
  baseline: { generated_at: 'baseline-at', row_count: 2 },
  current: { row_count: 1, complete_source_scan: true, active_only: true },
  summary: {
    added_count: 1,
    removed_count: 1,
    changed_count: 1,
    unchanged_count: 3,
  },
  added: [
    { eagle_id: 'added', name: 'Added item', tags: ['new'] },
  ],
  removed: [
    { eagle_id: 'removed', name: 'Removed item', tags: ['old'] },
  ],
  changed: [
    {
      eagle_id: 'changed',
      name: 'Changed item',
      changed_fields: ['annotation'],
      changes: { annotation: { before: '', after: 'New note' } },
    },
  ],
};

test('builds a no-write drift review with pending decisions', () => {
  const review = buildDriftReview({ diff, diffPath: 'reports/drift.json' });

  assert.equal(review.dry_run, true);
  assert.equal(review.writes_to_eagle, false);
  assert.equal(review.writes_to_supabase, false);
  assert.equal(review.summary.review_item_count, 3);
  assert.equal(review.summary.pending_decision_count, 3);
  assert.equal(review.summary.high_risk_count, 1);
  assert.deepEqual(review.summary.decision_counts, { pending: 3 });
  assert.equal(review.summary.safe_suggestion_count, 1);
  assert.equal(review.summary.complete_source_scan, true);
  assert.deepEqual(review.entries.map(entry => entry.drift_type), ['removed', 'changed', 'added']);
  assert.equal(review.entries[0].recommended_decision, 'review_before_mark_deleted');
  assert.equal(review.entries[0].suggested_decision, 'accept_eagle_removal');
  assert.equal(review.entries[1].recommended_decision, 'accept_eagle_change');
  assert.equal(review.entries[1].suggested_decision, 'accept_eagle_change');
  assert.equal(review.entries[1].suggestion.can_auto_accept, true);
  assert.equal(review.entries[2].recommended_decision, 'accept_eagle_addition');
});

test('accepts only safe drift suggestions in the review artifact', () => {
  const review = acceptSafeDriftSuggestions(buildDriftReview({ diff, diffPath: 'reports/drift.json' }));

  assert.equal(review.summary.pending_decision_count, 2);
  assert.equal(review.safe_suggestion_accept_summary.accepted_count, 1);
  assert.equal(review.entries[0].decision, 'pending');
  assert.equal(review.entries[1].decision, 'accept_eagle_change');
  assert.equal(review.entries[2].decision, 'pending');
});

test('uses full-diff deletion evidence to safely resolve active removals', () => {
  const review = acceptSafeDriftSuggestions(buildDriftReview({
    diff,
    diffPath: 'reports/active-drift.json',
    evidenceDiffPath: 'reports/full-drift.json',
    evidenceDiff: {
      current: { complete_source_scan: true },
      changed: [
        {
          eagle_id: 'removed',
          changed_fields: ['is_deleted'],
          changes: { is_deleted: { before: false, after: true } },
        },
      ],
    },
  }));

  assert.equal(review.evidence_diff_path, 'reports/full-drift.json');
  assert.equal(review.summary.pending_decision_count, 1);
  assert.equal(review.safe_suggestion_accept_summary.accepted_count, 2);
  assert.equal(review.entries[0].decision, 'accept_eagle_removal');
  assert.equal(review.entries[0].evidence.kind, 'full_diff_deleted');
  assert.equal(review.entries[1].decision, 'accept_eagle_change');
  assert.equal(review.entries[2].decision, 'pending');
});

test('applies drift review decisions and recomputes pending summary', () => {
  const review = applyDriftReviewEdits(
    buildDriftReview({ diff, diffPath: 'reports/drift.json' }),
    {
      edits: [
        { review_id: 'removed:removed:1', decision: 'restore_or_keep_baseline', reviewer_note: 'Not sure this deletion was intended.' },
        { review_id: 'changed:changed:1', decision: 'accept_eagle_change' },
        { review_id: 'added:added:1', decision: 'accept_eagle_addition' },
      ],
    },
  );

  assert.equal(review.summary.pending_decision_count, 0);
  assert.equal(review.summary.decision_counts.restore_or_keep_baseline, 1);
  assert.equal(review.summary.decision_counts.accept_eagle_change, 1);
  assert.equal(review.summary.decision_counts.accept_eagle_addition, 1);
  assert.equal(review.entries[0].reviewer_note, 'Not sure this deletion was intended.');
  assert.equal(review.review_edit_summary.applied_count, 3);
});

test('rejects invalid drift review decisions', () => {
  assert.throws(
    () => applyDriftReviewEdits(
      buildDriftReview({ diff, diffPath: 'reports/drift.json' }),
      [{ review_id: 'removed:removed:1', decision: 'accept_eagle_change' }],
    ),
    /Invalid drift decision/,
  );
});

test('formats drift review markdown for handoff reading', () => {
  const markdown = formatDriftReviewMarkdown(applyDriftReviewEdits(
    buildDriftReview({ diff, diffPath: 'reports/drift.json' }),
    [{ review_id: 'changed:changed:1', decision: 'accept_eagle_change' }],
  ));

  assert.match(markdown, /Eagle Drift Review/);
  assert.match(markdown, /Writes to Eagle: no/);
  assert.match(markdown, /pending_decision_count: 2/);
  assert.match(markdown, /Decision: accept_eagle_change/);
  assert.match(markdown, /Suggested decision: accept_eagle_change/);
  assert.match(markdown, /safe auto-accept/);
  assert.match(markdown, /review_before_mark_deleted/);
  assert.match(markdown, /\| annotation \| - \| New note \|/);
});
