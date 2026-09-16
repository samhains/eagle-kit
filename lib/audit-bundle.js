import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';

import { writeJson, writeText } from './audit.js';

function artifactEntry(artifact) {
  return {
    path: artifact?.path || '',
    present: artifact?.present === true,
    read_error: artifact?.read_error || null,
    summary: artifact?.summary || null,
  };
}

function gate(label, ready, detail = '') {
  return {
    label,
    ready: ready === true,
    blocked: ready === false,
    unknown: ready !== true && ready !== false,
    detail,
  };
}

function shortArtifactPaths(artifacts) {
  return Object.fromEntries(
    Object.entries(artifacts || {}).map(([name, artifact]) => [name, artifactEntry(artifact)]),
  );
}

function parseArtifactJson(raw) {
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    return null;
  }
}

function artifactIntegrityEntry(artifact) {
  const path = artifact?.path || '';
  if (!artifact?.present || !path) {
    return {
      path,
      present: false,
      read_error: artifact?.read_error || null,
    };
  }
  if (!existsSync(path)) {
    return {
      path,
      present: false,
      read_error: 'missing_file',
    };
  }

  try {
    const bytes = readFileSync(path);
    const stat = statSync(path);
    const parsed = parseArtifactJson(bytes);
    const hash = createHash('sha256').update(bytes).digest('hex');
    return {
      path,
      present: true,
      bytes: bytes.length,
      mtime: stat.mtime.toISOString(),
      sha256: hash,
      sha256_short: hash.slice(0, 12),
      json_parse_ok: parsed !== null,
      kind: parsed?.kind || null,
      generated_at: parsed?.generated_at || null,
      dry_run: parsed?.dry_run ?? null,
      writes_to_eagle: parsed?.writes_to_eagle ?? null,
      writes_to_supabase: parsed?.writes_to_supabase ?? null,
    };
  } catch (error) {
    return {
      path,
      present: false,
      read_error: error?.message || String(error),
    };
  }
}

function buildArtifactIntegrity(artifacts) {
  return Object.fromEntries(
    Object.entries(artifacts || {}).map(([name, artifact]) => [name, artifactIntegrityEntry(artifact)]),
  );
}

function provenanceWarning({ severity = 'warning', code, artifact = '', detail, action = '' }) {
  return { severity, code, artifact, detail, action };
}

function buildArtifactProvenanceWarnings(integrity) {
  const warnings = [];
  const unknownWriteFlags = [];
  const missingGeneratedAt = [];

  for (const [name, artifact] of Object.entries(integrity || {})) {
    if (!artifact.present) {
      if (artifact.path || artifact.read_error) {
        warnings.push(provenanceWarning({
          severity: 'blocker',
          code: 'artifact_missing',
          artifact: name,
          detail: artifact.read_error ? `${artifact.path || name}: ${artifact.read_error}` : `${artifact.path || name} is missing.`,
          action: 'Refresh the workflow status/audit artifacts before trusting this bundle.',
        }));
      }
      continue;
    }

    if (artifact.json_parse_ok === false) {
      warnings.push(provenanceWarning({
        severity: 'warning',
        code: 'artifact_json_unparsed',
        artifact: name,
        detail: `${artifact.path} could not be parsed as JSON for provenance fields.`,
        action: 'Regenerate the artifact so write flags and generated time can be audited.',
      }));
    }

    if (artifact.writes_to_eagle === true || artifact.writes_to_supabase === true) {
      warnings.push(provenanceWarning({
        severity: 'blocker',
        code: 'artifact_claims_write',
        artifact: name,
        detail: `${artifact.path} reports writes_to_eagle=${yesNo(artifact.writes_to_eagle)} and writes_to_supabase=${yesNo(artifact.writes_to_supabase)}.`,
        action: 'Inspect this artifact before using it as no-write evidence.',
      }));
    }

    if (artifact.dry_run === false) {
      warnings.push(provenanceWarning({
        severity: 'warning',
        code: 'artifact_not_dry_run',
        artifact: name,
        detail: `${artifact.path} reports dry_run=no.`,
        action: 'Confirm whether this artifact represents an intentional real write.',
      }));
    }

    if (artifact.writes_to_eagle === null || artifact.writes_to_supabase === null) {
      unknownWriteFlags.push(name);
    }

    if (!artifact.generated_at) {
      missingGeneratedAt.push(name);
    }
  }

  if (unknownWriteFlags.length) {
    warnings.push(provenanceWarning({
      severity: 'warning',
      code: 'artifact_write_flags_unknown',
      detail: `${unknownWriteFlags.length} artifact(s) do not expose both write flags: ${unknownWriteFlags.join(', ')}.`,
      action: 'Prefer refreshed artifacts that include writes_to_eagle and writes_to_supabase before using them as no-write proof.',
    }));
  }

  if (missingGeneratedAt.length) {
    warnings.push(provenanceWarning({
      severity: 'warning',
      code: 'artifact_generated_at_missing',
      detail: `${missingGeneratedAt.length} artifact(s) do not expose generated_at: ${missingGeneratedAt.join(', ')}.`,
      action: 'Regenerate or inspect these artifacts if freshness matters for a review decision.',
    }));
  }

  return warnings;
}

