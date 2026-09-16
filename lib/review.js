import { readFileSync } from 'node:fs';
import { writeJson } from './audit.js';

export function loadReviewRun(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function canApproveSafely(proposal) {
  return Boolean(
    proposal &&
    proposal.review_needed === false &&
    Array.isArray(proposal.safe_auto_tags) &&
    proposal.safe_auto_tags.length > 0 &&
    (!Array.isArray(proposal.review_tags) || proposal.review_tags.length === 0)
  );
}

function splitIds(value) {
  if (!value) return new Set();
  if (Array.isArray(value)) return new Set(value.map(String));
  return new Set(String(value).split(',').map(item => item.trim()).filter(Boolean));
}

function proposalId(entry) {
  return entry?.proposal?.eagle_id || entry?.eagle_id || '';
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return unique(tags.map(tag => String(tag || '').trim()).filter(Boolean));
}

function cleanString(value) {
  return String(value || '').trim();
}

function normalizeEdits(reviewEdits) {
  if (!reviewEdits) return [];
  const edits = Array.isArray(reviewEdits) ? reviewEdits : reviewEdits.edits || [];
  return edits
    .map(edit => ({
      ...edit,
      eagle_id: cleanString(edit.eagle_id || edit.id),
    }))
    .filter(edit => edit.eagle_id);
}

function buildEditMap(reviewEdits) {
  const map = new Map();
  for (const edit of normalizeEdits(reviewEdits)) {
    const existing = map.get(edit.eagle_id) || {};
    map.set(edit.eagle_id, { ...existing, ...edit });
  }
  return map;
}

function diffValue(before, after) {
  return JSON.stringify(before) === JSON.stringify(after) ? null : { before, after };
}

function appendReviewEdit(proposal, editRecord) {
  proposal.review_edits = [
    ...(Array.isArray(proposal.review_edits) ? proposal.review_edits : []),
    editRecord,
  ];
}

function applyReviewEdit(next, edit) {
  const proposal = next.proposal;
  const changes = {};
  const tagFields = ['safe_auto_tags', 'review_tags', 'blocked_tags'];
  let tagFieldChanged = false;

  for (const field of tagFields) {
    if (Array.isArray(edit[field])) {
      const before = cleanTags(proposal[field]);
      const after = cleanTags(edit[field]);
      const diff = diffValue(before, after);
      if (diff) {
        proposal[field] = after;
        changes[field] = diff;
        tagFieldChanged = true;
      }
    }
  }

  if (Array.isArray(edit.proposed_tags)) {
    const before = cleanTags(proposal.proposed_tags);
    const after = cleanTags(edit.proposed_tags);
    const diff = diffValue(before, after);
    if (diff) {
      proposal.proposed_tags = after;
      changes.proposed_tags = diff;
    }
  } else if (tagFieldChanged) {
    const before = cleanTags(proposal.proposed_tags);
    const after = unique([
      ...cleanTags(proposal.safe_auto_tags),
      ...cleanTags(proposal.review_tags),
    ]);
    const diff = diffValue(before, after);
    if (diff) {
      proposal.proposed_tags = after;
      changes.proposed_tags = diff;
    }
  }

  if (typeof edit.description === 'string') {
    const before = cleanString(proposal.description);
    const after = cleanString(edit.description);
    const diff = diffValue(before, after);
    if (diff) {
      proposal.description = after;
      changes.description = diff;
    }
  }

  if (typeof edit.review_needed === 'boolean') {
    const before = Boolean(proposal.review_needed);
    const after = edit.review_needed;
    const diff = diffValue(before, after);
    if (diff) {
      proposal.review_needed = after;
      changes.review_needed = diff;
    }
  }

  if (edit.promote_review_tags) {
    const beforeSafeTags = cleanTags(proposal.safe_auto_tags);
    const beforeReviewTags = cleanTags(proposal.review_tags);
    const safeAfter = unique([...beforeSafeTags, ...beforeReviewTags]);
    const reviewAfter = [];
    const safeDiff = diffValue(beforeSafeTags, safeAfter);
    const reviewDiff = diffValue(beforeReviewTags, reviewAfter);
    proposal.safe_auto_tags = safeAfter;
    proposal.review_tags = reviewAfter;
    proposal.review_needed = false;
    if (safeDiff) changes.safe_auto_tags = safeDiff;
    if (reviewDiff) changes.review_tags = reviewDiff;
    changes.review_needed ||= { before: true, after: false };
  }

  if (typeof edit.status === 'string') {
    const status = cleanString(edit.status).toLowerCase();
    if (['approved', 'rejected', 'pending', 'pending_review'].includes(status)) {
      const nextStatus = status === 'pending_review' ? 'pending' : status;
      const before = proposal.status || next.status || 'pending';
      const diff = diffValue(before, nextStatus);
      if (diff) {
        proposal.status = nextStatus;
        next.status = nextStatus;
        changes.status = diff;
      }
      if (nextStatus === 'approved' && edit.review_needed === undefined && !cleanTags(proposal.review_tags).length) {
        proposal.review_needed = false;
      }
    }
  }

  if (Object.keys(changes).length > 0 || edit.note) {
    const editedAt = new Date().toISOString();
    proposal.reviewed_at = editedAt;
    proposal.reviewer_note = cleanString(edit.note) || proposal.reviewer_note || 'Edited by review edit artifact.';
    appendReviewEdit(proposal, {
      edited_at: editedAt,
      note: cleanString(edit.note),
      changes,
    });
    next.status = proposal.status || next.status;
    return true;
  }

  return false;
}

export function reviewProposalRun(run, {
  approveSafe = false,
  rejectBlocked = false,
  approveIds = [],
  rejectIds = [],
  reviewEdits = [],
  note = '',
  promoteReviewTags = false,
} = {}) {
  const approveSet = splitIds(approveIds);
  const rejectSet = splitIds(rejectIds);
  const editMap = buildEditMap(reviewEdits);
  const hasReviewActions = approveSafe
    || rejectBlocked
    || approveSet.size > 0
    || rejectSet.size > 0
    || editMap.size > 0;
  let approved = 0;
  let rejected = 0;
  let pending = 0;
  let skipped = 0;
  let edited = 0;
  const proposals = (run.proposals || []).map(entry => {
    if (!entry.proposal) {
      if (approveSet.has(proposalId(entry)) || rejectSet.has(proposalId(entry)) || editMap.has(proposalId(entry))) {
        skipped += 1;
      }
      pending += 1;
      return entry;
    }

    const next = {
      ...entry,
      proposal: { ...entry.proposal },
    };
    const id = proposalId(next);
    const edit = editMap.get(id);

    if (edit && applyReviewEdit(next, edit)) {
      edited += 1;
    }

    if (edit && !approveSet.has(id) && !rejectSet.has(id)) {
      const editedStatus = next.proposal.status || next.status;
      if (editedStatus === 'approved') {
        approved += 1;
        return next;
      }
      if (editedStatus === 'rejected') {
        rejected += 1;
        return next;
      }
    }

    if (rejectSet.has(id)) {
      next.status = 'rejected';
      next.proposal.status = 'rejected';
      next.proposal.reviewed_at = new Date().toISOString();
      next.proposal.reviewer_note = note || 'Rejected by explicit review command.';
      rejected += 1;
      return next;
    }

    if (approveSet.has(id)) {
      next.status = 'approved';
      next.proposal.status = 'approved';
      next.proposal.reviewed_at = new Date().toISOString();
      next.proposal.reviewer_note = note || 'Approved by explicit review command.';
      if (promoteReviewTags) {
        next.proposal.safe_auto_tags = unique([
          ...(next.proposal.safe_auto_tags || []),
          ...(next.proposal.review_tags || []),
        ]);
        next.proposal.review_tags = [];
        next.proposal.review_needed = false;
      }
      approved += 1;
      return next;
    }

    if (rejectBlocked && next.proposal.blocked_tags?.length && !next.proposal.proposed_tags?.length) {
      next.status = 'rejected';
      next.proposal.status = 'rejected';
      next.proposal.reviewed_at = new Date().toISOString();
      next.proposal.reviewer_note = 'Rejected automatically because only blocked tags were proposed.';
      rejected += 1;
      return next;
    }

    if (approveSafe && canApproveSafely(next.proposal)) {
      next.status = 'approved';
      next.proposal.status = 'approved';
      next.proposal.reviewed_at = new Date().toISOString();
      next.proposal.reviewer_note = 'Approved by safe auto-review gate.';
      approved += 1;
      return next;
    }

    const existingStatus = next.proposal.status || next.status;
    if (existingStatus === 'approved') {
      approved += 1;
      return next;
    }
    if (existingStatus === 'rejected') {
      rejected += 1;
      return next;
    }

    pending += 1;
    return next;
  });

  for (const editId of editMap.keys()) {
    if (!proposals.some(entry => proposalId(entry) === editId)) skipped += 1;
  }

  const existingEditedCount = Number.isInteger(run.review_summary?.edited)
    ? run.review_summary.edited
    : proposals.filter(entry => (entry.proposal?.review_edits || []).length > 0).length;
  const reviewedAt = new Date().toISOString();

  return {
    ...run,
    generated_at: reviewedAt,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    reviewed_at: reviewedAt,
    proposals,
    review_summary: {
      approved,
      rejected,
      pending,
      skipped,
      edited: hasReviewActions ? edited : existingEditedCount,
    },
  };
}

export function writeReviewRun(path, run) {
  writeJson(path, run);
}
