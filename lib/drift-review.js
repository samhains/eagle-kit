import { writeJson, writeText } from './audit.js';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function decisionValue(entry) {
  return entry?.decision || entry?.default_decision || 'pending';
}

function countBy(values, keyFn) {
  const counts = {};
  for (const value of values || []) {
    const key = keyFn(value) || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function recomputeSummary(review) {
  const entries = review.entries || [];
  const pendingCount = entries.filter(entry => decisionValue(entry) === 'pending').length;
  const highRiskCount = entries.filter(entry => entry.risk === 'high').length;
  const suggestedDecisionCounts = countBy(entries, entry => entry.suggested_decision || 'none');
  const safeSuggestionCount = entries
    .filter(entry => decisionValue(entry) === 'pending')
    .filter(entry => entry.suggestion?.can_auto_accept === true || entry.can_auto_accept_suggestion === true)
    .length;
  return {
    ...review.summary,
    review_item_count: entries.length,
    pending_decision_count: pendingCount,
    high_risk_count: highRiskCount,
    decision_counts: countBy(entries, decisionValue),
    suggested_decision_counts: suggestedDecisionCounts,
    safe_suggestion_count: safeSuggestionCount,
  };
}

function decisionForType(type) {
  if (type === 'added') {
    return {
      recommended_decision: 'accept_eagle_addition',
      allowed_decisions: ['accept_eagle_addition', 'ignore_until_next_sync', 'reject_pending_review'],
      reason: 'Item exists in Eagle but not in the preserved baseline. Accept only after confirming it belongs in the synced mirror.',
    };
  }
  if (type === 'removed') {
    return {
      recommended_decision: 'review_before_mark_deleted',
      allowed_decisions: ['accept_eagle_removal', 'restore_or_keep_baseline', 'ignore_until_next_sync'],
      reason: 'Item exists in the preserved baseline but not in the current Eagle scan. Confirm this is an intentional removal before refreshing the mirror.',
    };
  }
  return {
    recommended_decision: 'accept_eagle_change',
    allowed_decisions: ['accept_eagle_change', 'keep_baseline_value', 'edit_before_sync', 'ignore_until_next_sync'],
    reason: 'Item changed between the preserved baseline and current Eagle scan. Review field-level changes before refreshing the mirror.',
  };
}

function changedAnnotationOnly(entry) {
  const fields = cleanArray(entry.changed_fields);
  if (fields.length !== 1 || fields[0] !== 'annotation') return false;
  const change = entry.changes?.annotation || {};
  return String(change.before || '').trim() === '' && String(change.after || '').trim() !== '';
}

function buildEvidenceById(evidenceDiff) {
  const evidenceById = new Map();
  for (const item of evidenceDiff?.changed || []) {
    if (!item.eagle_id) continue;
    const change = item.changes?.is_deleted;
    if (change?.before === false && change?.after === true) {
      evidenceById.set(item.eagle_id, {
        kind: 'full_diff_deleted',
        changed_fields: cleanArray(item.changed_fields),
        confidence: evidenceDiff.current?.complete_source_scan === true ? 0.9 : 0.7,
        reason: 'A full local metadata-file diff confirms this item changed from active to is_deleted=true.',
      });
    }
  }
  return evidenceById;
}

function suggestionForEntry(type, item, { completeSourceScan = false, deletionEvidenceById = new Map() } = {}) {
  const evidence = deletionEvidenceById.get(item.eagle_id);
  if (type === 'changed' && changedAnnotationOnly(item)) {
    return {
      suggested_decision: 'accept_eagle_change',
      suggestion_confidence: 0.95,
      can_auto_accept_suggestion: true,
      suggestion: {
        can_auto_accept: true,
        reasons: [
          'Only the annotation changed.',
          'The baseline annotation was empty and Eagle now has descriptive text.',
          'Accepting this keeps the richer current Eagle metadata in the Supabase mirror.',
        ],
      },
    };
  }

  if (type === 'changed') {
    const fields = cleanArray(item.changed_fields);
    const riskyFields = fields.filter(field => ['tags', 'folders', 'is_deleted'].includes(field));
    return {
      suggested_decision: riskyFields.length ? 'edit_before_sync' : 'accept_eagle_change',
      suggestion_confidence: riskyFields.length ? 0.6 : 0.75,
      can_auto_accept_suggestion: false,
      suggestion: {
        can_auto_accept: false,
        reasons: riskyFields.length
          ? [
              `Changed review-sensitive field(s): ${riskyFields.join(', ')}.`,
              'Keep this as an explicit human decision before refreshing the Supabase mirror.',
            ]
          : [
              'The item changed in Eagle since the preserved baseline.',
              'Accept if the current Eagle value is the intended source of truth.',
            ],
      },
    };
  }

  if (type === 'added') {
    return {
      suggested_decision: 'accept_eagle_addition',
      suggestion_confidence: completeSourceScan ? 0.8 : 0.55,
      can_auto_accept_suggestion: false,
      suggestion: {
        can_auto_accept: false,
        reasons: completeSourceScan
          ? [
              'The item exists in the complete current Eagle scan and was missing from the preserved baseline.',
              'Accept after confirming it belongs in the mirrored library.',
            ]
          : [
              'The item appears in the current scan, but the scan was not complete.',
              'Confirm with a complete sync-diff before accepting.',
            ],
      },
    };
  }

  if (type === 'removed') {
    if (evidence?.kind === 'full_diff_deleted') {
      return {
        suggested_decision: 'accept_eagle_removal',
        suggestion_confidence: evidence.confidence,
        can_auto_accept_suggestion: true,
        evidence,
        suggestion: {
          can_auto_accept: true,
          reasons: [
            'The active diff reports the item as removed.',
            evidence.reason,
            'Accepting this updates the review artifact to follow Eagle\'s current deleted state; it still writes nothing by itself.',
          ],
        },
      };
    }
    return {
      suggested_decision: completeSourceScan ? 'accept_eagle_removal' : 'ignore_until_next_sync',
      suggestion_confidence: completeSourceScan ? 0.65 : 0.5,
      can_auto_accept_suggestion: false,
      suggestion: {
        can_auto_accept: false,
        reasons: completeSourceScan
          ? [
              'The item is absent from a complete current Eagle scan.',
              'This may be an intentional delete/archive, but removal is high-risk and should stay manual.',
            ]
          : [
              'The current scan was not complete, so absence is not strong evidence of removal.',
              'Ignore until a complete drift scan is available.',
            ],
      },
    };
  }

  return {
    suggested_decision: 'pending',
    suggestion_confidence: 0,
    can_auto_accept_suggestion: false,
    suggestion: {
      can_auto_accept: false,
      reasons: ['No safe suggestion rule matched this drift item.'],
    },
  };
}

function driftEntry(type, item, index, context = {}) {
  const decision = decisionForType(type);
  const suggestion = suggestionForEntry(type, item, context);
  return {
    review_id: `${type}:${item.eagle_id || 'unknown'}:${index + 1}`,
    drift_type: type,
    eagle_id: item.eagle_id || '',
    name: item.name || '',
    tags: cleanArray(item.tags),
    changed_fields: cleanArray(item.changed_fields),
    changes: item.changes || {},
    risk: type === 'removed' ? 'high' : 'review',
    decision: 'pending',
    default_decision: 'pending',
    ...decision,
    ...suggestion,
    reviewer_note: '',
  };
}

export function buildDriftReview({ diff, diffPath = '', evidenceDiff = null, evidenceDiffPath = '' } = {}) {
  const context = {
    completeSourceScan: diff.current?.complete_source_scan === true,
    deletionEvidenceById: buildEvidenceById(evidenceDiff),
  };
  const added = (diff.added || []).map((item, index) => driftEntry('added', item, index, context));
  const removed = (diff.removed || []).map((item, index) => driftEntry('removed', item, index, context));
  const changed = (diff.changed || []).map((item, index) => driftEntry('changed', item, index, context));
  const entries = [...removed, ...changed, ...added];

  const review = {
    generated_at: new Date().toISOString(),
    source_diff_path: diffPath,
    evidence_diff_path: evidenceDiffPath,
    source_diff_generated_at: diff.generated_at || null,
    baseline: diff.baseline || {},
    current: diff.current || {},
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    review_required: entries.length > 0,
    summary: {
      added_count: diff.summary?.added_count || 0,
      removed_count: diff.summary?.removed_count || 0,
      changed_count: diff.summary?.changed_count || 0,
      unchanged_count: diff.summary?.unchanged_count || 0,
      complete_source_scan: diff.current?.complete_source_scan === true,
      omitted: diff.omitted || {},
    },
    entries,
    notes: [
      'This is a no-write drift review artifact.',
      'Use it to decide whether the current Eagle state should update the Supabase mirror.',
      'Do not run sync --write or a larger enrichment batch until removals and field changes are understood.',
    ],
  };
  return {
    ...review,
    summary: recomputeSummary(review),
  };
}

export function acceptSafeDriftSuggestions(review) {
  const entries = (review.entries || []).map(entry => {
    if (decisionValue(entry) !== 'pending') return { ...entry };
    const canAccept = entry.suggestion?.can_auto_accept === true || entry.can_auto_accept_suggestion === true;
    if (!canAccept || !entry.suggested_decision) return { ...entry };
    return {
      ...entry,
      decision: entry.suggested_decision,
      reviewer_note: entry.reviewer_note || 'Accepted safe drift suggestion in no-write review artifact.',
    };
  });
  const acceptedCount = entries.filter((entry, index) => decisionValue(review.entries[index]) === 'pending' && decisionValue(entry) !== 'pending').length;
  const next = {
    ...review,
    generated_at: new Date().toISOString(),
    entries,
    safe_suggestion_accept_summary: {
      accepted_count: acceptedCount,
    },
  };
  return {
    ...next,
    summary: recomputeSummary(next),
  };
}

function editsArray(edits) {
  if (Array.isArray(edits)) return edits;
  if (Array.isArray(edits?.edits)) return edits.edits;
  if (Array.isArray(edits?.entries)) return edits.entries;
  return [];
}

function editKey(edit) {
  if (edit.review_id) return String(edit.review_id);
  if (edit.drift_type && edit.eagle_id) return `${edit.drift_type}:${edit.eagle_id}`;
  if (edit.eagle_id) return String(edit.eagle_id);
  return '';
}

function entryKeys(entry) {
  return [
    entry.review_id,
    entry.drift_type && entry.eagle_id ? `${entry.drift_type}:${entry.eagle_id}` : '',
    entry.eagle_id,
  ].filter(Boolean).map(String);
}

export function applyDriftReviewEdits(review, edits) {
  const entries = (review.entries || []).map(entry => ({ ...entry }));
  const entryByKey = new Map();
  for (const entry of entries) {
    for (const key of entryKeys(entry)) {
      if (!entryByKey.has(key)) entryByKey.set(key, entry);
    }
  }

  let applied = 0;
  const skipped = [];
  for (const edit of editsArray(edits)) {
    const key = editKey(edit);
    const entry = entryByKey.get(key);
    if (!entry) {
      skipped.push({ key, reason: 'no matching drift review entry' });
      continue;
    }

    const decision = String(edit.decision || entry.decision || entry.default_decision || 'pending').trim();
    const allowed = new Set(['pending', ...(entry.allowed_decisions || [])]);
    if (!allowed.has(decision)) {
      throw new Error(`Invalid drift decision "${decision}" for ${entry.review_id}. Allowed: ${Array.from(allowed).join(', ')}`);
    }

    entry.decision = decision;
    if (typeof edit.reviewer_note === 'string') entry.reviewer_note = edit.reviewer_note;
    if (typeof edit.note === 'string') entry.reviewer_note = edit.note;
    applied += 1;
  }

  const next = {
    ...review,
    generated_at: new Date().toISOString(),
    entries,
    review_edit_summary: {
      applied_count: applied,
      skipped,
    },
  };
  return {
    ...next,
    summary: recomputeSummary(next),
  };
}

function list(values) {
  return values?.length ? values.join(', ') : '-';
}

function formatChangeValue(value) {
  if (Array.isArray(value)) return `[${value.join(', ')}]`;
  if (value === null || value === undefined || value === '') return '-';
  return String(value);
}

export function formatDriftReviewMarkdown(review) {
  const lines = [];
  lines.push('# Eagle Drift Review');
  lines.push('');
  lines.push(`Generated: ${review.generated_at}`);
  if (review.source_diff_path) lines.push(`Diff: ${review.source_diff_path}`);
  if (review.evidence_diff_path) lines.push(`Evidence diff: ${review.evidence_diff_path}`);
  if (review.source_diff_generated_at) lines.push(`Diff generated: ${review.source_diff_generated_at}`);
  lines.push(`Dry run: ${review.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${review.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${review.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- added_count: ${review.summary.added_count}`);
  lines.push(`- removed_count: ${review.summary.removed_count}`);
  lines.push(`- changed_count: ${review.summary.changed_count}`);
  lines.push(`- unchanged_count: ${review.summary.unchanged_count}`);
  lines.push(`- review_item_count: ${review.summary.review_item_count}`);
  lines.push(`- pending_decision_count: ${review.summary.pending_decision_count}`);
  lines.push(`- high_risk_count: ${review.summary.high_risk_count}`);
  lines.push(`- complete_source_scan: ${review.summary.complete_source_scan ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Review Items');
  lines.push('');
  if (!review.entries.length) {
    lines.push('- No drift items require review.');
  }
  for (const entry of review.entries) {
    lines.push(`### ${entry.drift_type}: ${entry.eagle_id} - ${entry.name || 'Untitled'}`);
    lines.push('');
    lines.push(`Risk: ${entry.risk}`);
    lines.push(`Decision: ${decisionValue(entry)}`);
    lines.push(`Recommended: ${entry.recommended_decision}`);
    if (entry.suggested_decision) {
      lines.push(`Suggested decision: ${entry.suggested_decision} (${Math.round((entry.suggestion_confidence || 0) * 100)}% confidence${entry.suggestion?.can_auto_accept ? ', safe auto-accept' : ''})`);
    }
    lines.push(`Allowed: ${list(entry.allowed_decisions)}`);
    lines.push(`Reason: ${entry.reason}`);
    if (entry.suggestion?.reasons?.length) {
      lines.push('Suggestion notes:');
      for (const reason of entry.suggestion.reasons) lines.push(`- ${reason}`);
    }
    if (entry.evidence?.kind) lines.push(`Evidence: ${entry.evidence.kind} (${entry.evidence.reason})`);
    if (entry.tags.length) lines.push(`Tags: ${list(entry.tags.slice(0, 20))}`);
    if (entry.changed_fields.length) {
      lines.push('');
      lines.push('| Field | Before | After |');
      lines.push('| --- | --- | --- |');
      for (const field of entry.changed_fields) {
        const change = entry.changes[field] || {};
        const before = formatChangeValue(change.before).replace(/\|/g, '\\|');
        const after = formatChangeValue(change.after).replace(/\|/g, '\\|');
        lines.push(`| ${field} | ${before} | ${after} |`);
      }
    }
    lines.push('');
  }
  lines.push('## Notes');
  lines.push('');
  for (const note of review.notes || []) lines.push(`- ${note}`);
  return `${lines.join('\n')}\n`;
}

export function writeDriftReview({ review, out, markdownOut }) {
  if (out) writeJson(out, review);
  if (markdownOut) writeText(markdownOut, formatDriftReviewMarkdown(review));
}