function buildSafetyGates(status) {
  const readiness = status.doctor?.readiness || {};
  const ai = status.doctor?.ai || {};
  const schema = status.doctor?.schema_apply || {};
  const safety = schema.schema_safety || {};
  const schemaSafetyDetail = safety.table_count != null
    ? ` Schema safety: ${safety.ready ? 'ready' : 'needs review'} (${safety.rls_enabled_count || 0}/${safety.table_count || 0} RLS tables, ${safety.security_invoker_view_count || 0}/${safety.view_count || 0} security-invoker views).`
    : '';
  return [
    gate('Baseline audit', readiness.can_audit, readiness.can_audit ? 'Supabase mirror can be audited.' : 'Supabase eagle_items is not ready.'),
    gate('Proposal preparation', readiness.can_prepare_proposals, readiness.can_prepare_proposals ? 'Prompt/proposal artifacts can be prepared locally.' : 'Missing baseline audit/snapshot artifacts.'),
    gate('Live AI execution', readiness.can_execute_ai, readiness.can_execute_ai ? `${ai.provider || 'AI'} is configured.` : `Blocked by missing ${ai.key_env || 'AI provider key'}.`),
    gate('Reviewed Eagle apply', readiness.can_apply_to_eagle, readiness.can_apply_to_eagle ? 'Available only with reviewed proposals, explicit paths, resolved drift, and --apply.' : 'Eagle Web API is not ready; apply must stay dry-run.'),
    gate('Supabase workflow publish', readiness.can_publish_workflow, readiness.can_publish_workflow ? `Workflow tables/views are ready.${schemaSafetyDetail}` : `Blocked by ${schema.db_url_configured === false ? `missing ${schema.db_url_env || 'SUPABASE_DB_URL'}` : 'missing workflow tables/views'}.${schemaSafetyDetail}`),
  ];
}

function buildMilestones(status) {
  const artifacts = status.artifacts || {};
  const audit = artifacts.audit?.summary || {};
  const taxonomy = artifacts.taxonomy_suggestions?.summary || {};
  const driftReview = artifacts.drift_review?.summary || {};
  const proposal = artifacts.proposal?.summary || {};
  const quality = artifacts.proposal_quality?.summary || {};
  const applyPlan = artifacts.apply_plan?.summary || {};
  const searchEval = artifacts.search_eval?.summary || {};
  const cleanupReview = artifacts.cleanup_review?.summary || {};
  const cleanupImpact = artifacts.cleanup_impact?.summary || {};
  return [
    {
      id: 'baseline_preserved',
      label: 'Baseline preserved',
      status: artifacts.snapshot?.present ? 'done' : 'missing',
      detail: artifacts.snapshot?.present ? `${artifacts.snapshot.summary?.row_count || 0} rows captured.` : 'Run audit to write a baseline snapshot.',
    },
    {
      id: 'metadata_audited',
      label: 'Existing metadata audited',
      status: artifacts.audit?.present ? 'done' : 'missing',
      detail: artifacts.audit?.present ? `Score ${audit.average_score || 0}/100; ${audit.untagged_items || 0} untagged; ${audit.missing_description_items || 0} missing descriptions.` : 'Run audit first.',
    },
    {
      id: 'taxonomy_reviewed',
      label: 'Taxonomy candidates reviewed',
      status: artifacts.taxonomy_suggestions?.present && (taxonomy.promote_or_map || 0) === 0 ? 'done' : 'needs_review',
      detail: artifacts.taxonomy_suggestions?.present ? `${taxonomy.promote_or_map || 0} promote/map candidates; ${taxonomy.blocked_or_vague || 0} blocked/vague; ${taxonomy.split_or_prefixed || 0} split/prefixed.` : 'Run taxonomy-suggest.',
    },
    {
      id: 'drift_reviewed',
      label: 'Eagle/Supabase drift reviewed',
      status: artifacts.drift_review?.present && (driftReview.pending_decision_count || 0) === 0 ? 'done' : 'needs_review',
      detail: artifacts.drift_review?.present ? `${driftReview.pending_decision_count || 0} pending drift decisions; ${driftReview.high_risk_count || 0} high risk.` : 'Run drift-review if sync-diff reports drift.',
    },
    {
      id: 'proposal_loop',
      label: 'Proposal/review/apply dry-run loop',
      status: quality.ready_for_apply_count > 0 && applyPlan.dry_run !== false ? 'done' : 'needs_work',
      detail: artifacts.proposal?.present ? `${proposal.item_count || 0} proposal items; ${quality.ready_for_apply_count || 0} ready; ${applyPlan.planned_count || 0} dry-run apply items.` : 'Prepare or import proposal-only metadata.',
    },
    {
      id: 'search_checked',
      label: 'Search quality checked',
      status: artifacts.search_eval?.present && (searchEval.warning_count || 0) === 0 ? 'done' : 'needs_review',
      detail: artifacts.search_eval?.present ? `${searchEval.pass_count || 0}/${searchEval.query_count || 0} search checks pass; ${searchEval.warning_count || 0} warnings.` : 'Run search-index and search-eval.',
    },
    {
      id: 'cleanup_reviewed',
      label: 'Legacy cleanup reviewed',
      status: cleanupImpact.blocker_count > 0 ? 'needs_review' : artifacts.cleanup_impact?.present ? 'reviewed_preview' : 'needs_review',
      detail: artifacts.cleanup_impact?.present ? `${cleanupImpact.warnings_count || 0} impact warnings; ${cleanupImpact.blocker_count || 0} blockers; ${cleanupReview.review_warning_count || 0} in-sheet review warnings across ${cleanupReview.broad_change_group_count || 0} broad-change groups; ${cleanupReview.sample_image_count || 0}/${cleanupReview.sample_count || 0} sample images; suggested preview ${cleanupImpact.suggested_review_only ? 'yes' : 'no'}.` : 'Run cleanup-plan/cleanup-impact before cleanup apply.',
    },
  ];
}

