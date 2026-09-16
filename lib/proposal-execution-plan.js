import { createHash } from 'node:crypto';
import { basename } from 'node:path';

import { writeJson, writeText } from './audit.js';

function sha256(value) {
  return createHash('sha256').update(String(value || '')).digest('hex');
}

function sameArtifactPath(left, right) {
  if (!left || !right) return false;
  return left === right || basename(left) === basename(right);
}

function addCheck(checks, id, label, ok, detail = '') {
  checks.push({ id, label, ok: ok === true, detail });
}

export function validatePreparedRun({
  preparedRun = null,
  preparedPath = '',
} = {}) {
  const checks = [];
  const errors = [];

  function fail(id, label, detail) {
    addCheck(checks, id, label, false, detail);
    errors.push({ id, message: detail });
  }

  if (!preparedRun) {
    fail('prepared_run_present', 'Prepared run is present', `Missing prepared proposal run ${preparedPath || ''}`.trim());
    return { ok: false, checks, errors };
  }
  addCheck(checks, 'prepared_run_present', 'Prepared run is present', true, preparedPath || 'provided run');

  const proposals = Array.isArray(preparedRun.proposals) ? preparedRun.proposals : [];
  if (preparedRun.status !== 'prepared') {
    fail('prepared_run_status', 'Prepared run status is prepared', `Prepared run ${preparedPath || ''} has status ${preparedRun.status || 'unknown'}, not prepared.`);
  } else {
    addCheck(checks, 'prepared_run_status', 'Prepared run status is prepared', true, 'status=prepared');
  }

  if (!proposals.length) {
    fail('prepared_run_items', 'Prepared run has items', `Prepared run ${preparedPath || ''} has no proposal items.`);
  } else {
    addCheck(checks, 'prepared_run_items', 'Prepared run has items', true, `${proposals.length} items`);
  }

  const payloadCount = proposals.filter(entry => entry.proposal).length;
  if (payloadCount > 0) {
    fail('prepared_run_no_payloads', 'Prepared run has no proposal payloads', `Prepared run ${preparedPath || ''} already has ${payloadCount} normalized proposal payloads.`);
  } else {
    addCheck(checks, 'prepared_run_no_payloads', 'Prepared run has no proposal payloads', true, 'proposal payloads=0');
  }

  const missingPromptCount = proposals.filter(entry => !entry.prompt).length;
  if (missingPromptCount > 0) {
    fail('prepared_run_prompts', 'Prepared run has prompts', `Prepared run ${preparedPath || ''} has ${missingPromptCount} items without prompts.`);
  } else if (proposals.length) {
    addCheck(checks, 'prepared_run_prompts', 'Prepared run has prompts', true, `${proposals.length} prompts`);
  }

  return { ok: errors.length === 0, checks, errors };
}

export function executedProposalPath(preparedPath) {
  const path = String(preparedPath || '');
  if (!path) return 'reports/eagle-ai-proposal-run-executed.json';
  if (/-prepared\.json$/.test(path)) return path.replace(/-prepared\.json$/, '-executed.json');
  return path.replace(/\.json$/, '-executed.json');
}

