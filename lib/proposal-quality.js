import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function proposalStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'pending';
}

function proposalId(entry) {
  return entry?.proposal?.eagle_id || entry?.eagle_id || '';
}

function hasFacet(proposal, field) {
  const alias = {
    primary_subject: 'subject',
    secondary_subjects: 'subject',
    materials: 'material',
    notable_objects: 'notable_object',
    camera_view: 'composition',
    environment_type: 'setting',
    creature_type: 'character_type',
  }[field];
  const value = proposal.facets?.[field] ?? proposal.facets?.[alias];
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

function hasRequiredField(proposal, field) {
  if (field === 'description') return Boolean(proposal.description);
  if (field === 'search_tags') return cleanArray(proposal.proposed_tags).length > 0;
  if (field === 'confidence') return Number.isFinite(Number(proposal.confidence));
  if (field === 'review_needed') return typeof proposal.review_needed === 'boolean';
  return hasFacet(proposal, field);
}

function issue(entry, code, severity, message) {
  return {
    code,
    severity,
    message,
    eagle_id: proposalId(entry),
  };
}

function addIssue(issues, entry, code, severity, message) {
  issues.push(issue(entry, code, severity, message));
}

function severityRank(severity) {
  return { error: 3, warning: 2, info: 1 }[severity] || 0;
}

function worstSeverity(issues) {
  return issues.reduce((max, item) => (
    severityRank(item.severity) > severityRank(max) ? item.severity : max
  ), 'info');
}

function recommendedAction({ entry, issues, taxonomy }) {
  const status = proposalStatus(entry);
  const hasErrors = issues.some(item => item.severity === 'error');
  const proposal = entry.proposal;

  if (!proposal) return 'execute_or_import_proposal';
  if (status === 'rejected') return 'none';
  if (status === 'prepared') return 'execute_model';
  if (hasErrors) return 'repair_or_reject';
  if (status === 'approved') return 'ready_for_apply_dry_run';
  if (proposal.review_needed || proposal.review_tags?.length) return 'human_review';
  const autoMin = Number(taxonomy.confidencePolicy?.autoApply?.min || 0.9);
  if (Number(proposal.confidence || 0) >= autoMin && proposal.safe_auto_tags?.length) return 'safe_review_candidate';
  return 'human_review';
}

function auditProposalEntry(entry, taxonomy) {
  const status = proposalStatus(entry);
  const proposal = entry.proposal;
  const issues = [];

  if (!proposal) {
    addIssue(issues, entry, 'missing_proposal_payload', status === 'prepared' ? 'info' : 'error', 'Entry has no normalized proposal payload yet.');
    return {
      eagle_id: proposalId(entry),
      name: entry.name || '',
      status,
      confidence: null,
      proposed_tag_count: 0,
      safe_tag_count: 0,
      review_tag_count: 0,
      blocked_tag_count: 0,
      missing_required_fields: [],
      issues,
      worst_severity: worstSeverity(issues),
      recommended_action: recommendedAction({ entry, issues, taxonomy }),
    };
  }

  const proposedTags = cleanArray(proposal.proposed_tags);
  const safeTags = cleanArray(proposal.safe_auto_tags);
  const reviewTags = cleanArray(proposal.review_tags);
  const blockedTags = cleanArray(proposal.blocked_tags);
  const confidence = Number(proposal.confidence || 0);
  const tagPolicy = taxonomy.tagCountPolicy || {};
  const minimumTags = Number(tagPolicy.minimum || 5);
  const maximumTags = Number(tagPolicy.maximum || 25);
  const autoMin = Number(taxonomy.confidencePolicy?.autoApply?.min || 0.9);
  const reviewMin = Number(taxonomy.confidencePolicy?.reviewOnly?.min || 0.5);
  const missingRequired = (taxonomy.requiredFields || [])
    .filter(field => !hasRequiredField(proposal, field));

  for (const field of missingRequired) {
    addIssue(issues, entry, 'missing_required_field', 'error', `Missing required proposal field: ${field}.`);
  }
  if (proposedTags.length < minimumTags) {
    addIssue(issues, entry, 'too_few_tags', 'warning', `Only ${proposedTags.length} proposed tags; minimum is ${minimumTags}.`);
  }
  if (proposedTags.length > maximumTags) {
    addIssue(issues, entry, 'too_many_tags', 'warning', `${proposedTags.length} proposed tags; maximum is ${maximumTags}.`);
  }
  if (blockedTags.length > 0) {
    addIssue(issues, entry, 'blocked_tags_present', 'error', `Blocked/vague proposed tags present: ${blockedTags.join(', ')}.`);
  }
  if (reviewTags.length > 0) {
    addIssue(
      issues,
      entry,
      'review_tags_present',
      'warning',
      status === 'approved'
        ? `Review tags are retained for later decision and will not be applied: ${reviewTags.join(', ')}.`
        : `Review tags still need a decision: ${reviewTags.join(', ')}.`,
    );
  }
  if (confidence < reviewMin) {
    addIssue(issues, entry, 'very_low_confidence', 'error', `Confidence ${confidence.toFixed(2)} is below review threshold ${reviewMin}.`);
  } else if (confidence < autoMin) {
    addIssue(issues, entry, 'needs_confidence_review', 'warning', `Confidence ${confidence.toFixed(2)} is below auto-apply threshold ${autoMin}.`);
  }
  if (status === 'approved' && proposal.review_needed && (reviewTags.length === 0 || safeTags.length === 0)) {
    addIssue(issues, entry, 'approved_but_review_needed', 'error', 'Proposal is approved while review_needed is still true and there is no approved safe subset.');
  }
  if (status === 'approved' && safeTags.length === 0) {
    addIssue(issues, entry, 'approved_without_safe_tags', 'error', 'Approved proposal has no safe additive tags.');
  }
  if (status === 'pending_review' && proposal.review_needed === false && reviewTags.length === 0 && safeTags.length > 0) {
    addIssue(issues, entry, 'safe_review_candidate', 'info', 'Proposal appears eligible for safe review approval.');
  }

  return {
    eagle_id: proposal.eagle_id || proposalId(entry),
    name: proposal.name || entry.name || '',
    status,
    confidence,
    proposed_tag_count: proposedTags.length,
    safe_tag_count: safeTags.length,
    review_tag_count: reviewTags.length,
    blocked_tag_count: blockedTags.length,
    missing_required_fields: missingRequired,
    issues,
    worst_severity: issues.length ? worstSeverity(issues) : 'none',
    recommended_action: recommendedAction({ entry, issues, taxonomy }),
  };
}

function countBy(values, keyFn) {
  const counts = {};
  for (const value of values) {
    const key = keyFn(value);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function auditProposalRun({ run, taxonomy }) {
  const entries = run.proposals || [];
  const items = entries.map(entry => auditProposalEntry(entry, taxonomy));
  const issues = items.flatMap(item => item.issues);
  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    provider: run.provider || null,
    model: run.model || null,
    run_status: run.status || null,
    taxonomy_slug: taxonomy.slug || null,
    taxonomy_version: taxonomy.version || null,
    summary: {
      item_count: items.length,
      status_counts: countBy(items, item => item.status || 'unknown'),
      recommended_action_counts: countBy(items, item => item.recommended_action),
      issue_counts: countBy(issues, item => item.code),
      severity_counts: countBy(issues, item => item.severity),
      ready_for_apply_count: items.filter(item => item.recommended_action === 'ready_for_apply_dry_run').length,
      human_review_count: items.filter(item => item.recommended_action === 'human_review').length,
      error_item_count: items.filter(item => item.issues.some(issueItem => issueItem.severity === 'error')).length,
    },
    items,
  };
}

export function formatProposalQualityMarkdown(report) {
  const lines = [];
  lines.push('# Eagle Proposal Quality Report');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Run status: ${report.run_status || 'unknown'}`);
  lines.push(`Provider/model: ${report.provider || 'unknown'} / ${report.model || 'unknown'}`);
  lines.push(`Taxonomy: ${report.taxonomy_version || 'unknown'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Items: ${report.summary.item_count}`);
  lines.push(`- Ready for apply dry-run: ${report.summary.ready_for_apply_count}`);
  lines.push(`- Needs human review: ${report.summary.human_review_count}`);
  lines.push(`- Items with errors: ${report.summary.error_item_count}`);
  lines.push('');
  lines.push('## Status Counts');
  lines.push('');
  for (const [status, count] of Object.entries(report.summary.status_counts)) {
    lines.push(`- ${status}: ${count}`);
  }
  lines.push('');
  lines.push('## Issue Counts');
  lines.push('');
  const issueEntries = Object.entries(report.summary.issue_counts);
  if (!issueEntries.length) lines.push('- None.');
  for (const [code, count] of issueEntries) {
    lines.push(`- ${code}: ${count}`);
  }
  lines.push('');
  lines.push('## Items');
  lines.push('');
  for (const item of report.items.slice(0, 100)) {
    lines.push(`- ${item.eagle_id} ${item.name || ''} [${item.status}] -> ${item.recommended_action}`);
    if (item.issues.length) {
      lines.push(`  Issues: ${item.issues.map(issue => `${issue.code}:${issue.severity}`).join(', ')}`);
    }
  }
  if (report.items.length > 100) {
    lines.push(`- ... ${report.items.length - 100} more omitted from markdown preview.`);
  }
  return lines.join('\n');
}

export function writeProposalQualityReport({ report, out, markdownOut }) {
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (markdownOut) {
    mkdirSync(dirname(markdownOut), { recursive: true });
    writeFileSync(markdownOut, `${formatProposalQualityMarkdown(report)}\n`);
  }
}