function buildReviewFocus(status) {
  const actions = status.next_actions || [];
  return actions.map(action => ({
    id: action.id,
    label: action.label,
    ready: action.ready,
    blocked_by: action.blocked_by || [],
    command: action.command,
    reason: action.reason,
  }));
}

function checklistItem({ id, requirement, status, evidence, next_step = '' }) {
  return {
    id,
    requirement,
    status,
    evidence,
    next_step,
  };
}

function guardStatus(blockers, fallback = 'verified') {
  return blockers.length ? 'blocked' : fallback;
}

function writeGuard({ id, path, status, evidence, required_gate = '', blockers = [], next_step = '' }) {
  return {
    id,
    path,
    status,
    evidence,
    required_gate,
    blockers,
    next_step,
  };
}

function buildWriteGuardChecks(status) {
  const artifacts = status.artifacts || {};
  const readiness = status.doctor?.readiness || {};
  const schema = status.doctor?.schema_apply || {};
  const applyPlan = artifacts.apply_plan?.summary || {};
  const cleanupPlan = artifacts.cleanup_plan?.summary || {};
  const cleanupReview = artifacts.cleanup_review?.summary || {};
  const cleanupApply = artifacts.cleanup_apply?.summary || {};
  const cleanupImpact = artifacts.cleanup_impact?.summary || {};
  const quality = artifacts.proposal_quality?.summary || {};

  const proposalDryRunOk = artifacts.apply_plan?.present
    && applyPlan.dry_run === true
    && applyPlan.writes_to_eagle === false
    && applyPlan.writes_to_supabase === false;
  const cleanupDryRunOk = artifacts.cleanup_apply?.present
    && cleanupApply.dry_run === true
    && cleanupApply.writes_to_eagle === false
    && cleanupApply.writes_to_supabase === false;

  const proposalRealBlockers = [];
  if (!readiness.can_apply_to_eagle) proposalRealBlockers.push('Eagle Web API V2 is not ready');
  if (!artifacts.proposal_quality?.present || !artifacts.apply_plan?.present) proposalRealBlockers.push('Reviewed proposal quality or apply plan is missing');
  if ((quality.human_review_count || 0) > 0) proposalRealBlockers.push(`${quality.human_review_count} proposal items still need human review`);
  if (!proposalDryRunOk) proposalRealBlockers.push('Latest proposal apply plan is not proven dry-run/no-write');

  const cleanupRealBlockers = [];
  if (!readiness.can_apply_to_eagle) cleanupRealBlockers.push('Eagle Web API V2 is not ready');
  if (!artifacts.cleanup_apply?.present) cleanupRealBlockers.push('Cleanup apply plan is missing');
  if (!cleanupDryRunOk) cleanupRealBlockers.push('Latest cleanup apply plan is not proven dry-run/no-write');
  if (cleanupPlan.suggested_review_only || cleanupApply.suggested_review_only || cleanupImpact.suggested_review_only) {
    cleanupRealBlockers.push('Cleanup plan/apply/impact artifact is suggested-preview only');
  }
  if ((cleanupPlan.pending_decision_count || 0) > 0) cleanupRealBlockers.push(`${cleanupPlan.pending_decision_count} cleanup decisions are still pending`);
  if ((cleanupReview.pending_operation_count || 0) > 0) cleanupRealBlockers.push(`${cleanupReview.pending_operation_count} grouped cleanup operations still need review`);
  if ((cleanupImpact.blocker_count || 0) > 0) cleanupRealBlockers.push(`${cleanupImpact.blocker_count} cleanup impact blockers remain`);

  const publishBlockers = [];
  if (!readiness.can_publish_workflow) {
    publishBlockers.push(schema.db_url_configured === false ? `Missing ${schema.db_url_env || 'SUPABASE_DB_URL'}` : 'Supabase workflow tables/views are not ready');
  }
  if (schema.migration_matches_generated_schema === false) publishBlockers.push('Workflow migration does not match generated schema');
  if (schema.schema_safety?.ready === false) publishBlockers.push('Workflow schema safety check failed');

  return [
    writeGuard({
      id: 'proposal-apply-dry-run',
      path: 'proposal apply',
      status: proposalDryRunOk ? 'verified' : 'missing',
      evidence: proposalDryRunOk ? `${applyPlan.planned_count || 0} planned proposal apply item(s); dry_run=true; writes_to_eagle=false; writes_to_supabase=false.` : 'No current proposal apply plan proves dry-run/no-write state.',
      required_gate: 'Real writes still require explicit --apply and an explicit reviewed proposal path.',
      next_step: proposalDryRunOk ? '' : 'Create a dry-run apply plan from the reviewed proposal run.',
    }),
    writeGuard({
      id: 'proposal-real-apply',
      path: 'proposal apply --apply',
      status: guardStatus(proposalRealBlockers, 'gated'),
      evidence: proposalRealBlockers.length ? proposalRealBlockers.join('; ') : `${quality.ready_for_apply_count || 0} proposal item(s) are ready, but --apply remains a deliberate manual gate.`,
      required_gate: 'Ready Eagle Web API, explicit reviewed proposal path, resolved drift, reviewed safe tags, and --apply.',
      blockers: proposalRealBlockers,
      next_step: proposalRealBlockers.length ? 'Resolve blockers before attempting real proposal apply.' : 'Use the exact reviewed proposal path and --apply only after final review.',
    }),
    writeGuard({
      id: 'cleanup-apply-dry-run',
      path: 'cleanup apply',
      status: cleanupDryRunOk ? 'verified' : 'missing',
      evidence: cleanupDryRunOk ? `${cleanupApply.planned_count || 0} planned cleanup item(s); suggested preview ${cleanupApply.suggested_review_only ? 'yes' : 'no'}; dry_run=true; writes_to_eagle=false; writes_to_supabase=false.` : 'No current cleanup apply plan proves dry-run/no-write state.',
      required_gate: 'Real cleanup writes require a human-reviewed cleanup plan, resolved drift, and --apply.',
      next_step: cleanupDryRunOk ? '' : 'Create a cleanup-apply dry-run from a reviewed cleanup plan.',
    }),
    writeGuard({
      id: 'cleanup-real-apply',
      path: 'cleanup apply --apply',
      status: guardStatus(cleanupRealBlockers, 'gated'),
      evidence: cleanupRealBlockers.length ? cleanupRealBlockers.join('; ') : 'Cleanup apply has no detected blockers, but --apply remains a deliberate manual gate.',
      required_gate: 'Ready Eagle Web API, non-preview cleanup plan, no pending cleanup/drift decisions, reviewed broad changes, and --apply.',
      blockers: cleanupRealBlockers,
      next_step: cleanupRealBlockers.length ? 'Review cleanup warnings/groups and regenerate a human-reviewed cleanup plan before real cleanup apply.' : 'Use --apply only with the reviewed cleanup plan path.',
    }),
    writeGuard({
      id: 'supabase-publish',
      path: 'publish --write',
      status: guardStatus(publishBlockers, 'gated'),
      evidence: publishBlockers.length ? publishBlockers.join('; ') : 'Supabase workflow tables/views are ready, but publish still requires --write.',
      required_gate: 'Workflow migration applied, schema safety passing, service-role/server credentials only, and --write.',
      blockers: publishBlockers,
      next_step: publishBlockers.length ? 'Apply the workflow schema after configuring the database URL.' : 'Use --write only for the intended artifact kind after reviewing dry-run payloads.',
    }),
  ];
}