export function validatePreparedManifest({
  manifest = null,
  manifestPath = '',
  preparedRun = null,
  preparedPath = '',
} = {}) {
  const checks = [];
  const errors = [];
  const proposals = Array.isArray(preparedRun?.proposals) ? preparedRun.proposals : [];
  const items = Array.isArray(manifest?.items) ? manifest.items : [];
  const summary = manifest?.summary || {};

  function fail(id, label, detail) {
    addCheck(checks, id, label, false, detail);
    errors.push({ id, message: detail });
  }

  if (!manifest) {
    fail('manifest_present', 'Manifest is present', 'Missing proposal manifest for prepared run.');
    return { ok: false, checks, errors };
  }
  addCheck(checks, 'manifest_present', 'Manifest is present', true, manifestPath || 'provided manifest');

  const sourceMatches = sameArtifactPath(manifest.source_proposal_path, preparedPath);
  if (!sourceMatches) {
    fail('manifest_source_matches', 'Manifest source matches prepared run', `Manifest ${manifestPath} does not match prepared run ${preparedPath}.`);
  } else {
    addCheck(checks, 'manifest_source_matches', 'Manifest source matches prepared run', true, manifest.source_proposal_path || '');
  }

  const noWrite = !(manifest.writes_to_eagle || manifest.writes_to_supabase || manifest.dry_run === false);
  if (!noWrite) {
    fail('manifest_no_write', 'Manifest is no-write', `Manifest ${manifestPath} is not a no-write manifest.`);
  } else {
    addCheck(checks, 'manifest_no_write', 'Manifest is no-write', true, 'writes_to_eagle=false, writes_to_supabase=false');
  }

  if (manifest.model_calls_made) {
    fail('manifest_prepared_only', 'Manifest is prepared-only', `Manifest ${manifestPath} records model calls; use a prepared-only manifest before --from-prepared execution.`);
  } else if (manifest.run_status !== 'prepared') {
    fail('manifest_prepared_only', 'Manifest is prepared-only', `Manifest ${manifestPath} does not describe a prepared proposal run.`);
  } else {
    addCheck(checks, 'manifest_prepared_only', 'Manifest is prepared-only', true, 'run_status=prepared');
  }

  const countsMatch = summary.item_count === proposals.length && summary.prompt_count === proposals.length;
  if (!countsMatch) {
    fail('item_prompt_counts_match', 'Item and prompt counts match', `Manifest ${manifestPath} item/prompt counts do not match prepared run ${preparedPath}.`);
  } else {
    addCheck(checks, 'item_prompt_counts_match', 'Item and prompt counts match', true, `${proposals.length} items`);
  }

  if ((summary.image_missing_count || 0) > 0) {
    fail('images_available', 'Requested images are available', `Manifest ${manifestPath} has ${summary.image_missing_count} missing/unusable requested images.`);
  } else {
    addCheck(checks, 'images_available', 'Requested images are available', true, `${summary.image_available_count || 0}/${summary.image_requested_count || 0} images`);
  }

  if (items.length !== proposals.length) {
    fail('item_order_matches', 'Item order matches', `Manifest ${manifestPath} item list does not match prepared run ${preparedPath}.`);
  } else {
    let orderOk = true;
    let hashesOk = true;
    for (let index = 0; index < proposals.length; index += 1) {
      const proposal = proposals[index];
      const item = items[index] || {};
      if (item.eagle_id !== proposal.eagle_id) orderOk = false;
      if (item.prompt_sha256 && item.prompt_sha256 !== sha256(proposal.prompt || '')) hashesOk = false;
    }
    if (!orderOk) {
      fail('item_order_matches', 'Item order matches', `Manifest ${manifestPath} item order does not match prepared run ${preparedPath}.`);
    } else {
      addCheck(checks, 'item_order_matches', 'Item order matches', true, `${proposals.length} item ids`);
    }
    if (!hashesOk) {
      fail('prompt_hashes_match', 'Prompt hashes match', `Manifest ${manifestPath} prompt hashes do not match the prepared run.`);
    } else {
      addCheck(checks, 'prompt_hashes_match', 'Prompt hashes match', true, 'manifest prompt SHA-256 values match');
    }
  }

  return { ok: errors.length === 0, checks, errors };
}

export function assertPreparedManifest(args = {}) {
  const validation = validatePreparedManifest(args);
  if (!validation.ok) throw new Error(validation.errors[0]?.message || 'Prepared manifest validation failed.');
  return validation;
}

function keyEnvForProvider(provider) {
  return provider === 'gemini' ? 'GEMINI_API_KEY' : 'OPENROUTER_API_KEY';
}

