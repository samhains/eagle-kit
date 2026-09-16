import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
  buildProposalExecutionPlan,
  formatProposalExecutionPlanMarkdown,
  validatePreparedManifest,
} from '../lib/proposal-execution-plan.js';

function sha256(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function preparedRun() {
  return {
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
    status: 'prepared',
    proposals: [
      {
        eagle_id: 'item-1',
        status: 'prepared',
        prompt: '{"item":"one"}',
      },
    ],
  };
}

function manifest({ promptHash = sha256('{"item":"one"}') } = {}) {
  return {
    source_proposal_path: 'reports/eagle-ai-proposal-run-description-gaps-prepared.json',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: false,
    run_status: 'prepared',
    summary: {
      item_count: 1,
      prompt_count: 1,
      image_requested_count: 1,
      image_available_count: 1,
      image_missing_count: 0,
    },
    items: [
      {
        eagle_id: 'item-1',
        prompt_sha256: promptHash,
      },
    ],
  };
}

test('proposal execution plan is dry-run and exposes missing AI key blockers', () => {
  const plan = buildProposalExecutionPlan({
    preparedRun: preparedRun(),
    preparedPath: 'reports/eagle-ai-proposal-run-description-gaps-prepared.json',
    manifest: manifest(),
    manifestPath: 'reports/eagle-proposal-manifest-current.json',
    env: {},
  });

  assert.equal(plan.kind, 'eagle_proposal_execution_plan');
  assert.equal(plan.dry_run, true);
  assert.equal(plan.model_calls_made, false);
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.writes_to_supabase, false);
  assert.equal(plan.summary.prepared_run_valid, true);
  assert.equal(plan.summary.manifest_valid, true);
  assert.equal(plan.ready, false);
  assert.deepEqual(plan.blockers.map(blocker => blocker.id), ['missing_ai_key']);
  assert.match(plan.command, /--from-prepared reports\/eagle-ai-proposal-run-description-gaps-prepared\.json/);
});

test('manifest validation catches prompt hash drift before execution', () => {
  const validation = validatePreparedManifest({
    preparedRun: preparedRun(),
    preparedPath: 'reports/eagle-ai-proposal-run-description-gaps-prepared.json',
    manifest: manifest({ promptHash: sha256('different prompt') }),
    manifestPath: 'reports/eagle-proposal-manifest-current.json',
  });

  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some(error => error.id === 'prompt_hashes_match'));
});

test('proposal execution markdown shows blockers and validation checks', () => {
  const plan = buildProposalExecutionPlan({
    preparedRun: preparedRun(),
    preparedPath: 'reports/eagle-ai-proposal-run-description-gaps-prepared.json',
    manifest: manifest(),
    manifestPath: 'reports/eagle-proposal-manifest-current.json',
    env: {},
  });

  const markdown = formatProposalExecutionPlanMarkdown(plan);

  assert.match(markdown, /# Eagle Proposal Execution Plan/);
  assert.match(markdown, /Missing OPENROUTER_API_KEY/);
  assert.match(markdown, /Prepared Run Validation/);
  assert.match(markdown, /Manifest Validation/);
});