function buildTrustChecklist(status) {
  const artifacts = status.artifacts || {};
  const readiness = status.doctor?.readiness || {};
  const ai = status.doctor?.ai || {};
  const schema = status.doctor?.schema_apply || {};
  const schemaSafety = schema.schema_safety || {};
  const snapshot = artifacts.snapshot?.summary || {};
  const audit = artifacts.audit?.summary || {};
  const tagInventory = artifacts.tag_inventory?.summary || {};
  const descriptionAudit = artifacts.description_audit?.summary || {};
  const taxonomy = artifacts.taxonomy_suggestions?.summary || {};
  const driftReview = artifacts.drift_review?.summary || {};
  const preparedProposal = artifacts.prepared_proposal?.summary || {};
  const manifest = artifacts.proposal_manifest?.summary || {};
  const executionPlan = artifacts.proposal_execution_plan?.summary || {};
  const quality = artifacts.proposal_quality?.summary || {};
  const applyPlan = artifacts.apply_plan?.summary || {};
  const searchIndex = artifacts.search_index?.summary || {};
  const searchEval = artifacts.search_eval?.summary || {};

  const baselineReady = artifacts.snapshot?.present && artifacts.audit?.present;
  const taxonomyReady = artifacts.taxonomy_suggestions?.present && (taxonomy.promote_or_map || 0) === 0;
  const driftReady = artifacts.drift_review?.present && (driftReview.pending_decision_count || 0) === 0;
  const preparedReady = artifacts.prepared_proposal?.present
    && artifacts.proposal_manifest?.present
    && artifacts.proposal_execution_plan?.present
    && executionPlan.prepared_run_valid
    && executionPlan.manifest_valid
    && executionPlan.model_calls_made === false
    && executionPlan.writes_to_eagle === false
    && executionPlan.writes_to_supabase === false;
  const reviewApplyReady = artifacts.proposal_quality?.present
    && artifacts.apply_plan?.present
    && applyPlan.dry_run === true
    && applyPlan.writes_to_eagle === false
    && applyPlan.writes_to_supabase === false
    && (quality.ready_for_apply_count || 0) > 0;
  const searchReady = artifacts.search_index?.present
    && artifacts.search_eval?.present
    && (searchEval.warning_count || 0) === 0;

  return [
    checklistItem({
      id: 'baseline-preserved',
      requirement: 'Preserve the current Supabase/Eagle metadata baseline before enrichment.',
      status: baselineReady ? 'done' : 'missing',
      evidence: baselineReady ? `${snapshot.row_count || 0} baseline rows and ${audit.active_items || 0} active audited items.` : 'Baseline snapshot or metadata audit is missing.',
      next_step: baselineReady ? '' : 'Run audit/sync before enrichment.',
    }),
    checklistItem({
      id: 'tags-audited',
      requirement: 'Audit existing Eagle-visible tags instead of wiping them.',
      status: artifacts.tag_inventory?.present ? 'done' : 'missing',
      evidence: artifacts.tag_inventory?.present ? `${tagInventory.unique_tag_count || 0} unique tag entries; ${tagInventory.review_queue_assignment_count || 0} assignments in review/normalization queues; no writes.` : 'Tag inventory artifact is missing.',
      next_step: artifacts.tag_inventory?.present ? '' : 'Run tag-inventory.',
    }),
    checklistItem({
      id: 'descriptions-audited',
      requirement: 'Audit existing descriptions and preserve usable annotations.',
      status: artifacts.description_audit?.present ? 'done' : 'missing',
      evidence: artifacts.description_audit?.present ? `${descriptionAudit.usable_description_count || 0} usable, ${descriptionAudit.missing_description_count || 0} missing, ${descriptionAudit.weak_description_count || 0} weak; no writes.` : 'Description audit artifact is missing.',
      next_step: artifacts.description_audit?.present ? '' : 'Run description-audit.',
    }),
    checklistItem({
      id: 'taxonomy-controlled',
      requirement: 'Keep AI metadata faceted and taxonomy-controlled before Eagle-visible tags are applied.',
      status: taxonomyReady ? 'done' : artifacts.taxonomy_suggestions?.present ? 'needs_review' : 'missing',
      evidence: artifacts.taxonomy_suggestions?.present ? `${taxonomy.promote_or_map || 0} promote/map candidates; ${taxonomy.blocked_or_vague || 0} blocked/vague; ${taxonomy.split_or_prefixed || 0} split/prefixed.` : 'Taxonomy candidate report is missing.',
      next_step: taxonomyReady ? '' : 'Review taxonomy candidates before broad enrichment.',
    }),
    checklistItem({
      id: 'drift-reviewed',
      requirement: 'Resolve Eagle/Supabase drift before mirror refresh, model execution, or real apply.',
      status: driftReady ? 'done' : artifacts.drift_review?.present ? 'needs_review' : 'missing',
      evidence: artifacts.drift_review?.present ? `${driftReview.pending_decision_count || 0} pending drift decisions; ${driftReview.high_risk_count || 0} high risk; no writes.` : 'Drift review artifact is missing.',
      next_step: driftReady ? '' : 'Run or edit drift-review until pending decisions are zero.',
    }),
    checklistItem({
      id: 'prepared-ai-audited',
      requirement: 'Prepare OpenRouter/Gemini enrichment as audited proposals before any model call.',
      status: preparedReady ? 'done' : 'needs_review',
      evidence: preparedReady ? `${preparedProposal.item_count || 0} prepared items; manifest has ${manifest.prompt_count || 0} prompts and ${manifest.image_available_count || 0}/${manifest.image_requested_count || 0} images; execution plan is no-call/no-write.` : 'Prepared proposal, manifest, or execution plan is missing or invalid.',
      next_step: preparedReady ? '' : 'Refresh proposal-manifest and proposal-execution-plan.',
    }),
    checklistItem({
      id: 'live-ai-gated',
      requirement: 'Use current image-capable OpenRouter model execution only when credentials are present.',
      status: readiness.can_execute_ai ? 'ready' : 'blocked',
      evidence: readiness.can_execute_ai ? `${ai.provider || 'AI provider'} / ${ai.model || 'model'} is configured.` : `Blocked by missing ${ai.key_env || 'AI provider key'}.`,
      next_step: readiness.can_execute_ai ? '' : `Set ${ai.key_env || 'OPENROUTER_API_KEY'} before running propose --execute.`,
    }),
    checklistItem({
      id: 'reviewed-apply-only',
      requirement: 'Apply only reviewed safe tags, and keep Eagle writes dry-run by default.',
      status: reviewApplyReady && (quality.human_review_count || 0) === 0 ? 'done' : reviewApplyReady ? 'needs_review' : 'missing',
      evidence: reviewApplyReady ? `${quality.ready_for_apply_count || 0} ready items, ${quality.human_review_count || 0} still need human review; dry-run apply plans ${applyPlan.planned_count || 0} items and writes nothing.` : 'Reviewed proposal quality or dry-run apply plan is missing.',
      next_step: reviewApplyReady && (quality.human_review_count || 0) === 0 ? '' : 'Review/edit the latest packet before any real apply.',
    }),
    checklistItem({
      id: 'search-checked',
      requirement: 'Keep the library searchable from baseline tags plus reviewed proposal metadata.',
      status: searchReady ? 'done' : artifacts.search_eval?.present ? 'needs_review' : 'missing',
      evidence: searchReady ? `${searchIndex.document_count || 0} search documents; ${searchIndex.with_enriched_tags_count || 0} enriched; ${searchEval.pass_count || 0}/${searchEval.query_count || 0} search checks pass.` : 'Search index/eval is missing or has warnings.',
      next_step: searchReady ? '' : 'Run search-index and search-eval, then use warnings as enrichment targets.',
    }),
    checklistItem({
      id: 'supabase-schema-safety',
      requirement: 'Keep the Supabase workflow schema safe before apply/publish.',
      status: schema.migration_exists && schema.migration_matches_generated_schema && schemaSafety.ready ? 'done' : schema.migration_exists ? 'needs_review' : 'missing',
      evidence: schemaSafety.table_count != null ? `${schemaSafety.rls_enabled_count || 0}/${schemaSafety.table_count || 0} public tables have RLS; ${schemaSafety.security_invoker_view_count || 0}/${schemaSafety.view_count || 0} views use security_invoker; ${schemaSafety.security_definer_count || 0} security definer blocks; migration matches generated schema ${schema.migration_matches_generated_schema ? 'yes' : 'no'}.` : 'Schema safety summary is missing.',
      next_step: schema.migration_exists && schema.migration_matches_generated_schema && schemaSafety.ready ? '' : 'Review the generated migration before applying it.',
    }),
    checklistItem({
      id: 'supabase-publish-gated',
      requirement: 'Store durable workflow history in Supabase only after the workflow schema is ready.',
      status: readiness.can_publish_workflow ? 'ready' : 'blocked',
      evidence: readiness.can_publish_workflow ? 'Supabase workflow tables/views are ready for publish --write.' : `Blocked by ${schema.db_url_configured === false ? `missing ${schema.db_url_env || 'SUPABASE_DB_URL'}` : 'missing workflow tables/views'}. Schema safety ${schemaSafety.ready ? 'passes' : 'needs review'}.`,
      next_step: readiness.can_publish_workflow ? '' : 'Apply the workflow schema after configuring the database URL.',
    }),
  ];
}

