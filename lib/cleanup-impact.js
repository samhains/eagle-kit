import { writeJson, writeText } from './audit.js';

function cleanTags(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function countTags(items, key) {
  const counts = new Map();
  for (const item of items || []) {
    for (const tag of cleanTags(item[key])) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
}

function sum(items, fn) {
  return (items || []).reduce((total, item) => total + fn(item), 0);
}

function average(total, count) {
  if (!count) return 0;
  return Math.round((total / count) * 100) / 100;
}

function groupOperations(plan) {
  const groups = new Map();
  for (const entry of plan.entries || []) {
    for (const operation of entry.operations || []) {
      const key = [operation.action, operation.raw_tag, operation.decision || operation.default_decision || 'pending'].join('|');
      if (!groups.has(key)) {
        groups.set(key, {
          action: operation.action,
          raw_tag: operation.raw_tag,
          decision: operation.decision || operation.default_decision || 'pending',
          add_tags: cleanTags(operation.add_tags),
          remove_tags: cleanTags(operation.remove_tags),
          operation_count: 0,
          item_ids: [],
        });
      }
      const group = groups.get(key);
      group.operation_count += 1;
      group.item_ids.push(entry.eagle_id);
    }
  }
  return Array.from(groups.values())
    .map(group => ({ ...group, item_count: new Set(group.item_ids).size }))
    .sort((a, b) => b.operation_count - a.operation_count || a.action.localeCompare(b.action));
}

function churnItems(planned) {
  return (planned || [])
    .map(item => ({
      eagle_id: item.eagle_id,
      before_count: cleanTags(item.before_tags).length,
      after_count: cleanTags(item.after_tags).length,
      add_count: cleanTags(item.applied_tags).length,
      remove_count: cleanTags(item.removed_tags).length,
      net_change: cleanTags(item.after_tags).length - cleanTags(item.before_tags).length,
      before_tags: cleanTags(item.before_tags),
      after_tags: cleanTags(item.after_tags),
      added_tags: cleanTags(item.applied_tags),
      removed_tags: cleanTags(item.removed_tags),
    }))
    .sort((a, b) => (b.add_count + b.remove_count) - (a.add_count + a.remove_count) || a.eagle_id.localeCompare(b.eagle_id));
}

function buildWarnings({ cleanupPlan, applyPlan, topAdded, topRemoved, planned }) {
  const warnings = [];
  if (cleanupPlan.suggested_review_only || applyPlan.suggested_review_only) {
    warnings.push({
      severity: 'blocker',
      code: 'suggested_preview_only',
      message: 'This is a suggested preview, not a human-reviewed cleanup plan. Real cleanup writes must refuse it.',
    });
  }

  for (const item of topAdded.filter(entry => entry.count >= 20)) {
    warnings.push({
      severity: 'review',
      code: 'broad_addition',
      tag: item.tag,
      count: item.count,
      message: `Suggested cleanup would add "${item.tag}" to ${item.count} items.`,
    });
  }

  for (const item of topRemoved.filter(entry => entry.count >= 20)) {
    warnings.push({
      severity: 'review',
      code: 'broad_removal',
      tag: item.tag,
      count: item.count,
      message: `Suggested cleanup would remove "${item.tag}" from ${item.count} items.`,
    });
  }

  const emptyAfter = planned.filter(item => cleanTags(item.after_tags).length === 0);
  if (emptyAfter.length) {
    warnings.push({
      severity: 'blocker',
      code: 'empty_after_tags',
      count: emptyAfter.length,
      message: `${emptyAfter.length} planned items would have no tags after cleanup.`,
    });
  }

  return warnings;
}

function buildReviewGate({ cleanupPlan, applyPlan, warnings }) {
  const blockerWarnings = warnings.filter(warning => warning.severity === 'blocker');
  const reviewWarnings = warnings.filter(warning => warning.severity === 'review');
  const suggestedPreviewOnly = cleanupPlan.suggested_review_only === true || applyPlan.suggested_review_only === true;
  const requiredActions = [];

  if (suggestedPreviewOnly) {
    requiredActions.push({
      code: 'replace_suggested_preview',
      status: 'required',
      action: 'Create a human-reviewed cleanup plan from deliberate edits before any real cleanup write.',
    });
  }

  if (blockerWarnings.length) {
    requiredActions.push({
      code: 'resolve_blockers',
      status: 'required',
      action: `Resolve ${blockerWarnings.length} blocker warning(s) before cleanup-apply --apply.`,
    });
  }

  if (reviewWarnings.length) {
    requiredActions.push({
      code: 'review_broad_changes',
      status: 'review',
      action: `Review ${reviewWarnings.length} broad tag change warning(s), especially additions/removals affecting 20+ items.`,
    });
  }

  if (!requiredActions.length) {
    requiredActions.push({
      code: 'ready_for_operator_review',
      status: 'ready',
      action: 'No cleanup impact blockers detected; still review the planned tag diff before using cleanup-apply --apply.',
    });
  }

  return {
    real_apply_ready: !suggestedPreviewOnly && blockerWarnings.length === 0,
    suggested_preview_only: suggestedPreviewOnly,
    blocker_count: blockerWarnings.length,
    review_warning_count: reviewWarnings.length,
    required_actions: requiredActions,
  };
}

function buildReviewChecklist({ warnings }) {
  const checklist = [];
  const broadAdditions = warnings.filter(warning => warning.code === 'broad_addition');
  const broadRemovals = warnings.filter(warning => warning.code === 'broad_removal');
  const blockers = warnings.filter(warning => warning.severity === 'blocker');

  for (const warning of blockers) {
    checklist.push({
      priority: 'blocker',
      code: warning.code,
      item: warning.message,
    });
  }
  if (broadAdditions.length) {
    checklist.push({
      priority: 'review',
      code: 'broad_additions',
      item: `Confirm broad additions: ${broadAdditions.map(warning => `${warning.tag} (${warning.count})`).join(', ')}.`,
    });
  }
  if (broadRemovals.length) {
    checklist.push({
      priority: 'review',
      code: 'broad_removals',
      item: `Confirm broad removals: ${broadRemovals.map(warning => `${warning.tag} (${warning.count})`).join(', ')}.`,
    });
  }
  checklist.push({
    priority: 'review',
    code: 'highest_churn_items',
    item: 'Spot-check highest-churn items before approving a cleanup plan.',
  });
  checklist.push({
    priority: 'review',
    code: 'human_reviewed_plan',
    item: 'Use a non-suggested, human-reviewed cleanup plan path for any real cleanup write.',
  });
  return checklist;
}

export function buildCleanupImpactReport({ cleanupPlan, applyPlan } = {}) {
  const planned = applyPlan.planned || [];
  const skipped = applyPlan.skipped || [];
  const topAdded = countTags(planned, 'applied_tags');
  const topRemoved = countTags(planned, 'removed_tags');
  const churn = churnItems(planned);
  const beforeTotal = sum(planned, item => cleanTags(item.before_tags).length);
  const afterTotal = sum(planned, item => cleanTags(item.after_tags).length);
  const warnings = buildWarnings({ cleanupPlan, applyPlan, topAdded, topRemoved, planned });
  const reviewGate = buildReviewGate({ cleanupPlan, applyPlan, warnings });

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    suggested_review_only: cleanupPlan.suggested_review_only === true || applyPlan.suggested_review_only === true,
    source_cleanup_plan_generated_at: cleanupPlan.generated_at || null,
    source_cleanup_apply_generated_at: applyPlan.generated_at || null,
    summary: {
      planned_count: planned.length,
      skipped_count: skipped.length,
      before_tag_total: beforeTotal,
      after_tag_total: afterTotal,
      net_tag_change: afterTotal - beforeTotal,
      average_before_tags: average(beforeTotal, planned.length),
      average_after_tags: average(afterTotal, planned.length),
      add_tag_count: sum(planned, item => cleanTags(item.applied_tags).length),
      remove_tag_count: sum(planned, item => cleanTags(item.removed_tags).length),
      warnings_count: warnings.length,
      blocker_count: warnings.filter(warning => warning.severity === 'blocker').length,
      review_warning_count: warnings.filter(warning => warning.severity === 'review').length,
    },
    top_added_tags: topAdded.slice(0, 25),
    top_removed_tags: topRemoved.slice(0, 25),
    operation_groups: groupOperations(cleanupPlan).slice(0, 25),
    highest_churn_items: churn.slice(0, 25),
    review_gate: reviewGate,
    review_checklist: buildReviewChecklist({ warnings }),
    warnings,
    notes: [
      'This report is read-only and writes nothing to Eagle or Supabase.',
      'Use it to review the impact of cleanup decisions before creating a human-approved cleanup plan.',
    ],
  };
}

function list(items, render) {
  if (!items?.length) return ['- None.'];
  return items.map(render);
}

export function formatCleanupImpactMarkdown(report) {
  const lines = [];
  lines.push('# Eagle Cleanup Impact Report');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Dry run: ${report.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${report.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Suggested preview only: ${report.suggested_review_only ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  for (const [key, value] of Object.entries(report.summary || {})) {
    lines.push(`- ${key}: ${value}`);
  }
  lines.push('');
  lines.push('## Apply Gate');
  lines.push('');
  lines.push(`- real_apply_ready: ${report.review_gate?.real_apply_ready ? 'yes' : 'no'}`);
  lines.push(`- suggested_preview_only: ${report.review_gate?.suggested_preview_only ? 'yes' : 'no'}`);
  lines.push(`- blocker_count: ${report.review_gate?.blocker_count || 0}`);
  lines.push(`- review_warning_count: ${report.review_gate?.review_warning_count || 0}`);
  lines.push('');
  lines.push('Required actions:');
  lines.push(...list(report.review_gate?.required_actions, item => `- ${item.status}: ${item.code} - ${item.action}`));
  lines.push('');
  lines.push('## Review Checklist');
  lines.push('');
  lines.push(...list(report.review_checklist, item => `- ${item.priority}: ${item.code} - ${item.item}`));
  lines.push('');
  lines.push('## Warnings');
  lines.push('');
  lines.push(...list(report.warnings, warning => `- ${warning.severity}: ${warning.code} - ${warning.message}`));
  lines.push('');
  lines.push('## Top Added Tags');
  lines.push('');
  lines.push(...list(report.top_added_tags, item => `- ${item.tag}: ${item.count}`));
  lines.push('');
  lines.push('## Top Removed Tags');
  lines.push('');
  lines.push(...list(report.top_removed_tags, item => `- ${item.tag}: ${item.count}`));
  lines.push('');
  lines.push('## Operation Groups');
  lines.push('');
  lines.push(...list(report.operation_groups, group => `- ${group.action}: ${group.raw_tag} [${group.decision}] - ${group.operation_count} operations`));
  lines.push('');
  lines.push('## Highest Churn Items');
  lines.push('');
  lines.push(...list(report.highest_churn_items.slice(0, 10), item => `- ${item.eagle_id}: +${item.add_count} -${item.remove_count}, net ${item.net_change}`));
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  for (const note of report.notes || []) lines.push(`- ${note}`);
  return `${lines.join('\n')}\n`;
}

export function writeCleanupImpactReport({ report, out, markdownOut }) {
  if (out) writeJson(out, report);
  if (markdownOut) writeText(markdownOut, formatCleanupImpactMarkdown(report));
}