export function buildProposalExecutionPlan({
  preparedRun = null,
  preparedPath = '',
  manifest = null,
  manifestPath = '',
  outputPath = '',
  env = process.env,
  pendingDriftDecisionCount = 0,
  extraBlockers = [],
  allowUnmanifested = false,
} = {}) {
  const provider = preparedRun?.provider || 'openrouter';
  const model = preparedRun?.model || null;
  const keyEnv = keyEnvForProvider(provider);
  const preparedRunValidation = validatePreparedRun({ preparedRun, preparedPath });
  const manifestValidation = allowUnmanifested
    ? {
      ok: true,
      checks: [{ id: 'manifest_validation_bypassed', label: 'Manifest validation bypassed', ok: true, detail: '--allow-unmanifested' }],
      errors: [],
    }
    : validatePreparedManifest({ manifest, manifestPath, preparedRun, preparedPath });
  const blockers = [
    ...preparedRunValidation.errors,
    ...manifestValidation.errors,
    ...extraBlockers,
  ].map(error => ({
    id: error.id,
    message: error.message,
  }));
  if (!env[keyEnv]) blockers.push({ id: 'missing_ai_key', message: `Missing ${keyEnv}` });
  if (pendingDriftDecisionCount > 0) {
    blockers.push({ id: 'pending_drift', message: `${pendingDriftDecisionCount} pending drift review decisions` });
  }

  const command = [
    'node bin/eagle-kit.js propose --execute',
    `--from-prepared ${preparedPath}`,
    manifestPath ? `--manifest ${manifestPath}` : '',
    `--out ${outputPath || executedProposalPath(preparedPath)}`,
    allowUnmanifested ? '--allow-unmanifested' : '',
  ].filter(Boolean).join(' ');

  return {
    kind: 'eagle_proposal_execution_plan',
    generated_at: new Date().toISOString(),
    dry_run: true,
    model_calls_made: false,
    writes_to_eagle: false,
    writes_to_supabase: false,
    prepared_run_path: preparedPath,
    manifest_path: manifestPath || null,
    output_path: outputPath || executedProposalPath(preparedPath),
    provider,
    model,
    key_env: keyEnv,
    ready: blockers.length === 0,
    blockers,
    command,
    summary: {
      item_count: preparedRun?.proposals?.length || 0,
      prepared_run_valid: preparedRunValidation.ok,
      manifest_valid: manifestValidation.ok,
      pending_drift_decision_count: pendingDriftDecisionCount,
      missing_key: !env[keyEnv],
    },
    prepared_run_validation: preparedRunValidation,
    manifest_validation: manifestValidation,
    notes: [
      'This plan is read-only and makes no model calls.',
      'Execution should use --from-prepared so audited prompts, item IDs, and image paths are preserved.',
      'Manifest validation is required by default; --allow-unmanifested is an explicit bypass.',
    ],
  };
}

function yesNo(value) {
  return value ? 'yes' : 'no';
}

export function formatProposalExecutionPlanMarkdown(plan) {
  const lines = [];
  lines.push('# Eagle Proposal Execution Plan');
  lines.push('');
  lines.push(`Generated: ${plan.generated_at}`);
  lines.push(`Ready: ${yesNo(plan.ready)}`);
  lines.push(`Dry run: ${yesNo(plan.dry_run)}`);
  lines.push(`Model calls made: ${yesNo(plan.model_calls_made)}`);
  lines.push(`Writes to Eagle: ${yesNo(plan.writes_to_eagle)}`);
  lines.push(`Writes to Supabase: ${yesNo(plan.writes_to_supabase)}`);
  lines.push('');
  lines.push('## Source');
  lines.push('');
  lines.push(`- Prepared run: ${plan.prepared_run_path || 'none'}`);
  lines.push(`- Manifest: ${plan.manifest_path || 'none'}`);
  lines.push(`- Output path: ${plan.output_path || 'none'}`);
  lines.push(`- Provider/model: ${plan.provider || 'unknown'} / ${plan.model || 'unknown'}`);
  lines.push('');
  lines.push('## Command');
  lines.push('');
  lines.push('```sh');
  lines.push(plan.command);
  lines.push('```');
  lines.push('');
  lines.push('## Blockers');
  lines.push('');
  if (!plan.blockers.length) {
    lines.push('- None.');
  } else {
    for (const blocker of plan.blockers) lines.push(`- ${blocker.message}`);
  }
  lines.push('');
  lines.push('## Prepared Run Validation');
  lines.push('');
  lines.push('| Check | OK | Detail |');
  lines.push('| --- | --- | --- |');
  for (const check of plan.prepared_run_validation?.checks || []) {
    lines.push(`| ${check.label} | ${yesNo(check.ok)} | ${String(check.detail || '').replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  lines.push('## Manifest Validation');
  lines.push('');
  lines.push('| Check | OK | Detail |');
  lines.push('| --- | --- | --- |');
  for (const check of plan.manifest_validation.checks || []) {
    lines.push(`| ${check.label} | ${yesNo(check.ok)} | ${String(check.detail || '').replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  for (const note of plan.notes || []) lines.push(`- ${note}`);
  return `${lines.join('\n')}\n`;
}

export function writeProposalExecutionPlan({ plan, out, markdownOut }) {
  if (out) writeJson(out, plan);
  if (markdownOut) writeText(markdownOut, formatProposalExecutionPlanMarkdown(plan));
}
