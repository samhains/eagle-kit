import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

import { executedProposalPath } from './proposal-execution-plan.js';
import { loadJson } from './search.js';

function latestPath(reportDir, pattern) {
  if (!existsSync(reportDir)) return '';
  return readdirSync(reportDir)
    .filter(name => pattern.test(name))
    .map(name => join(reportDir, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs || a.localeCompare(b))
    .at(-1) || '';
}

function matchingPaths(reportDir, pattern) {
  if (!existsSync(reportDir)) return [];
  return readdirSync(reportDir)
    .filter(name => pattern.test(name))
    .map(name => join(reportDir, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs || a.localeCompare(b));
}

function proposalRunSlug(proposalPath) {
  const match = /^eagle-ai-proposal-run-(.+)\.json$/.exec(basename(proposalPath || ''));
  return match?.[1] || '';
}

function isPreparedProposalRun(run) {
  const proposals = Array.isArray(run?.proposals) ? run.proposals : [];
  return run?.status === 'prepared' && proposals.length > 0 && proposals.every(entry => !entry.proposal);
}

function pathIfExists(reportDir, name) {
  if (!name) return '';
  const path = join(reportDir, name);
  return existsSync(path) ? path : '';
}

function markdownPath(path) {
  return String(path || '').replace(/\.json$/, '.md');
}

function sourceMatchesProposal(sourcePath, proposalPath) {
  if (!sourcePath || !proposalPath) return false;
  return sourcePath === proposalPath || basename(sourcePath) === basename(proposalPath);
}

function latestSourceMatchedPath(reportDir, pattern, proposalPath, sourceFields = []) {
  const matches = matchingPaths(reportDir, pattern).filter(path => {
    const artifact = readArtifact(path);
    if (!artifact || artifact.__read_error) return false;
    return sourceFields.some(field => sourceMatchesProposal(artifact[field], proposalPath));
  });
  return matches.at(-1) || '';
}

function latestPreparedProposalPath(reportDir) {
  return matchingPaths(reportDir, /^eagle-ai-proposal-run-(?!.*-dry-).+\.json$/)
    .filter(path => {
      const artifact = readArtifact(path);
      return artifact && !artifact.__read_error && isPreparedProposalRun(artifact);
    })
    .at(-1) || '';
}

function latestReviewedProposalPath(reportDir) {
  return matchingPaths(reportDir, /^eagle-ai-proposal-run-(?!.*-dry-).+\.json$/)
    .filter(path => {
      const artifact = readArtifact(path);
      return artifact && !artifact.__read_error && !isPreparedProposalRun(artifact);
    })
    .at(-1) || '';
}

function matchingCurrentProposalArtifact(reportDir, proposalPath, { pattern, names = [], sourceFields = [], fallbackLatest = false }) {
  if (!proposalPath) return fallbackLatest ? latestPath(reportDir, pattern) : '';
  if (sourceFields.length) {
    const sourceMatched = latestSourceMatchedPath(reportDir, pattern, proposalPath, sourceFields);
    if (sourceMatched) return sourceMatched;
  }
  const slug = proposalRunSlug(proposalPath);
  for (const name of names.map(template => template.replace('{slug}', slug))) {
    const named = pathIfExists(reportDir, name);
    if (named) return named;
  }
  return fallbackLatest ? latestPath(reportDir, pattern) : '';
}

function latestDriftPath(reportDir) {
  return latestPath(reportDir, /^eagle-sync-diff-(?!.*full).+\.json$/)
    || latestPath(reportDir, /^eagle-sync-diff-.+\.json$/);
}

function readArtifact(path) {
  if (!path || !existsSync(path)) return null;
  try {
    return loadJson(path);
  } catch (error) {
    return { __read_error: error.message };
  }
}

function countBy(values, keyFn) {
  const counts = {};
  for (const value of values || []) {
    const key = keyFn(value) || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function proposalStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'pending';
}

function summarizeArtifact(path, data, summaryFn = null) {
  return {
    path,
    present: Boolean(path && data && !data.__read_error),
    read_error: data?.__read_error || null,
    summary: data && !data.__read_error && summaryFn ? summaryFn(data) : null,
  };
}

function summarizeSnapshot(snapshot) {
  return {
    generated_at: snapshot.generated_at || null,
    source: snapshot.source || null,
    row_count: snapshot.row_count ?? snapshot.rows?.length ?? 0,
    active_rows: (snapshot.rows || []).filter(row => !row.is_deleted && !row.raw?.isDeleted).length,
  };
}

function summarizeAudit(report) {
  const issueCounts = report.summary?.issue_counts || {};
  const missingFacetCounts = report.summary?.missing_facet_counts || {};
  return {
    generated_at: report.summary?.generated_at || null,
    taxonomy_version: report.summary?.taxonomy_version || null,
    active_items: report.summary?.active_items || 0,
    average_score: report.summary?.average_score || 0,
    tagged_items: report.summary?.tagged_items || 0,
    untagged_items: report.summary?.untagged_items || 0,
    missing_description_items: report.summary?.missing_description_items || 0,
    missing_core_facets: issueCounts.missing_core_facets || 0,
    top_missing_facets: Object.entries(missingFacetCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([facet, count]) => ({ facet, count })),
    top_issues: Object.entries(issueCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([issue, count]) => ({ issue, count })),
  };
}

function summarizeDrift(diff) {
  return {
    generated_at: diff.generated_at || null,
    active_only: diff.options?.active_only ?? null,
    added_count: diff.summary?.added_count || 0,
    removed_count: diff.summary?.removed_count || 0,
    changed_count: diff.summary?.changed_count || 0,
    unchanged_count: diff.summary?.unchanged_count || 0,
  };
}

function summarizeDriftReview(review) {
  const entries = Array.isArray(review.entries) ? review.entries : [];
  const pending = entries.length
    ? entries.filter(entry => (entry.decision || entry.default_decision || 'pending') === 'pending').length
    : review.summary?.pending_decision_count || 0;
  const safeSuggestions = entries.length
    ? entries
        .filter(entry => (entry.decision || entry.default_decision || 'pending') === 'pending')
        .filter(entry => entry.suggestion?.can_auto_accept === true || entry.can_auto_accept_suggestion === true)
        .length
    : review.summary?.safe_suggestion_count || 0;
  return {
    generated_at: review.generated_at || null,
    source_diff_path: review.source_diff_path || null,
    review_item_count: review.summary?.review_item_count || 0,
    pending_decision_count: pending,
    high_risk_count: entries.length
      ? entries.filter(entry => entry.risk === 'high').length
      : review.summary?.high_risk_count || 0,
    safe_suggestion_count: safeSuggestions,
    writes_to_eagle: review.writes_to_eagle === true,
    writes_to_supabase: review.writes_to_supabase === true,
  };
}

function summarizeTaxonomySuggestions(suggestions) {
  return {
    generated_at: suggestions.generated_at || null,
    taxonomy_version: suggestions.taxonomy_version || null,
    normalization: suggestions.summary?.normalization || 0,
    blocked_or_vague: suggestions.summary?.blocked_or_vague || 0,
    split_or_prefixed: suggestions.summary?.split_or_prefixed || 0,
    promote_or_map: suggestions.summary?.promote_or_map || 0,
    review_or_ignore: suggestions.summary?.review_or_ignore || 0,
  };
}

function summarizeTagInventory(inventory) {
  return {
    generated_at: inventory.generated_at || null,
    source_audit_path: inventory.source_audit_path || null,
    taxonomy_version: inventory.taxonomy_version || null,
    dry_run: inventory.dry_run !== false,
    writes_to_eagle: inventory.writes_to_eagle === true,
    writes_to_supabase: inventory.writes_to_supabase === true,
    unique_tag_count: inventory.summary?.unique_tag_count || 0,
    total_tag_assignments: inventory.summary?.total_tag_assignments || 0,
    review_queue_unique_count: inventory.summary?.review_queue_unique_count || 0,
    review_queue_assignment_count: inventory.summary?.review_queue_assignment_count || 0,
    untagged_items: inventory.summary?.untagged_items || 0,
  };
}

function summarizeDescriptionAudit(report) {
  return {
    generated_at: report.generated_at || null,
    source_snapshot_path: report.source_snapshot_path || null,
    source_audit_path: report.source_audit_path || null,
    dry_run: report.dry_run !== false,
    writes_to_eagle: report.writes_to_eagle === true,
    writes_to_supabase: report.writes_to_supabase === true,
    active_items: report.summary?.active_items || 0,
    with_description_count: report.summary?.with_description_count || 0,
    missing_description_count: report.summary?.missing_description_count || 0,
    weak_description_count: report.summary?.weak_description_count || 0,
    usable_description_count: report.summary?.usable_description_count || 0,
  };
}

function summarizeEnrichmentPlan(plan) {
  const proposalBatches = (plan.batches || []).filter(batch => batch.kind === 'proposal_batch');
  const topProposalBatch = proposalBatches[0] || null;
  return {
    generated_at: plan.generated_at || null,
    dry_run: plan.dry_run !== false,
    writes_to_eagle: plan.writes_to_eagle === true,
    writes_to_supabase: plan.writes_to_supabase === true,
    batch_count: plan.summary?.batch_count || 0,
    proposal_batch_count: plan.summary?.proposal_batch_count || 0,
    missing_description_count: plan.summary?.missing_description_count || 0,
    weak_description_count: plan.summary?.weak_description_count || 0,
    search_eval_warning_count: plan.summary?.search_eval_warning_count || 0,
    top_proposal_batch: topProposalBatch ? {
      id: topProposalBatch.id || null,
      label: topProposalBatch.label || null,
      rank: topProposalBatch.rank || null,
      item_count: topProposalBatch.item_count || 0,
      prepare_command: topProposalBatch.prepare_command || '',
      manifest_command: topProposalBatch.manifest_command || '',
    } : null,
  };
}

function summarizeCleanupPlan(plan) {
  const operations = (plan.entries || []).flatMap(entry => entry.operations || []);
  const pendingFromEntries = operations.filter(operation => (operation.decision || operation.default_decision || 'pending') === 'pending').length;
  return {
    generated_at: plan.generated_at || null,
    taxonomy_version: plan.taxonomy_version || null,
    dry_run: plan.dry_run !== false,
    writes_to_eagle: plan.writes_to_eagle === true,
    suggested_review_only: plan.suggested_review_only === true,
    review_required: plan.review_required !== false,
    candidate_item_count: plan.summary?.candidate_item_count || 0,
    item_count: plan.summary?.item_count || 0,
    operation_count: plan.summary?.operation_count || 0,
    add_tag_count: plan.summary?.add_tag_count || 0,
    remove_tag_count: plan.summary?.remove_tag_count || 0,
    low_risk_operation_count: plan.summary?.low_risk_operation_count || 0,
    manual_review_operation_count: plan.summary?.manual_review_operation_count || 0,
    destructive_review_count: plan.summary?.destructive_review_count || 0,
    approved_operation_count: plan.summary?.approved_operation_count || 0,
    edited_operation_count: plan.summary?.edited_operation_count || 0,
    rejected_operation_count: plan.summary?.rejected_operation_count || 0,
    pending_decision_count: operations.length ? pendingFromEntries : plan.summary?.pending_decision_count || 0,
  };
}

function summarizeCleanupReview(review) {
  return {
    generated_at: review.generated_at || null,
    dry_run: review.dry_run !== false,
    writes_to_eagle: review.writes_to_eagle === true,
    group_count: review.summary?.group_count || 0,
    pending_operation_count: review.summary?.pending_operation_count || 0,
    destructive_review_count: review.summary?.destructive_review_count || 0,
    review_warning_count: review.summary?.review_warning_count || 0,
    broad_change_group_count: review.summary?.broad_change_group_count || 0,
    sample_count: review.summary?.sample_count || 0,
    sample_image_count: review.summary?.sample_image_count || 0,
  };
}

function summarizeCleanupImpact(report) {
  return {
    generated_at: report.generated_at || null,
    dry_run: report.dry_run !== false,
    writes_to_eagle: report.writes_to_eagle === true,
    suggested_review_only: report.suggested_review_only === true,
    planned_count: report.summary?.planned_count || 0,
    net_tag_change: report.summary?.net_tag_change || 0,
    warnings_count: report.summary?.warnings_count || 0,
    blocker_count: report.summary?.blocker_count || 0,
    review_warning_count: report.summary?.review_warning_count || 0,
  };
}

function summarizeProposalRun(run) {
  const proposals = run.proposals || [];
  const executed = proposals.filter(entry => entry.proposal).length;
  const proposalPayloads = proposals.map(entry => entry.proposal).filter(Boolean);
  return {
    generated_at: run.generated_at || null,
    provider: run.provider || null,
    model: run.model || null,
    status: run.status || null,
    item_count: proposals.length,
    executed_count: executed,
    prepared_count: proposals.length - executed,
    status_counts: countBy(proposals, proposalStatus),
    safe_tag_count: proposalPayloads.reduce((sum, proposal) => sum + (proposal.safe_auto_tags || []).length, 0),
    review_tag_count: proposalPayloads.reduce((sum, proposal) => sum + (proposal.review_tags || []).length, 0),
    blocked_tag_count: proposalPayloads.reduce((sum, proposal) => sum + (proposal.blocked_tags || []).length, 0),
    selection: run.selection || null,
  };
}

function summarizeProposalQuality(report) {
  return {
    generated_at: report.generated_at || null,
    run_status: report.run_status || null,
    item_count: report.summary?.item_count || 0,
    ready_for_apply_count: report.summary?.ready_for_apply_count || 0,
    human_review_count: report.summary?.human_review_count || 0,
    error_item_count: report.summary?.error_item_count || 0,
    recommended_action_counts: report.summary?.recommended_action_counts || {},
  };
}

function summarizeProposalManifest(manifest) {
  return {
    generated_at: manifest.generated_at || null,
    source_proposal_path: manifest.source_proposal_path || null,
    provider: manifest.provider || null,
    model: manifest.model || null,
    run_status: manifest.run_status || null,
    dry_run: manifest.dry_run !== false,
    writes_to_eagle: manifest.writes_to_eagle === true,
    writes_to_supabase: manifest.writes_to_supabase === true,
    item_count: manifest.summary?.item_count || 0,
    prompt_count: manifest.summary?.prompt_count || 0,
    image_requested_count: manifest.summary?.image_requested_count || 0,
    image_available_count: manifest.summary?.image_available_count || 0,
    image_missing_count: manifest.summary?.image_missing_count || 0,
    model_calls_made: manifest.model_calls_made === true,
  };
}

function summarizeProposalExecutionPlan(plan) {
  return {
    generated_at: plan.generated_at || null,
    prepared_run_path: plan.prepared_run_path || null,
    manifest_path: plan.manifest_path || null,
    output_path: plan.output_path || null,
    provider: plan.provider || null,
    model: plan.model || null,
    dry_run: plan.dry_run !== false,
    writes_to_eagle: plan.writes_to_eagle === true,
    writes_to_supabase: plan.writes_to_supabase === true,
    model_calls_made: plan.model_calls_made === true,
    ready: plan.ready === true,
    blocker_count: Array.isArray(plan.blockers) ? plan.blockers.length : 0,
    blockers: Array.isArray(plan.blockers) ? plan.blockers : [],
    item_count: plan.summary?.item_count || 0,
    manifest_valid: plan.summary?.manifest_valid === true,
    prepared_run_valid: plan.summary?.prepared_run_valid === true,
    pending_drift_decision_count: plan.summary?.pending_drift_decision_count || 0,
  };
}

function summarizeReviewPacket(packet) {
  return {
    generated_at: packet.generated_at || null,
    item_count: packet.summary?.item_count || 0,
    edit_count: packet.summary?.edit_count || 0,
    issue_count: packet.summary?.issue_count || 0,
    status_counts: packet.summary?.status_counts || {},
  };
}

function summarizeApplyPlan(plan) {
  return {
    generated_at: plan.generated_at || null,
    dry_run: plan.dry_run !== false,
    writes_to_eagle: plan.writes_to_eagle === true,
    writes_to_supabase: plan.writes_to_supabase === true,
    suggested_review_only: plan.suggested_review_only === true,
    planned_count: plan.summary?.planned_count || plan.planned?.length || 0,
    skipped_count: plan.summary?.skipped_count || plan.skipped?.length || 0,
    applied_count: plan.summary?.applied_count || plan.applied?.length || 0,
  };
}

function summarizeSearchIndex(report) {
  return {
    generated_at: report.generated_at || null,
    dry_run: report.dry_run !== false,
    writes_to_eagle: report.writes_to_eagle === true,
    writes_to_supabase: report.writes_to_supabase === true,
    document_count: report.summary?.document_count || 0,
    with_enriched_tags_count: report.summary?.with_enriched_tags_count || 0,
    with_safe_tags_count: report.summary?.with_safe_tags_count || 0,
    with_review_tags_count: report.summary?.with_review_tags_count || 0,
    with_descriptions_count: report.summary?.with_descriptions_count || 0,
    with_facets_count: report.summary?.with_facets_count || 0,
    unique_eagle_tag_count: report.summary?.unique_eagle_tag_count || 0,
    unique_enriched_tag_count: report.summary?.unique_enriched_tag_count || 0,
  };
}

function summarizeSearchEval(report) {
  return {
    generated_at: report.generated_at || null,
    dry_run: report.dry_run !== false,
    writes_to_eagle: report.writes_to_eagle === true,
    writes_to_supabase: report.writes_to_supabase === true,
    document_count: report.summary?.document_count || 0,
    query_count: report.summary?.query_count || 0,
    pass_count: report.summary?.pass_count || 0,
    observed_count: report.summary?.observed_count || 0,
    low_recall_count: report.summary?.low_recall_count || 0,
    zero_result_count: report.summary?.zero_result_count || 0,
    warning_count: report.summary?.warning_count || 0,
  };
}

export function findWorkflowArtifacts(reportDir = 'reports') {
  const preparedProposalPath = latestPreparedProposalPath(reportDir);
  const proposalPath = latestReviewedProposalPath(reportDir)
    || preparedProposalPath
    || latestPath(reportDir, /^eagle-ai-proposal-run-(?!.*-dry-).+\.json$/)
    || latestPath(reportDir, /^eagle-ai-proposal-run-.+\.json$/);
  const proposalManifestPath = matchingCurrentProposalArtifact(reportDir, preparedProposalPath, {
    pattern: /^(eagle-proposal-manifest-.+|eagle-ai-proposal-run-.+-manifest)\.json$/,
    names: [
      'eagle-proposal-manifest-{slug}.json',
      'eagle-ai-proposal-run-{slug}-manifest.json',
    ],
    sourceFields: ['source_proposal_path'],
    fallbackLatest: false,
  });
  const proposalExecutionPlanPath = matchingCurrentProposalArtifact(reportDir, preparedProposalPath, {
    pattern: /^eagle-proposal-execution-plan-.+\.json$/,
    names: [
      'eagle-proposal-execution-plan-{slug}.json',
    ],
    sourceFields: ['prepared_run_path', 'source_prepared_run_path'],
    fallbackLatest: false,
  });
  const proposalQualityPath = matchingCurrentProposalArtifact(reportDir, proposalPath, {
    pattern: /^(eagle-proposal-quality-.+|eagle-ai-proposal-run-.+-quality)\.json$/,
    names: [
      'eagle-proposal-quality-{slug}.json',
      'eagle-ai-proposal-run-{slug}-quality.json',
    ],
    fallbackLatest: !proposalPath,
  });
  const reviewPacketPath = matchingCurrentProposalArtifact(reportDir, proposalPath, {
    pattern: /^eagle-review-packet-.+\.json$/,
    names: ['eagle-review-packet-{slug}.json'],
    fallbackLatest: !proposalPath,
  });
  const applyPlanPath = matchingCurrentProposalArtifact(reportDir, proposalPath, {
    pattern: /^eagle-apply-(plan|log)-.+\.json$/,
    names: [
      'eagle-apply-plan-{slug}.json',
      'eagle-apply-log-{slug}.json',
    ],
    fallbackLatest: !proposalPath,
  });
  return {
    snapshot: latestPath(reportDir, /^eagle-baseline-snapshot-.+\.json$/),
    audit: latestPath(reportDir, /^eagle-metadata-audit-.+\.json$/),
    drift: latestDriftPath(reportDir),
    drift_review: latestPath(reportDir, /^eagle-drift-review-.+\.json$/),
    taxonomy_suggestions: latestPath(reportDir, /^eagle-taxonomy-candidates-.+\.json$/),
    tag_inventory: latestPath(reportDir, /^eagle-tag-inventory-.+\.json$/),
    description_audit: latestPath(reportDir, /^eagle-description-audit-.+\.json$/),
    enrichment_plan: latestPath(reportDir, /^eagle-enrichment-plan-.+\.json$/),
    cleanup_plan: latestPath(reportDir, /^eagle-cleanup-plan-.+\.json$/),
    cleanup_review: latestPath(reportDir, /^eagle-cleanup-review-groups-.+\.json$/),
    cleanup_impact: latestPath(reportDir, /^eagle-cleanup-impact-.+\.json$/),
    cleanup_apply: latestPath(reportDir, /^eagle-cleanup-apply-(plan|log)-.+\.json$/),
    proposal: proposalPath,
    prepared_proposal: preparedProposalPath,
    proposal_manifest: proposalManifestPath,
    proposal_execution_plan: proposalExecutionPlanPath,
    proposal_quality: proposalQualityPath,
    review_packet: reviewPacketPath,
    apply_plan: applyPlanPath,
    search_index: latestPath(reportDir, /^eagle-search-index-.+\.json$/),
    search_eval: latestPath(reportDir, /^eagle-search-eval-.+\.json$/),
  };
}

function addAction(actions, id, label, command, reason, { blockedBy = [] } = {}) {
  actions.push({
    id,
    label,
    command,
    reason,
    blocked_by: blockedBy,
    ready: blockedBy.length === 0,
  });
}

function buildNextActions({ artifacts, doctor }) {
  const actions = [];
  const audit = artifacts.audit.summary;
  const taxonomySuggestions = artifacts.taxonomy_suggestions.summary;
  const tagInventory = artifacts.tag_inventory.summary;
  const descriptionAudit = artifacts.description_audit.summary;
  const enrichmentPlan = artifacts.enrichment_plan.summary;
  const cleanupPlan = artifacts.cleanup_plan.summary;
  const cleanupReview = artifacts.cleanup_review.summary;
  const cleanupImpact = artifacts.cleanup_impact.summary;
  const cleanupApply = artifacts.cleanup_apply.summary;
  const proposal = artifacts.proposal.summary;
  const preparedProposal = artifacts.prepared_proposal.summary;
  const proposalManifest = artifacts.proposal_manifest.summary;
  const proposalExecutionPlan = artifacts.proposal_execution_plan.summary;
  const quality = artifacts.proposal_quality.summary;
  const reviewPacket = artifacts.review_packet.summary;
  const applyPlan = artifacts.apply_plan.summary;
  const searchIndex = artifacts.search_index.summary;
  const searchEval = artifacts.search_eval.summary;
  const drift = artifacts.drift.summary;
  const driftReview = artifacts.drift_review.summary;
  const pendingDriftDecisions = driftReview?.pending_decision_count || 0;
  const readiness = doctor?.readiness || {};
  const ai = doctor?.ai || {};
  const schemaReady = readiness.can_publish_workflow === true;
  const taxonomyReadyForCleanup = artifacts.taxonomy_suggestions.present && (taxonomySuggestions?.promote_or_map || 0) === 0;
  const currentProposalIsPreparedOnly = proposal?.prepared_count > 0 && proposal.executed_count === 0;
  const hasPreparedProposal = preparedProposal?.prepared_count > 0 && preparedProposal.executed_count === 0;

  if (!artifacts.snapshot.present || !artifacts.audit.present) {
    addAction(
      actions,
      'audit-baseline',
      'Create or refresh the baseline audit',
      'node bin/eagle-kit.js audit --limit 1000000 --page-size 1000',
      'The workflow needs a current snapshot and audit before proposal generation.',
      { blockedBy: readiness.can_audit === false ? ['Supabase eagle_items is not ready'] : [] },
    );
    return actions;
  }

  if (drift && (drift.added_count || drift.removed_count || drift.changed_count) && !artifacts.drift_review.present) {
    addAction(
      actions,
      'resolve-drift',
      'Build a no-write drift review packet',
      `node bin/eagle-kit.js drift-review --diff ${artifacts.drift.path} --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md`,
      'The latest drift report shows Eagle/Supabase metadata differences; turn it into pending review decisions before refreshing the mirror.',
    );
  } else if (driftReview?.pending_decision_count > 0) {
    const command = driftReview.safe_suggestion_count > 0
      ? `node bin/eagle-kit.js drift-review --diff ${artifacts.drift.path} --accept-safe-suggestions --out ${artifacts.drift_review.path} --markdown-out ${artifacts.drift_review.path.replace(/\.json$/, '.md')}`
      : `open ${artifacts.drift_review.path}`;
    addAction(
      actions,
      'review-drift',
      driftReview.safe_suggestion_count > 0 ? 'Accept safe drift suggestions, then review remaining drift' : 'Review Eagle/Supabase drift decisions',
      command,
      driftReview.safe_suggestion_count > 0
        ? 'At least one drift item has a low-risk suggested decision that can be resolved in the no-write artifact; high-risk removals still stay manual.'
        : 'Drift review is no-write; resolve or accept pending decisions before refreshing the Supabase mirror or running a larger enrichment batch.',
    );
  }

  if (doctor && readiness.can_apply_to_eagle === false) {
    const eagle = doctor.eagle || {};
    const reason = eagle.recommended_base_url
      ? `Set EAGLE_BASE_URL to ${eagle.recommended_base_url}; that candidate returned the documented Web API shape.`
      : eagle.diagnosis?.code === 'generic_app_payload'
        ? eagle.diagnosis.message
      : eagle.candidates?.length
        ? 'No ready Eagle Web API V2 endpoint was found in the configured/default local candidate ports. Enable Eagle Web API or set EAGLE_BASE_URL to the correct server.'
        : eagle.reachable && eagle.response_shape_ok === false
      ? `EAGLE_BASE_URL (${eagle.base_url || 'unknown'}) is reachable but does not return the documented Web API response shape.`
      : 'The Eagle Web API is not ready, so reviewed apply must stay dry-run only.';
    addAction(
      actions,
      'fix-eagle-web-api',
      'Point Eagle writes at the Web API server',
      'node bin/eagle-kit.js doctor --timeout-ms 1500',
      reason,
    );
  }

  if (!artifacts.taxonomy_suggestions.present) {
    addAction(
      actions,
      'taxonomy-suggest',
      'Generate taxonomy candidates from the audit',
      'node bin/eagle-kit.js taxonomy-suggest --min-count 100',
      'A candidate report makes taxonomy changes evidence-based.',
    );
  } else if ((taxonomySuggestions?.promote_or_map || 0) > 0) {
    addAction(
      actions,
      'curate-taxonomy',
      'Review taxonomy candidates before a larger AI batch',
      `open ${artifacts.taxonomy_suggestions.path}`,
      'The candidate report still has promote/map decisions to make before a larger model run.',
    );
  }

  if (taxonomyReadyForCleanup && (!artifacts.tag_inventory.present || tagInventory?.source_audit_path !== artifacts.audit.path)) {
    addAction(
      actions,
      'tag-inventory',
      'Audit the existing Eagle tag inventory',
      'node bin/eagle-kit.js tag-inventory',
      'A dedicated no-write inventory shows which current Eagle tags are controlled, normalizable, vague, compound, or unmapped before any cleanup or enrichment decisions.',
    );
  }

  if (!artifacts.description_audit.present ||
    descriptionAudit?.source_audit_path !== artifacts.audit.path ||
    descriptionAudit?.source_snapshot_path !== artifacts.snapshot.path) {
    addAction(
      actions,
      'description-audit',
      'Audit existing descriptions and annotation gaps',
      'node bin/eagle-kit.js description-audit',
      'A no-write description audit separates preserved useful annotations from missing, thin, or source-like descriptions that should become proposal targets.',
    );
  }

  if (!artifacts.enrichment_plan.present) {
    addAction(
      actions,
      'enrichment-plan',
      'Build a no-write enrichment batch plan',
      'node bin/eagle-kit.js enrichment-plan',
      'A ranked enrichment plan turns tag, description, facet, and search audits into concrete proposal/cleanup batches before any model calls.',
    );
  } else if (!hasPreparedProposal && enrichmentPlan?.top_proposal_batch?.prepare_command) {
    const batch = enrichmentPlan.top_proposal_batch;
    addAction(
      actions,
      'prepare-enrichment-batch',
      `Prepare top enrichment batch: ${batch.label}`,
      batch.prepare_command,
      `This is a no-write proposal prep step for ${batch.item_count} candidate items. Run proposal-manifest on the output before any live OpenRouter execution.`,
    );
  }

  if (taxonomyReadyForCleanup && !artifacts.cleanup_plan.present && ((taxonomySuggestions?.blocked_or_vague || 0) > 0 || (taxonomySuggestions?.split_or_prefixed || 0) > 0)) {
    addAction(
      actions,
      'cleanup-plan',
      'Build a no-write legacy tag cleanup review plan',
      'node bin/eagle-kit.js cleanup-plan --limit 100',
      'The taxonomy report has blocked/vague or compound legacy tags; a cleanup review packet makes those changes explicit before any future apply path.',
    );
  } else if (taxonomyReadyForCleanup && cleanupPlan?.suggested_review_only) {
    if (!artifacts.cleanup_impact.present) {
      addAction(
        actions,
        'cleanup-impact',
        'Generate a cleanup impact report',
        `node bin/eagle-kit.js cleanup-impact --cleanup-plan ${artifacts.cleanup_plan.path} --apply-plan ${artifacts.cleanup_apply.path}`,
        'Suggested cleanup previews should be reviewed through an impact/risk report before any human-approved cleanup plan is made.',
      );
    }
    addAction(
      actions,
      'review-suggested-cleanup',
      artifacts.cleanup_impact.present && artifacts.cleanup_review.present ? 'Review cleanup impact and image-backed cleanup sheet before any real apply' : artifacts.cleanup_impact.present ? 'Review cleanup impact before any real apply' : 'Review suggested cleanup preview before any real apply',
      artifacts.cleanup_impact.present
        ? `open ${[markdownPath(artifacts.cleanup_impact.path), artifacts.cleanup_review.present ? markdownPath(artifacts.cleanup_review.path) : ''].filter(Boolean).join(' ')}`
        : `open ${markdownPath(artifacts.cleanup_plan.path)}`,
      artifacts.cleanup_impact.present
        ? [
          `Impact report has ${cleanupImpact?.warnings_count || 0} warnings, including ${cleanupImpact?.blocker_count || 0} blocker warnings for preview-only state.`,
          artifacts.cleanup_review.present
            ? `Also inspect the image-backed grouped review sheet with ${cleanupReview?.sample_image_count || 0}/${cleanupReview?.sample_count || 0} sample images and ${cleanupReview?.review_warning_count || 0} in-sheet review warnings across ${cleanupReview?.broad_change_group_count || 0} broad-change groups, edit ${artifacts.cleanup_review.path}, then validate with cleanup-plan --approve-low-risk --edits ${artifacts.cleanup_review.path}.`
            : 'Review the checklist, then create deliberate cleanup edits before any real cleanup write.',
        ].join(' ')
        : 'This cleanup plan was generated from suggested group decisions. It is useful for dry-run preview, but real writes refuse suggested-review-only plans.',
    );
  } else if (taxonomyReadyForCleanup && cleanupPlan?.operation_count > 0 && (cleanupPlan.pending_decision_count || 0) > 0) {
    if (!artifacts.cleanup_review.present) {
      addAction(
        actions,
        'cleanup-review-groups',
        'Group remaining cleanup decisions',
        `node bin/eagle-kit.js cleanup-review --cleanup-plan ${artifacts.cleanup_plan.path}`,
        'A grouped no-write review lets recurring manual cleanup choices be approved, rejected, or edited in batches while preserving item-level operation IDs.',
      );
    }
    addAction(
      actions,
      'review-cleanup-plan',
      artifacts.cleanup_review.present ? 'Review grouped legacy tag cleanup decisions' : 'Review legacy tag cleanup candidates',
      artifacts.cleanup_review.present ? `open ${artifacts.cleanup_review.path}` : `open ${artifacts.cleanup_plan.path}`,
      artifacts.cleanup_review.present
        ? `Grouped cleanup review has ${cleanupReview?.group_count || 0} recurring pending decision groups covering ${cleanupReview?.pending_operation_count || 0} operations. Edit group_decisions, then pass it to cleanup-plan --edits.`
        : 'Cleanup plans are no-write review artifacts. Edit decisions, then re-run cleanup-plan --edits to validate the approved, rejected, edited, and pending operations.',
    );
  } else if (taxonomyReadyForCleanup && (cleanupPlan?.approved_operation_count || 0) + (cleanupPlan?.edited_operation_count || 0) > 0 && !cleanupApply?.planned_count) {
    addAction(
      actions,
      'cleanup-apply-dry-run',
      'Create a dry-run cleanup apply plan',
      `node bin/eagle-kit.js cleanup-apply --cleanup-plan ${artifacts.cleanup_plan.path}`,
      'This simulates reviewed cleanup tag additions/removals without writing to Eagle.',
    );
  }

  if (artifacts.taxonomy_suggestions.present && audit?.missing_core_facets > 0 && (taxonomySuggestions?.promote_or_map || 0) === 0 && !hasPreparedProposal) {
    const blockedBy = [];
    if (ai.ready === false) blockedBy.push(ai.key_env ? `Missing ${ai.key_env}` : 'AI provider is not configured');
    if (pendingDriftDecisions > 0) blockedBy.push(`${pendingDriftDecisions} pending drift review decisions`);
    addAction(
      actions,
      'execute-ai-batch',
      'Run a tiny AI enrichment batch',
      'node bin/eagle-kit.js propose --execute --include-images --limit 3',
      'Taxonomy promotion candidates are clear; the remaining missing facets need reviewed enrichment proposals.',
      { blockedBy },
    );
  }

  if (!artifacts.proposal.present) {
    const blockedBy = [];
    if (readiness.can_prepare_proposals === false) blockedBy.push('Missing audit/snapshot artifacts');
    addAction(
      actions,
      'prepare-proposals',
      'Prepare a small proposal batch',
      'node bin/eagle-kit.js propose --limit 25',
      'Proposal prep is no-write and creates model prompts from weak audit items.',
      { blockedBy },
    );
  } else if (hasPreparedProposal) {
    const preparedExecutionOutput = proposalExecutionPlan?.output_path || executedProposalPath(artifacts.prepared_proposal.path);
    const preparedBatchAlreadyExecuted = artifacts.proposal.present
      && !currentProposalIsPreparedOnly
      && sourceMatchesProposal(artifacts.proposal.path, preparedExecutionOutput);
    if (!artifacts.proposal_manifest.present || proposalManifest?.source_proposal_path !== artifacts.prepared_proposal.path) {
      addAction(
        actions,
        'proposal-manifest',
        'Audit the prepared AI batch before execution',
        `node bin/eagle-kit.js proposal-manifest --proposals ${artifacts.prepared_proposal.path} --out reports/eagle-proposal-manifest-current.json --markdown-out reports/eagle-proposal-manifest-current.md --include-image-previews`,
        'The latest prepared-only proposal batch needs a manifest so prompts, image previews, image availability, audit issues, and missing facets are inspectable before any model call.',
      );
    } else if (!artifacts.proposal_execution_plan.present || proposalExecutionPlan?.prepared_run_path !== artifacts.prepared_proposal.path) {
      addAction(
        actions,
        'proposal-execution-plan',
        'Create a dry-run proposal execution plan',
        [
          'node bin/eagle-kit.js proposal-execution-plan',
          `--from-prepared ${artifacts.prepared_proposal.path}`,
          `--manifest ${artifacts.proposal_manifest.path}`,
          `--execute-out ${executedProposalPath(artifacts.prepared_proposal.path)}`,
          '--out reports/eagle-proposal-execution-plan-current.json',
          '--markdown-out reports/eagle-proposal-execution-plan-current.md',
        ].join(' '),
        'This checks manifest hashes, prepared-run shape, image readiness, drift decisions, and AI credentials without calling the model or writing metadata.',
      );
    }
    if (!preparedBatchAlreadyExecuted) {
      const blockedBy = artifacts.proposal_execution_plan.present && Array.isArray(proposalExecutionPlan?.blockers)
        ? proposalExecutionPlan.blockers.map(blocker => blocker.message || String(blocker))
        : [];
      if (!artifacts.proposal_execution_plan.present) blockedBy.push('Missing proposal execution plan');
      if (!blockedBy.length && ai.ready === false) blockedBy.push(ai.key_env ? `Missing ${ai.key_env}` : 'AI provider is not configured');
      if (!blockedBy.length && pendingDriftDecisions > 0) blockedBy.push(`${pendingDriftDecisions} pending drift review decisions`);
      addAction(
        actions,
        'execute-proposals',
        'Execute a tiny image-aware proposal batch',
        [
          'node bin/eagle-kit.js propose --execute',
          `--from-prepared ${artifacts.prepared_proposal.path}`,
          artifacts.proposal_manifest.present ? `--manifest ${artifacts.proposal_manifest.path}` : '',
          `--out ${executedProposalPath(artifacts.prepared_proposal.path)}`,
        ].filter(Boolean).join(' '),
        'The prepared proposal batch can be executed from the prepared artifact so audited prompts, item IDs, and image paths are preserved. Manifest validation is required unless deliberately bypassed.',
        { blockedBy },
      );
    }
  }

  if (artifacts.proposal.present && !currentProposalIsPreparedOnly && !artifacts.proposal_quality.present) {
    addAction(
      actions,
      'proposal-quality',
      'Audit proposal quality',
      `node bin/eagle-kit.js proposal-report --proposals ${artifacts.proposal.path}`,
      'Quality reports catch missing fields, blocked tags, unsafe approvals, and review needs before apply.',
    );
  }

  if (artifacts.proposal.present && !currentProposalIsPreparedOnly && !artifacts.review_packet.present) {
    addAction(
      actions,
      'review-packet',
      'Export an editable review packet',
      `node bin/eagle-kit.js review-export --proposals ${artifacts.proposal.path}`,
      'The packet gives a human-editable edits array and a Markdown review sheet.',
    );
  }

  const proposalStatusCounts = proposal?.status_counts || {};
  const hasPendingReview = Boolean(
    quality?.human_review_count > 0 ||
    quality?.error_item_count > 0 ||
    proposalStatusCounts.pending > 0 ||
    proposalStatusCounts.pending_review > 0
  );

  if (artifacts.proposal.present && artifacts.review_packet.present && hasPendingReview) {
    addAction(
      actions,
      'human-review',
      'Review and feed back curated edits',
      `node bin/eagle-kit.js review --proposals ${artifacts.proposal.path} --edits ${artifacts.review_packet.path}`,
      'Apply only reads curated safe_auto_tags from reviewed proposals.',
    );
  }

  if (quality?.ready_for_apply_count > 0 && !applyPlan?.planned_count) {
    addAction(
      actions,
      'apply-dry-run',
      'Create a dry-run apply plan',
      `node bin/eagle-kit.js apply --proposals ${artifacts.proposal.path}`,
      'This plans additive Eagle tag changes without writing to Eagle.',
    );
  }

  if (!artifacts.search_index.present && artifacts.snapshot.present) {
    addAction(
      actions,
      'search-index',
      'Build the local enriched search index',
      'node bin/eagle-kit.js search-index',
      'A persisted no-write search index gives the CLI, handoff reports, and read-only UI bridge a concrete searchable artifact.',
    );
  } else if (searchIndex && artifacts.snapshot.present && searchIndex.document_count === 0) {
    addAction(
      actions,
      'search-index-refresh',
      'Refresh the local enriched search index',
      'node bin/eagle-kit.js search-index',
      'The current search index artifact has no documents, so it should be regenerated from the latest baseline snapshot.',
    );
  } else if (artifacts.search_index.present && !artifacts.search_eval.present) {
    addAction(
      actions,
      'search-eval',
      'Evaluate representative search queries',
      'node bin/eagle-kit.js search-eval',
      'A query-suite report checks whether useful searches return enough results and highlights metadata gaps before larger enrichment.',
    );
  } else if (searchEval?.warning_count > 0) {
    addAction(
      actions,
      'review-search-eval',
      'Review search quality gaps',
      `open ${artifacts.search_eval.path}`,
      `Search evaluation has ${searchEval.warning_count} warning checks (${searchEval.low_recall_count} low recall, ${searchEval.zero_result_count} zero result). Use these as enrichment targets.`,
    );
  }

  if (!schemaReady) {
    const blockedBy = [];
    if (doctor?.supabase?.supabase_configured === false) blockedBy.push('Supabase is not configured');
    if (doctor?.schema_apply?.db_url_configured === false) blockedBy.push(`Missing ${doctor.schema_apply.db_url_env || 'SUPABASE_DB_URL'}`);
    if (doctor?.schema_apply?.migration_exists === false) blockedBy.push('Missing workflow migration');
    if (doctor?.schema_apply?.migration_matches_generated_schema === false) blockedBy.push('Workflow migration does not match generated schema');
    if (doctor?.schema_apply?.schema_safety?.ready === false) blockedBy.push('Workflow schema safety check failed');
    addAction(
      actions,
      'schema-apply',
      'Apply the Supabase workflow schema',
      'node bin/eagle-kit.js schema-apply --apply',
      'Workflow tables/views are required before publish --write can store audits, proposals, and apply logs.',
      { blockedBy },
    );
  } else if (artifacts.proposal.present) {
    addAction(
      actions,
      'publish-dry-run',
      'Build or write Supabase workflow payloads',
      `node bin/eagle-kit.js publish --kind proposals --proposals ${artifacts.proposal.path}`,
      'Publishing stores proposal history in Supabase after the workflow schema is present.',
    );
  }

  return actions;
}

export function buildWorkflowStatus({
  reportDir = 'reports',
  doctor = null,
} = {}) {
  const paths = findWorkflowArtifacts(reportDir);
  const snapshot = readArtifact(paths.snapshot);
  const audit = readArtifact(paths.audit);
  const drift = readArtifact(paths.drift);
  const driftReview = readArtifact(paths.drift_review);
  const taxonomySuggestions = readArtifact(paths.taxonomy_suggestions);
  const tagInventory = readArtifact(paths.tag_inventory);
  const descriptionAudit = readArtifact(paths.description_audit);
  const enrichmentPlan = readArtifact(paths.enrichment_plan);
  const cleanupPlan = readArtifact(paths.cleanup_plan);
  const cleanupReview = readArtifact(paths.cleanup_review);
  const cleanupImpact = readArtifact(paths.cleanup_impact);
  const cleanupApply = readArtifact(paths.cleanup_apply);
  const proposal = readArtifact(paths.proposal);
  const preparedProposal = readArtifact(paths.prepared_proposal);
  const proposalManifest = readArtifact(paths.proposal_manifest);
  const proposalExecutionPlan = readArtifact(paths.proposal_execution_plan);
  const proposalQuality = readArtifact(paths.proposal_quality);
  const reviewPacket = readArtifact(paths.review_packet);
  const applyPlan = readArtifact(paths.apply_plan);
  const searchIndex = readArtifact(paths.search_index);
  const searchEval = readArtifact(paths.search_eval);

  const artifacts = {
    snapshot: summarizeArtifact(paths.snapshot, snapshot, summarizeSnapshot),
    audit: summarizeArtifact(paths.audit, audit, summarizeAudit),
    drift: summarizeArtifact(paths.drift, drift, summarizeDrift),
    drift_review: summarizeArtifact(paths.drift_review, driftReview, summarizeDriftReview),
    taxonomy_suggestions: summarizeArtifact(paths.taxonomy_suggestions, taxonomySuggestions, summarizeTaxonomySuggestions),
    tag_inventory: summarizeArtifact(paths.tag_inventory, tagInventory, summarizeTagInventory),
    description_audit: summarizeArtifact(paths.description_audit, descriptionAudit, summarizeDescriptionAudit),
    enrichment_plan: summarizeArtifact(paths.enrichment_plan, enrichmentPlan, summarizeEnrichmentPlan),
    cleanup_plan: summarizeArtifact(paths.cleanup_plan, cleanupPlan, summarizeCleanupPlan),
    cleanup_review: summarizeArtifact(paths.cleanup_review, cleanupReview, summarizeCleanupReview),
    cleanup_impact: summarizeArtifact(paths.cleanup_impact, cleanupImpact, summarizeCleanupImpact),
    cleanup_apply: summarizeArtifact(paths.cleanup_apply, cleanupApply, summarizeApplyPlan),
    proposal: summarizeArtifact(paths.proposal, proposal, summarizeProposalRun),
    prepared_proposal: summarizeArtifact(paths.prepared_proposal, preparedProposal, summarizeProposalRun),
    proposal_manifest: summarizeArtifact(paths.proposal_manifest, proposalManifest, summarizeProposalManifest),
    proposal_execution_plan: summarizeArtifact(paths.proposal_execution_plan, proposalExecutionPlan, summarizeProposalExecutionPlan),
    proposal_quality: summarizeArtifact(paths.proposal_quality, proposalQuality, summarizeProposalQuality),
    review_packet: summarizeArtifact(paths.review_packet, reviewPacket, summarizeReviewPacket),
    apply_plan: summarizeArtifact(paths.apply_plan, applyPlan, summarizeApplyPlan),
    search_index: summarizeArtifact(paths.search_index, searchIndex, summarizeSearchIndex),
    search_eval: summarizeArtifact(paths.search_eval, searchEval, summarizeSearchEval),
  };

  return {
    generated_at: new Date().toISOString(),
    report_dir: reportDir,
    doctor,
    artifacts,
    next_actions: buildNextActions({ artifacts, doctor }),
  };
}

function gateLine(label, value) {
  if (value === undefined || value === null) return `- ${label}: unknown`;
  return `- ${label}: ${value ? 'yes' : 'no'}`;
}

function artifactLine(label, artifact, renderSummary) {
  if (!artifact.present) {
    const suffix = artifact.read_error ? ` (read error: ${artifact.read_error})` : '';
    return [`- ${label}: missing${suffix}`];
  }
  const lines = [`- ${label}: ${artifact.path}`];
  const detail = renderSummary?.(artifact.summary);
  if (detail) lines.push(`  ${detail}`);
  return lines;
}

export function formatWorkflowStatus(status) {
  const lines = [];
  const readiness = status.doctor?.readiness || {};
  const ai = status.doctor?.ai || {};
  const audit = status.artifacts.audit.summary;

  lines.push('Eagle Metadata Workflow Status');
  lines.push(`Generated: ${status.generated_at}`);
  lines.push('');
  lines.push('Readiness');
  lines.push(gateLine('audit from Supabase mirror', readiness.can_audit));
  lines.push(gateLine('local Eagle fallback', readiness.can_use_local_fallback));
  lines.push(gateLine('prepare proposals', readiness.can_prepare_proposals));
  lines.push(gateLine(`execute AI${ai.provider ? ` (${ai.provider}/${ai.model})` : ''}`, readiness.can_execute_ai));
  lines.push(gateLine('publish workflow to Supabase', readiness.can_publish_workflow));
  lines.push(gateLine('apply to Eagle after review', readiness.can_apply_to_eagle));
  if (status.doctor?.eagle?.reachable && status.doctor.eagle.response_shape_ok === false) {
    lines.push(`- Eagle Web API response shape: unexpected (${status.doctor.eagle.base_url || 'unknown'})`);
  }
  lines.push('');
  lines.push('Artifacts');
  lines.push(...artifactLine('Baseline snapshot', status.artifacts.snapshot, item => `${item.row_count} rows, ${item.active_rows} active`));
  lines.push(...artifactLine('Metadata audit', status.artifacts.audit, item => `${item.active_items} active, score ${item.average_score}/100, ${item.untagged_items} untagged, ${item.missing_description_items} missing descriptions`));
  lines.push(...artifactLine('Drift report', status.artifacts.drift, item => `${item.added_count} added, ${item.removed_count} removed, ${item.changed_count} changed, ${item.unchanged_count} unchanged`));
  lines.push(...artifactLine('Drift review', status.artifacts.drift_review, item => `${item.review_item_count} items, ${item.pending_decision_count} pending, ${item.high_risk_count} high risk, ${item.safe_suggestion_count || 0} safe suggestions, ${item.writes_to_eagle || item.writes_to_supabase ? 'writes yes' : 'no writes'}`));
  lines.push(...artifactLine('Taxonomy candidates', status.artifacts.taxonomy_suggestions, item => `${item.normalization} controlled normalizations, ${item.blocked_or_vague} blocked/vague, ${item.split_or_prefixed} split/prefixed, ${item.promote_or_map} promote/map`));
  lines.push(...artifactLine('Tag inventory', status.artifacts.tag_inventory, item => `${item.unique_tag_count} unique tag entries, ${item.total_tag_assignments} assignments, ${item.review_queue_unique_count} review entries, no writes`));
  lines.push(...artifactLine('Description audit', status.artifacts.description_audit, item => `${item.with_description_count} with descriptions, ${item.missing_description_count} missing, ${item.weak_description_count} weak, no writes`));
  lines.push(...artifactLine('Enrichment plan', status.artifacts.enrichment_plan, item => `${item.batch_count} batches, ${item.proposal_batch_count} proposal batches, ${item.search_eval_warning_count} search warnings, no writes`));
  lines.push(...artifactLine('Cleanup plan', status.artifacts.cleanup_plan, item => `${item.item_count} items, ${item.operation_count} operations, ${item.pending_decision_count} pending (${item.low_risk_operation_count} low-risk, ${item.manual_review_operation_count} manual review), suggested preview ${item.suggested_review_only ? 'yes' : 'no'}, dry-run ${item.dry_run ? 'yes' : 'no'}`));
  lines.push(...artifactLine('Cleanup grouped review', status.artifacts.cleanup_review, item => `${item.group_count} groups, ${item.pending_operation_count} pending operations, ${item.destructive_review_count} destructive review, ${item.review_warning_count || 0} review warnings across ${item.broad_change_group_count || 0} broad-change groups, ${item.sample_image_count}/${item.sample_count} sample images, dry-run ${item.dry_run ? 'yes' : 'no'}`));
  lines.push(...artifactLine('Cleanup impact', status.artifacts.cleanup_impact, item => `${item.planned_count} planned, net tag change ${item.net_tag_change}, ${item.warnings_count} warnings (${item.blocker_count} blockers), suggested preview ${item.suggested_review_only ? 'yes' : 'no'}`));
  lines.push(...artifactLine('Cleanup apply plan/log', status.artifacts.cleanup_apply, item => `${item.planned_count} planned, ${item.skipped_count} skipped, suggested preview ${item.suggested_review_only ? 'yes' : 'no'}, dry-run ${item.dry_run ? 'yes' : 'no'}`));
  lines.push(...artifactLine('Proposal run', status.artifacts.proposal, item => `${item.item_count} items, ${item.executed_count} executed, ${item.prepared_count} prepared, status ${item.status || 'unknown'}`));
  if (status.artifacts.prepared_proposal.present && status.artifacts.prepared_proposal.path !== status.artifacts.proposal.path) {
    lines.push(...artifactLine('Prepared proposal run', status.artifacts.prepared_proposal, item => `${item.item_count} items, ${item.executed_count} executed, ${item.prepared_count} prepared, status ${item.status || 'unknown'}`));
  }
  lines.push(...artifactLine('Proposal manifest', status.artifacts.proposal_manifest, item => `${item.item_count} items, ${item.prompt_count} prompts, ${item.image_available_count}/${item.image_requested_count} images available, source ${item.source_proposal_path || 'unknown'}, no writes`));
  lines.push(...artifactLine('Proposal execution plan', status.artifacts.proposal_execution_plan, item => `${item.item_count} items, ready ${item.ready ? 'yes' : 'no'}, ${item.blocker_count} blockers, output ${item.output_path || 'unknown'}, no writes/no calls`));
  lines.push(...artifactLine('Proposal quality', status.artifacts.proposal_quality, item => `${item.ready_for_apply_count} ready, ${item.human_review_count} human review, ${item.error_item_count} error items`));
  lines.push(...artifactLine('Review packet', status.artifacts.review_packet, item => `${item.item_count} items, ${item.edit_count} editable entries, ${item.issue_count} issues`));
  lines.push(...artifactLine('Apply plan/log', status.artifacts.apply_plan, item => `${item.planned_count} planned, ${item.skipped_count} skipped, dry-run ${item.dry_run ? 'yes' : 'no'}`));
  lines.push(...artifactLine('Search index', status.artifacts.search_index, item => `${item.document_count} documents, ${item.with_enriched_tags_count} enriched, ${item.with_safe_tags_count} safe-tagged, ${item.with_review_tags_count} review-tagged, ${item.with_facets_count} faceted, no writes`));
  lines.push(...artifactLine('Search evaluation', status.artifacts.search_eval, item => `${item.query_count} queries, ${item.pass_count} pass, ${item.warning_count} warnings (${item.low_recall_count} low recall, ${item.zero_result_count} zero result), no writes`));

  if (audit?.top_issues?.length) {
    lines.push('');
    lines.push('Top Audit Issues');
    for (const item of audit.top_issues.slice(0, 5)) {
      lines.push(`- ${item.issue}: ${item.count}`);
    }
  }

  if (audit?.top_missing_facets?.length) {
    lines.push('');
    lines.push('Top Missing Facets');
    for (const item of audit.top_missing_facets) {
      lines.push(`- ${item.facet}: ${item.count}`);
    }
  }

  lines.push('');
  lines.push('Next Actions');
  if (!status.next_actions.length) {
    lines.push('- No local next action detected. Re-run doctor and status after any external credential/schema changes.');
  }
  for (const [index, action] of status.next_actions.entries()) {
    const blocked = action.ready ? '' : ` [blocked: ${action.blocked_by.join(', ')}]`;
    lines.push(`${index + 1}. ${action.label}${blocked}`);
    lines.push(`   ${action.command}`);
    lines.push(`   ${action.reason}`);
  }

  return `${lines.join('\n')}\n`;
}