export function buildAuditBundle({ status }) {
  const artifacts = status.artifacts || {};
  const gates = buildSafetyGates(status);
  const milestones = buildMilestones(status);
  const reviewFocus = buildReviewFocus(status);
  const writeGuardChecks = buildWriteGuardChecks(status);
  const trustChecklist = buildTrustChecklist(status);
  const audit = artifacts.audit?.summary || {};
  const tagInventory = artifacts.tag_inventory?.summary || {};
  const descriptionAudit = artifacts.description_audit?.summary || {};
  const enrichmentPlan = artifacts.enrichment_plan?.summary || {};
  const proposalExecutionPlan = artifacts.proposal_execution_plan?.summary || {};
  const searchEval = artifacts.search_eval?.summary || {};
  const searchIndex = artifacts.search_index?.summary || {};
  const cleanupImpact = artifacts.cleanup_impact?.summary || {};
  const cleanupReview = artifacts.cleanup_review?.summary || {};
  const artifactIntegrity = buildArtifactIntegrity(artifacts);
  const artifactWarnings = buildArtifactProvenanceWarnings(artifactIntegrity);

  return {
    kind: 'eagle_audit_bundle',
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    report_dir: status.report_dir || 'reports',
    safety_gates: gates,
    milestones,
    write_guard_checks: writeGuardChecks,
    trust_checklist: trustChecklist,
    review_focus: reviewFocus,
    key_metrics: {
      active_items: audit.active_items || 0,
      average_score: audit.average_score || 0,
      untagged_items: audit.untagged_items || 0,
      missing_description_items: audit.missing_description_items || 0,
      missing_core_facets: audit.missing_core_facets || 0,
      tag_inventory_unique_tags: tagInventory.unique_tag_count || 0,
      tag_inventory_review_entries: tagInventory.review_queue_unique_count || 0,
      tag_inventory_review_assignments: tagInventory.review_queue_assignment_count || 0,
      description_missing_items: descriptionAudit.missing_description_count || 0,
      description_weak_items: descriptionAudit.weak_description_count || 0,
      description_usable_items: descriptionAudit.usable_description_count || 0,
      enrichment_batch_count: enrichmentPlan.batch_count || 0,
      enrichment_proposal_batch_count: enrichmentPlan.proposal_batch_count || 0,
      proposal_execution_ready: proposalExecutionPlan.ready === true,
      proposal_execution_blockers: proposalExecutionPlan.blocker_count || 0,
      search_documents: searchIndex.document_count || 0,
      search_enriched_items: searchIndex.with_enriched_tags_count || 0,
      search_review_tagged_items: searchIndex.with_review_tags_count || 0,
      search_eval_pass_count: searchEval.pass_count || 0,
      search_eval_warning_count: searchEval.warning_count || 0,
      cleanup_impact_warnings: cleanupImpact.warnings_count || 0,
      cleanup_impact_blockers: cleanupImpact.blocker_count || 0,
      cleanup_review_warnings: cleanupReview.review_warning_count || 0,
      cleanup_review_broad_change_groups: cleanupReview.broad_change_group_count || 0,
      write_guard_blocker_count: writeGuardChecks.reduce((sum, item) => sum + (item.blockers || []).length, 0),
      write_guard_blocked_paths: writeGuardChecks.filter(item => item.status === 'blocked').length,
      artifact_provenance_warning_count: artifactWarnings.filter(item => item.severity !== 'blocker').length,
      artifact_provenance_blocker_count: artifactWarnings.filter(item => item.severity === 'blocker').length,
    },
    artifact_map: shortArtifactPaths(artifacts),
    artifact_integrity: artifactIntegrity,
    artifact_provenance_warnings: artifactWarnings,
    source_status_generated_at: status.generated_at || null,
  };
}

function yesNo(value) {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return 'unknown';
}

function statusLabel(value) {
  return String(value || 'unknown').replace(/_/g, ' ');
}

function cell(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

export function formatAuditBundle(bundle) {
  const lines = [];
  const metrics = bundle.key_metrics || {};

  lines.push('# Eagle Metadata Audit Bundle');
  lines.push('');
  lines.push(`Generated: ${bundle.generated_at}`);
  lines.push(`Dry run: ${yesNo(bundle.dry_run)}`);
  lines.push(`Writes to Eagle: ${yesNo(bundle.writes_to_eagle)}`);
  lines.push(`Writes to Supabase: ${yesNo(bundle.writes_to_supabase)}`);
  lines.push('');
  lines.push('## Current Metrics');
  lines.push('');
  lines.push(`- Active items: ${metrics.active_items}`);
  lines.push(`- Average metadata score: ${metrics.average_score}/100`);
  lines.push(`- Untagged items: ${metrics.untagged_items}`);
  lines.push(`- Missing descriptions: ${metrics.missing_description_items}`);
  lines.push(`- Missing core facets: ${metrics.missing_core_facets}`);
  lines.push(`- Existing tag inventory: ${metrics.tag_inventory_unique_tags} unique entries; ${metrics.tag_inventory_review_entries} review entries (${metrics.tag_inventory_review_assignments} assignments)`);
  lines.push(`- Description audit: ${metrics.description_missing_items} missing; ${metrics.description_weak_items} weak; ${metrics.description_usable_items} usable`);
  lines.push(`- Enrichment plan: ${metrics.enrichment_batch_count} batches; ${metrics.enrichment_proposal_batch_count} proposal batches`);
  lines.push(`- Proposal execution plan: ready ${yesNo(metrics.proposal_execution_ready)}; ${metrics.proposal_execution_blockers} blockers`);
  lines.push(`- Search documents: ${metrics.search_documents}`);
  lines.push(`- Reviewed enriched items: ${metrics.search_enriched_items}`);
  lines.push(`- Review-tagged search items: ${metrics.search_review_tagged_items}`);
  lines.push(`- Search eval: ${metrics.search_eval_pass_count} pass, ${metrics.search_eval_warning_count} warnings`);
  lines.push(`- Cleanup impact: ${metrics.cleanup_impact_warnings} warnings, ${metrics.cleanup_impact_blockers} blockers`);
  lines.push(`- Cleanup grouped review: ${metrics.cleanup_review_warnings || 0} in-sheet warnings across ${metrics.cleanup_review_broad_change_groups || 0} broad-change groups`);
  lines.push(`- Write guards: ${metrics.write_guard_blocker_count || 0} blockers across ${metrics.write_guard_blocked_paths || 0} blocked paths`);
  lines.push(`- Artifact provenance: ${metrics.artifact_provenance_warning_count || 0} warnings, ${metrics.artifact_provenance_blocker_count || 0} blockers`);
  lines.push('');
  lines.push('## Safety Gates');
  lines.push('');
  lines.push('| Gate | Ready | Detail |');
  lines.push('| --- | --- | --- |');
  for (const gate of bundle.safety_gates || []) {
    lines.push(`| ${gate.label} | ${gate.unknown ? 'unknown' : gate.ready ? 'yes' : 'no'} | ${gate.detail || ''} |`);
  }
  lines.push('');
  lines.push('## Milestones');
  lines.push('');
  for (const milestone of bundle.milestones || []) {
    lines.push(`- ${milestone.label}: ${statusLabel(milestone.status)}. ${milestone.detail || ''}`.trim());
  }
  lines.push('');
  lines.push('## Write Guard Checks');
  lines.push('');
  lines.push('| Write Path | Status | Evidence | Required Gate | Next Step |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const item of bundle.write_guard_checks || []) {
    lines.push(`| ${cell(item.path)} | ${statusLabel(item.status)} | ${cell(item.evidence || '')} | ${cell(item.required_gate || '')} | ${cell(item.next_step || '')} |`);
  }
  lines.push('');
  lines.push('## Trust Checklist');
  lines.push('');
  lines.push('| Requirement | Status | Evidence | Next Step |');
  lines.push('| --- | --- | --- | --- |');
  for (const item of bundle.trust_checklist || []) {
    lines.push(`| ${item.requirement} | ${statusLabel(item.status)} | ${item.evidence || ''} | ${item.next_step || ''} |`);
  }
  lines.push('');
  lines.push('## Review Focus');
  lines.push('');
  if (!(bundle.review_focus || []).length) {
    lines.push('- No local next action detected. Re-run status after credential/schema changes.');
  } else {
    for (const [index, action] of bundle.review_focus.entries()) {
      const blocked = action.ready ? '' : ` [blocked: ${(action.blocked_by || []).join(', ')}]`;
      lines.push(`${index + 1}. ${action.label}${blocked}`);
      lines.push(`   ${action.command}`);
      lines.push(`   ${action.reason}`);
    }
  }
  lines.push('');
  lines.push('## Artifact Map');
  lines.push('');
  for (const [name, artifact] of Object.entries(bundle.artifact_map || {})) {
    if (!artifact.present) continue;
    lines.push(`- ${name}: ${artifact.path}`);
  }
  lines.push('');
  lines.push('## Artifact Provenance Warnings');
  lines.push('');
  const provenanceWarnings = bundle.artifact_provenance_warnings || [];
  if (!provenanceWarnings.length) {
    lines.push('- No artifact provenance warnings.');
  } else {
    lines.push('| Severity | Code | Artifact | Detail | Action |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const warning of provenanceWarnings) {
      lines.push(`| ${cell(warning.severity)} | ${cell(warning.code)} | ${cell(warning.artifact || '')} | ${cell(warning.detail)} | ${cell(warning.action)} |`);
    }
  }
  lines.push('');
  lines.push('## Artifact Integrity');
  lines.push('');
  lines.push('| Artifact | Generated | Bytes | Writes | SHA-256 |');
  lines.push('| --- | --- | ---: | --- | --- |');
  for (const [name, artifact] of Object.entries(bundle.artifact_integrity || {})) {
    if (!artifact.present) continue;
    const writes = `Eagle ${yesNo(artifact.writes_to_eagle)} / Supabase ${yesNo(artifact.writes_to_supabase)}`;
    lines.push(`| ${cell(name)} | ${cell(artifact.generated_at || artifact.mtime || '')} | ${artifact.bytes || 0} | ${cell(writes)} | \`${artifact.sha256_short || ''}\` |`);
  }
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('- This bundle is read-only and writes nothing to Eagle or Supabase.');
  lines.push('- Use it as the first audit page before reviewing cleanup, proposals, search quality, or publish blockers.');
  return `${lines.join('\n')}\n`;
}

export function writeAuditBundle({ bundle, out, markdownOut }) {
  writeJson(out, bundle);
  writeText(markdownOut, formatAuditBundle(bundle));
}
