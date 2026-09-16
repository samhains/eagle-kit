import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { main } from '../bin/eagle-kit.js';

function writeProposalRun(root, name = 'eagle-ai-proposal-run-latest.json') {
  const reports = join(root, 'reports');
  const metadata = join(root, 'metadata');
  mkdirSync(reports, { recursive: true });
  mkdirSync(metadata, { recursive: true });
  writeFileSync(join(metadata, 'taxonomy.json'), JSON.stringify({
    slug: 'default',
    version: 'test',
    facets: {
      medium: { values: { render: [] } },
    },
  }));
  const proposalPath = join(reports, name);
  writeFileSync(proposalPath, JSON.stringify({
    provider: 'codex-manual',
    model: 'codex-visual-review',
    status: 'completed',
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          current_tags: ['interior'],
          proposed_tags: ['interior', 'render', 'specific source'],
          safe_auto_tags: ['render'],
          review_tags: ['specific source'],
          blocked_tags: [],
          facets: { medium: ['render'] },
          confidence: 0.95,
          review_needed: false,
        },
      },
    ],
  }));
  return proposalPath;
}

async function withTempCwd(fn) {
  const root = mkdtempSync(join(tmpdir(), 'eagle-kit-cli-'));
  const original = process.cwd();
  process.chdir(root);
  try {
    return await fn(root);
  } finally {
    process.chdir(original);
  }
}

async function runCli(argv) {
  const logs = [];
  const errors = [];
  const exits = [];
  const code = await main({
    argv,
    log: message => logs.push(String(message)),
    logError: message => errors.push(String(message)),
    exit: code => exits.push(code),
  });
  return { code, logs, errors, exits };
}

test('dry-run apply can use latest proposal run but real apply requires explicit proposals', async () => {
  await withTempCwd(async root => {
    writeProposalRun(root);
    const out = join(root, 'apply-plan.json');

    const dryRun = await runCli(['apply', '--out', out]);

    assert.equal(dryRun.code, 0);
    assert.ok(dryRun.logs.some(line => line.includes('Using proposal run: reports/eagle-ai-proposal-run-latest.json')));
    assert.equal(existsSync(out), true);
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.summary.planned_count, 1);
    assert.deepEqual(plan.planned[0].applied_tags, ['render']);
    assert.deepEqual(plan.planned[0].skipped_tags, ['specific source']);

    const realApply = await runCli(['apply', '--apply']);

    assert.equal(realApply.code, 1);
    assert.deepEqual(realApply.exits, [1]);
    assert.ok(realApply.errors.some(line => line.includes('Pass --proposals path when using --apply')));
  });
});

test('dry-run proposal publish can use latest proposal run but write requires explicit proposals', async () => {
  await withTempCwd(async root => {
    writeProposalRun(root);
    const out = join(root, 'publish-proposals.json');

    const dryRun = await runCli(['publish', '--kind', 'proposals', '--out', out]);

    assert.equal(dryRun.code, 0);
    assert.equal(existsSync(out), true);
    const payload = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(payload.kind, 'proposals');
    assert.equal(payload.rows.eagle_ai_proposals.length, 1);
    assert.equal(payload.rows.eagle_ai_proposal_tags[0].tag, 'render');

    const write = await runCli(['publish', '--kind', 'proposals', '--write']);

    assert.equal(write.code, 1);
    assert.deepEqual(write.exits, [1]);
    assert.ok(write.errors.some(line => line.includes('Pass --proposals path when using --write')));
  });
});

test('search-index writes a no-write searchable artifact from latest reports', async () => {
  await withTempCwd(async root => {
    writeProposalRun(root);
    const reports = join(root, 'reports');
    writeFileSync(join(reports, 'eagle-baseline-snapshot-latest.json'), JSON.stringify({
      row_count: 1,
      rows: [
        {
          eagle_id: 'item-1',
          name: 'Rendered interior',
          tags: ['interior'],
          ext: 'jpg',
          is_deleted: false,
        },
      ],
    }));
    const out = join(root, 'search-index.json');
    const markdownOut = join(root, 'search-index.md');

    const result = await runCli(['search-index', '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(report.kind, 'eagle_search_index');
    assert.equal(report.writes_to_eagle, false);
    assert.equal(report.writes_to_supabase, false);
    assert.equal(report.summary.document_count, 1);
    assert.equal(report.summary.with_safe_tags_count, 1);
    assert.ok(result.logs.some(line => line.includes('No Eagle or Supabase metadata was changed.')));
  });
});

test('search-eval writes advisory query-suite results from the latest search index', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    const metadata = join(root, 'metadata');
    mkdirSync(reports, { recursive: true });
    mkdirSync(metadata, { recursive: true });
    writeFileSync(join(reports, 'eagle-search-index-current.json'), JSON.stringify({
      kind: 'eagle_search_index',
      source_artifacts: { snapshot: 'reports/snapshot.json' },
      documents: [
        {
          eagle_id: 'item-1',
          name: 'Warm corridor',
          eagle_tags: ['warm lighting'],
          safe_tags: [],
          review_tags: [],
          enriched_tags: [],
          facets: { lighting: ['warm lighting'] },
          descriptions: [],
          folders: [],
          annotation: '',
          search_text: 'warm corridor warm lighting lighting warm lighting',
        },
      ],
    }));
    const suite = join(metadata, 'search-eval-queries.json');
    writeFileSync(suite, JSON.stringify({
      version: 'test',
      queries: [
        { id: 'warm', query: 'warm lighting', facets: ['lighting:warm lighting'], minimum_results: 1 },
        { id: 'missing', query: 'cyber reality', minimum_results: 1 },
      ],
    }));
    const out = join(root, 'search-eval.json');
    const markdownOut = join(root, 'search-eval.md');

    const result = await runCli(['search-eval', '--suite', suite, '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(report.kind, 'eagle_search_evaluation');
    assert.equal(report.summary.query_count, 2);
    assert.equal(report.summary.pass_count, 1);
    assert.equal(report.summary.warning_count, 1);
    assert.ok(result.logs.some(line => line.includes('No Eagle or Supabase metadata was changed.')));
  });
});

test('audit-bundle writes a no-write audit front page from latest reports', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-baseline-snapshot-current.json'), JSON.stringify({
      row_count: 1,
      rows: [{ eagle_id: 'item-1', is_deleted: false }],
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-current.json'), JSON.stringify({
      summary: {
        active_items: 1,
        average_score: 72,
        untagged_items: 0,
        missing_description_items: 1,
        issue_counts: { missing_core_facets: 1 },
      },
    }));
    writeFileSync(join(reports, 'eagle-search-index-current.json'), JSON.stringify({
      summary: { document_count: 1, with_enriched_tags_count: 0, with_review_tags_count: 0 },
      writes_to_eagle: false,
      writes_to_supabase: false,
    }));
    writeFileSync(join(reports, 'eagle-search-eval-current.json'), JSON.stringify({
      summary: { query_count: 1, pass_count: 1, warning_count: 0 },
      writes_to_eagle: false,
      writes_to_supabase: false,
    }));
    const out = join(root, 'audit-bundle.json');
    const markdownOut = join(root, 'audit-bundle.md');

    const result = await runCli(['audit-bundle', '--no-doctor', '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const bundle = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(bundle.kind, 'eagle_audit_bundle');
    assert.equal(bundle.writes_to_eagle, false);
    assert.equal(bundle.writes_to_supabase, false);
    assert.equal(bundle.key_metrics.active_items, 1);
    assert.ok(result.logs.some(line => line.includes('No Eagle or Supabase metadata was changed.')));
  });
});

test('proposal-manifest writes a no-write prompt and image audit from latest proposal run', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-ai-proposal-run-prepared.json'), JSON.stringify({
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      prompt_version: 'eagle-metadata-v1',
      taxonomy_version: 'test',
      status: 'prepared',
      proposals: [
        {
          eagle_id: 'item-1',
          name: 'Warm corridor',
          audit_score: 42,
          audit_issues: ['missing_core_facets'],
          image_path: '',
          has_image: false,
          prompt: JSON.stringify({
            current_item: {
              eagle_id: 'item-1',
              name: 'Warm corridor',
              current_tags: ['interior'],
              folders: ['References'],
              audit_score: 42,
              audit_issues: ['missing_core_facets'],
              missing_facets: ['composition'],
            },
          }),
          request: {
            provider: 'openrouter',
            model: 'google/gemini-3.5-flash',
            prompt_version: 'eagle-metadata-v1',
            image_mode: 'metadata-only',
            max_image_bytes: 4000000,
          },
          status: 'prepared',
        },
      ],
    }));
    const out = join(root, 'proposal-manifest.json');
    const markdownOut = join(root, 'proposal-manifest.md');

    const result = await runCli(['proposal-manifest', '--out', out, '--markdown-out', markdownOut, '--include-image-previews', '--prompt-preview-chars', '80']);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const manifest = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(manifest.kind, 'eagle_proposal_manifest');
    assert.equal(manifest.writes_to_eagle, false);
    assert.equal(manifest.writes_to_supabase, false);
    assert.equal(manifest.model_calls_made, false);
    assert.equal(manifest.summary.item_count, 1);
    assert.equal(manifest.summary.prompt_count, 1);
    assert.equal(manifest.summary.missing_facet_counts.composition, 1);
    assert.equal(manifest.options.include_image_previews, true);
    assert.match(readFileSync(markdownOut, 'utf8'), /Pre-Execution Review Sheet/);
    assert.ok(result.logs.some(line => line.includes('No AI calls were made')));
  });
});

test('proposal-execution-plan writes a no-call readiness report for a prepared batch', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
    writeFileSync(prepared, JSON.stringify({
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      status: 'prepared',
      proposals: [{
        eagle_id: 'item-1',
        status: 'prepared',
        prompt: '{}',
      }],
    }));
    const manifest = join(reports, 'eagle-proposal-manifest-current.json');
    writeFileSync(manifest, JSON.stringify({
      source_proposal_path: prepared,
      dry_run: true,
      writes_to_eagle: false,
      writes_to_supabase: false,
      model_calls_made: false,
      run_status: 'prepared',
      summary: {
        item_count: 1,
        prompt_count: 1,
        image_requested_count: 0,
        image_available_count: 0,
        image_missing_count: 0,
      },
      items: [{ eagle_id: 'item-1' }],
    }));
    const out = join(root, 'proposal-execution-plan.json');
    const markdownOut = join(root, 'proposal-execution-plan.md');

    const result = await runCli([
      'proposal-execution-plan',
      '--from-prepared', prepared,
      '--manifest', manifest,
      '--out', out,
      '--markdown-out', markdownOut,
    ]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.kind, 'eagle_proposal_execution_plan');
    assert.equal(plan.model_calls_made, false);
    assert.equal(plan.writes_to_eagle, false);
    assert.equal(plan.writes_to_supabase, false);
    assert.equal(plan.summary.prepared_run_valid, true);
    assert.equal(plan.summary.manifest_valid, true);
    assert.equal(plan.blockers.some(blocker => blocker.id === 'missing_ai_key'), true);
    assert.ok(result.logs.some(line => line.includes('No AI calls were made')));
  });
});

test('proposal-execution-plan optional mode skips latest completed proposal runs', async () => {
  await withTempCwd(async root => {
    writeProposalRun(root, 'eagle-ai-proposal-run-reviewed.json');
    const out = join(root, 'proposal-execution-plan.json');

    const result = await runCli([
      'proposal-execution-plan',
      '--optional',
      '--out', out,
    ]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), false);
    assert.ok(result.logs.some(line => line.includes('not prepared-only; skipped')));
  });
});

test('proposal-execution-plan prefers latest prepared batch over reviewed proposal runs', async () => {
  await withTempCwd(async root => {
    writeProposalRun(root, 'eagle-ai-proposal-run-reviewed.json');
    const reports = join(root, 'reports');
    const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
    writeFileSync(prepared, JSON.stringify({
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      status: 'prepared',
      proposals: [{
        eagle_id: 'item-1',
        status: 'prepared',
        prompt: '{}',
      }],
    }));
    writeFileSync(join(reports, 'eagle-proposal-manifest-current.json'), JSON.stringify({
      source_proposal_path: prepared,
      dry_run: true,
      writes_to_eagle: false,
      writes_to_supabase: false,
      model_calls_made: false,
      run_status: 'prepared',
      summary: {
        item_count: 1,
        prompt_count: 1,
        image_requested_count: 0,
        image_available_count: 0,
        image_missing_count: 0,
      },
      items: [{ eagle_id: 'item-1' }],
    }));
    const out = join(root, 'proposal-execution-plan.json');

    const result = await runCli([
      'proposal-execution-plan',
      '--optional',
      '--out', out,
    ]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.prepared_run_path, 'reports/eagle-ai-proposal-run-description-gaps-prepared.json');
    assert.equal(plan.kind, 'eagle_proposal_execution_plan');
    assert.ok(result.logs.some(line => line.includes('Proposal execution plan JSON')));
  });
});

test('propose --from-prepared requires deliberate execution and preserves prepared source gate', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    const metadata = join(root, 'metadata');
    mkdirSync(reports, { recursive: true });
    mkdirSync(metadata, { recursive: true });
    writeFileSync(join(metadata, 'taxonomy.json'), JSON.stringify({ version: 'test' }));
    writeFileSync(join(reports, 'eagle-baseline-snapshot-test.json'), JSON.stringify({
      row_count: 1,
      rows: [{ eagle_id: 'item-1', name: 'Item' }],
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-test.json'), JSON.stringify({
      summary: { active_items: 1 },
      items: [{ eagle_id: 'item-1', name: 'Item', score: 50, issues: [] }],
    }));
    const prepared = join(reports, 'eagle-ai-proposal-run-description-gaps-prepared.json');
    writeFileSync(prepared, JSON.stringify({
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      status: 'prepared',
      proposals: [{
        eagle_id: 'item-1',
        status: 'prepared',
        prompt: '{}',
        request: {
          provider: 'openrouter',
          model: 'google/gemini-3.5-flash',
          image_mode: 'metadata-only',
        },
      }],
    }));

    const dry = await runCli(['propose', '--from-prepared', prepared]);

    assert.equal(dry.code, 1);
    assert.deepEqual(dry.exits, [1]);
    assert.ok(dry.errors.some(line => line.includes('Pass --execute when using --from-prepared')));

    const unmanifested = await runCli(['propose', '--execute', '--from-prepared', prepared]);

    assert.equal(unmanifested.code, 1);
    assert.deepEqual(unmanifested.exits, [1]);
    assert.ok(unmanifested.errors.some(line => line.includes('Missing proposal manifest')));

    const manifest = join(reports, 'eagle-proposal-manifest-current.json');
    writeFileSync(manifest, JSON.stringify({
      source_proposal_path: prepared,
      dry_run: true,
      writes_to_eagle: false,
      writes_to_supabase: false,
      model_calls_made: false,
      run_status: 'prepared',
      summary: {
        item_count: 1,
        prompt_count: 1,
        image_missing_count: 0,
      },
      items: [{
        eagle_id: 'item-1',
      }],
    }));

    const execute = await runCli(['propose', '--execute', '--from-prepared', prepared, '--manifest', manifest]);

    assert.equal(execute.code, 1);
    assert.deepEqual(execute.exits, [1]);
    assert.ok(execute.errors.some(line => line.includes('Missing OPENROUTER_API_KEY')));
  });
});

test('tag-inventory writes a no-write report from the latest audit', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    const metadata = join(root, 'metadata');
    mkdirSync(reports, { recursive: true });
    mkdirSync(metadata, { recursive: true });
    writeFileSync(join(metadata, 'taxonomy.json'), JSON.stringify({
      version: 'test',
      synonyms: { videogame: 'video game' },
      blockedTags: ['light'],
      genericTags: ['art'],
      facets: {
        domain: { values: { 'video game': [] } },
        subject: { values: { character: [] } },
      },
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-current.json'), JSON.stringify({
      summary: {
        active_items: 1,
        tagged_items: 1,
        untagged_items: 0,
        missing_description_items: 0,
        core_facet_coverage: [],
      },
      items: [
        {
          eagle_id: 'item-1',
          name: 'Game character',
          score: 80,
          tags: ['Videogame', 'character', 'light'],
          issues: ['blocked_or_vague_tags'],
          tag_classifications: [
            { raw: 'Videogame', normalized: 'videogame', canonical: 'video game', action: 'normalize', facet: 'domain', reason: 'synonym or variant' },
            { raw: 'character', normalized: 'character', canonical: 'character', action: 'keep', facet: 'subject', reason: 'controlled tag' },
            { raw: 'light', normalized: 'light', canonical: 'light', action: 'blocked', facet: null, reason: 'blocked or too vague' },
          ],
        },
      ],
    }));
    const out = join(root, 'tag-inventory.json');
    const markdownOut = join(root, 'tag-inventory.md');

    const result = await runCli(['tag-inventory', '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const inventory = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(inventory.kind, 'eagle_tag_inventory');
    assert.equal(inventory.writes_to_eagle, false);
    assert.equal(inventory.writes_to_supabase, false);
    assert.equal(inventory.summary.unique_tag_count, 3);
    assert.equal(inventory.summary.review_queue_assignment_count, 2);
    assert.equal(inventory.source_audit_path, 'reports/eagle-metadata-audit-current.json');
    assert.ok(result.logs.some(line => line.includes('No Eagle or Supabase metadata was changed.')));
  });
});

test('description-audit writes a no-write report from the latest snapshot and audit', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-baseline-snapshot-current.json'), JSON.stringify({
      rows: [
        { eagle_id: 'item-1', name: 'Missing', annotation: '', tags: [], is_deleted: false },
        { eagle_id: 'item-2', name: 'Useful', annotation: 'A wide render of a blue concrete interior with soft lighting and symmetrical corridor composition.', tags: ['render'], is_deleted: false },
      ],
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-current.json'), JSON.stringify({
      items: [
        { eagle_id: 'item-1', score: 33, issues: ['missing_description'], missing_facets: ['composition'] },
        { eagle_id: 'item-2', score: 88, issues: [], missing_facets: [] },
      ],
    }));
    const out = join(root, 'description-audit.json');
    const markdownOut = join(root, 'description-audit.md');

    const result = await runCli(['description-audit', '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(report.kind, 'eagle_description_audit');
    assert.equal(report.writes_to_eagle, false);
    assert.equal(report.writes_to_supabase, false);
    assert.equal(report.summary.missing_description_count, 1);
    assert.equal(report.operating_recommendation.overwrite_existing_descriptions_by_default, false);
    assert.ok(result.logs.some(line => line.includes('No Eagle or Supabase metadata was changed.')));
  });
});

test('enrichment-plan writes a no-write ranked plan from latest audit artifacts', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-metadata-audit-current.json'), JSON.stringify({
      summary: {
        active_items: 1,
        issue_counts: { missing_core_facets: 1 },
        core_facet_coverage: [{ facet: 'composition', coverage_pct: 0, missing_items: 1 }],
      },
      items: [
        { eagle_id: 'item-1', name: 'Missing', score: 33, issues: ['missing_description', 'missing_core_facets'], missing_facets: ['composition'] },
      ],
    }));
    writeFileSync(join(reports, 'eagle-description-audit-current.json'), JSON.stringify({
      summary: { active_items: 1, missing_description_count: 1, weak_description_count: 1 },
      high_priority_enrichment: [
        { eagle_id: 'item-1', name: 'Missing', audit_score: 33, quality_score: 0, recommendation: 'generate_description', missing_facets: ['composition'] },
      ],
      missing_descriptions: [
        { eagle_id: 'item-1', name: 'Missing', audit_score: 33, quality_score: 0, recommendation: 'generate_description', missing_facets: ['composition'] },
      ],
      thin_descriptions: [],
    }));
    writeFileSync(join(reports, 'eagle-tag-inventory-current.json'), JSON.stringify({
      summary: { review_queue_assignment_count: 0 },
      review_queue: [],
    }));
    writeFileSync(join(reports, 'eagle-search-eval-current.json'), JSON.stringify({
      summary: { warning_count: 0 },
      results: [],
    }));
    const out = join(root, 'enrichment-plan.json');
    const markdownOut = join(root, 'enrichment-plan.md');

    const result = await runCli(['enrichment-plan', '--out', out, '--markdown-out', markdownOut, '--batch-size', '1']);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.kind, 'eagle_enrichment_plan');
    assert.equal(plan.writes_to_eagle, false);
    assert.equal(plan.writes_to_supabase, false);
    assert.equal(plan.summary.proposal_batch_count, 2);
    assert.match(plan.batches[0].prepare_command, /propose --ids item-1/);
    assert.ok(result.logs.some(line => line.includes('No AI calls were made.')));
  });
});

test('drift-review turns latest drift report into a no-write review packet', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      generated_at: 'diff-at',
      baseline: { generated_at: 'baseline-at', row_count: 1 },
      current: { row_count: 0, complete_source_scan: true, active_only: true },
      summary: { added_count: 0, removed_count: 1, changed_count: 0, unchanged_count: 0 },
      added: [],
      removed: [{ eagle_id: 'item-1', name: 'Removed item', tags: ['film'] }],
      changed: [],
      omitted: { added: 0, removed: 0, changed: 0 },
    }));
    const out = join(root, 'drift-review.json');
    const markdownOut = join(root, 'drift-review.md');

    const result = await runCli(['drift-review', '--out', out, '--markdown-out', markdownOut]);

    assert.equal(result.code, 0);
    assert.equal(existsSync(out), true);
    assert.equal(existsSync(markdownOut), true);
    const review = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(review.writes_to_eagle, false);
    assert.equal(review.writes_to_supabase, false);
    assert.equal(review.summary.pending_decision_count, 1);
    assert.equal(review.entries[0].recommended_decision, 'review_before_mark_deleted');
  });
});

test('drift-review applies edited decisions and refreshes pending count', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      generated_at: 'diff-at',
      baseline: { generated_at: 'baseline-at', row_count: 1 },
      current: { row_count: 0, complete_source_scan: true, active_only: true },
      summary: { added_count: 0, removed_count: 1, changed_count: 0, unchanged_count: 0 },
      added: [],
      removed: [{ eagle_id: 'item-1', name: 'Removed item', tags: ['film'] }],
      changed: [],
      omitted: { added: 0, removed: 0, changed: 0 },
    }));
    const edits = join(root, 'drift-edits.json');
    const out = join(root, 'drift-review-reviewed.json');
    writeFileSync(edits, JSON.stringify({
      edits: [
        { review_id: 'removed:item-1:1', decision: 'accept_eagle_removal', reviewer_note: 'Known deletion.' },
      ],
    }));

    const result = await runCli(['drift-review', '--edits', edits, '--out', out]);

    assert.equal(result.code, 0);
    const review = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(review.summary.pending_decision_count, 0);
    assert.equal(review.summary.decision_counts.accept_eagle_removal, 1);
    assert.equal(review.review_edit_summary.applied_count, 1);
  });
});

test('sync write refuses pending drift review decisions by default', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      summary: { added_count: 0, removed_count: 1, changed_count: 0 },
    }));
    writeFileSync(join(reports, 'eagle-drift-review-current.json'), JSON.stringify({
      source_diff_path: 'reports/eagle-sync-diff-current.json',
      summary: { pending_decision_count: 1, high_risk_count: 1 },
      entries: [{ eagle_id: 'item-1', default_decision: 'pending' }],
    }));

    const result = await runCli(['sync', '--source', 'files', '--write']);

    assert.equal(result.code, 1);
    assert.deepEqual(result.exits, [1]);
    assert.ok(result.errors.some(line => line.includes('pending drift review decisions')));
  });
});

test('live proposal execution refuses pending drift review decisions by default', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    const metadata = join(root, 'metadata');
    mkdirSync(reports, { recursive: true });
    mkdirSync(metadata, { recursive: true });
    writeFileSync(join(metadata, 'taxonomy.json'), JSON.stringify({
      slug: 'default',
      version: 'test',
      facets: {
        subject: { values: { interior: [] } },
      },
    }));
    writeFileSync(join(reports, 'eagle-baseline-snapshot-test.json'), JSON.stringify({
      rows: [
        { eagle_id: 'item-1', name: 'Item', tags: ['interior'], is_deleted: false },
      ],
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-test.json'), JSON.stringify({
      summary: { active_items: 1 },
      items: [
        { eagle_id: 'item-1', name: 'Item', score: 50, issues: ['missing_core_facets'], tags: ['interior'], missing_facets: ['composition'] },
      ],
    }));
    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      summary: { added_count: 0, removed_count: 1, changed_count: 0 },
    }));
    writeFileSync(join(reports, 'eagle-drift-review-current.json'), JSON.stringify({
      source_diff_path: 'reports/eagle-sync-diff-current.json',
      summary: { pending_decision_count: 1, high_risk_count: 1 },
      entries: [{ eagle_id: 'item-1', default_decision: 'pending' }],
    }));

    const result = await runCli(['propose', '--execute', '--limit', '1']);

    assert.equal(result.code, 1);
    assert.deepEqual(result.exits, [1]);
    assert.ok(result.errors.some(line => line.includes('pending drift review decisions')));
  });
});

test('dry-run apply can continue with pending drift but real Eagle apply refuses by default', async () => {
  await withTempCwd(async root => {
    const proposalPath = writeProposalRun(root);
    const reports = join(root, 'reports');
    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      summary: { added_count: 0, removed_count: 1, changed_count: 0 },
    }));
    writeFileSync(join(reports, 'eagle-drift-review-current.json'), JSON.stringify({
      source_diff_path: 'reports/eagle-sync-diff-current.json',
      summary: { pending_decision_count: 1, high_risk_count: 1 },
      entries: [{ eagle_id: 'item-1', default_decision: 'pending' }],
    }));

    const dryRunOut = join(root, 'apply-plan.json');
    const dryRun = await runCli(['apply', '--proposals', proposalPath, '--out', dryRunOut]);

    assert.equal(dryRun.code, 0);
    assert.equal(existsSync(dryRunOut), true);

    const result = await runCli(['apply', '--apply', '--proposals', proposalPath]);

    assert.equal(result.code, 1);
    assert.deepEqual(result.exits, [1]);
    assert.ok(result.errors.some(line => line.includes('pending drift review decisions')));
    assert.ok(result.errors.some(line => line.includes('apply --apply')));
  });
});

test('cleanup-plan validates edited decisions without writing metadata', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    const metadata = join(root, 'metadata');
    mkdirSync(reports, { recursive: true });
    mkdirSync(metadata, { recursive: true });
    writeFileSync(join(metadata, 'taxonomy.json'), JSON.stringify({
      version: 'test',
      blockedTags: ['textural'],
      synonyms: {
        textural: 'texture',
        videogame: 'video game',
      },
      facets: {
        medium: { values: { texture: [] } },
        domain: { values: { 'video game': [] } },
      },
    }));
    writeFileSync(join(reports, 'eagle-metadata-audit-test.json'), JSON.stringify({
      summary: { generated_at: 'audit-at' },
      items: [
        {
          eagle_id: 'item-1',
          name: 'Cleanup candidate',
          score: 50,
          tags: ['Textural', 'Videogame'],
          tag_classifications: [
            { raw: 'Textural', normalized: 'textural', canonical: 'textural', action: 'blocked', facet: null },
            { raw: 'Videogame', normalized: 'videogame', canonical: 'video game', action: 'normalize', facet: 'domain' },
          ],
        },
      ],
    }));
    const edits = join(root, 'cleanup-edits.json');
    writeFileSync(edits, JSON.stringify({
      edits: [
        { operation_id: 'item-1:1:replace_blocked_with_canonical:textural', decision: 'reject' },
        { operation_id: 'item-1:2:replace_with_canonical:videogame', decision: 'approve' },
      ],
    }));
    const out = join(root, 'cleanup-reviewed.json');

    const result = await runCli(['cleanup-plan', '--edits', edits, '--out', out]);

    assert.equal(result.code, 0);
    assert.ok(result.logs.some(line => line.includes('No Eagle metadata was changed.')));
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.summary.pending_decision_count, 0);
    assert.equal(plan.summary.approved_operation_count, 1);
    assert.equal(plan.summary.rejected_operation_count, 1);
    assert.deepEqual(plan.entries[0].approved_after_tags_preview, ['Textural', 'video game']);
    assert.equal(plan.writes_to_eagle, false);
  });
});

test('cleanup-apply dry-runs reviewed cleanup and real apply requires explicit reviewed plan', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    const cleanupPlan = join(reports, 'eagle-cleanup-plan-reviewed.json');
    writeFileSync(cleanupPlan, JSON.stringify({
      generated_at: 'cleanup-at',
      dry_run: true,
      writes_to_eagle: false,
      entries: [
        {
          eagle_id: 'item-1',
          current_tags: ['Videogame'],
          operations: [
            {
              operation_id: 'op-1',
              decision: 'approve',
              raw_tag: 'Videogame',
              add_tags: ['video game'],
              remove_tags: ['Videogame'],
              allowed_decisions: ['approve', 'reject', 'edit'],
            },
          ],
        },
      ],
    }));
    const out = join(root, 'cleanup-apply-plan.json');

    const dryRun = await runCli(['cleanup-apply', '--out', out]);

    assert.equal(dryRun.code, 0);
    assert.ok(dryRun.logs.some(line => line.includes('Using cleanup plan: reports/eagle-cleanup-plan-reviewed.json')));
    const plan = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(plan.summary.planned_count, 1);
    assert.deepEqual(plan.planned[0].after_tags, ['video game']);

    const realApply = await runCli(['cleanup-apply', '--apply']);

    assert.equal(realApply.code, 1);
    assert.deepEqual(realApply.exits, [1]);
    assert.ok(realApply.errors.some(line => line.includes('Pass --cleanup-plan path when using --apply')));
  });
});

test('cleanup-apply real write refuses pending cleanup and pending drift by default', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    const cleanupPlan = join(reports, 'eagle-cleanup-plan-reviewed.json');
    writeFileSync(cleanupPlan, JSON.stringify({
      entries: [
        {
          eagle_id: 'item-1',
          current_tags: ['Videogame', 'Textural'],
          operations: [
            {
              operation_id: 'op-approved',
              decision: 'approve',
              raw_tag: 'Videogame',
              add_tags: ['video game'],
              remove_tags: ['Videogame'],
              allowed_decisions: ['approve', 'reject', 'edit'],
            },
            {
              operation_id: 'op-pending',
              decision: 'pending',
              raw_tag: 'Textural',
              add_tags: ['texture'],
              remove_tags: ['Textural'],
              allowed_decisions: ['approve', 'reject', 'edit'],
            },
          ],
        },
      ],
    }));

    const pendingCleanup = await runCli(['cleanup-apply', '--apply', '--cleanup-plan', cleanupPlan]);

    assert.equal(pendingCleanup.code, 1);
    assert.ok(pendingCleanup.errors.some(line => line.includes('cleanup decisions are still pending')));

    writeFileSync(join(reports, 'eagle-sync-diff-current.json'), JSON.stringify({
      summary: { added_count: 0, removed_count: 1, changed_count: 0 },
    }));
    writeFileSync(join(reports, 'eagle-drift-review-current.json'), JSON.stringify({
      source_diff_path: 'reports/eagle-sync-diff-current.json',
      summary: { pending_decision_count: 1, high_risk_count: 1 },
      entries: [{ eagle_id: 'item-1', default_decision: 'pending' }],
    }));

    const pendingDrift = await runCli(['cleanup-apply', '--apply', '--cleanup-plan', cleanupPlan]);

    assert.equal(pendingDrift.code, 1);
    assert.ok(pendingDrift.errors.some(line => line.includes('pending drift review decisions')));
    assert.ok(pendingDrift.errors.some(line => line.includes('cleanup-apply --apply')));
  });
});

test('cleanup-apply real write refuses suggested cleanup previews', async () => {
  await withTempCwd(async root => {
    const reports = join(root, 'reports');
    mkdirSync(reports, { recursive: true });
    const cleanupPlan = join(reports, 'eagle-cleanup-plan-suggested-preview.json');
    writeFileSync(cleanupPlan, JSON.stringify({
      suggested_review_only: true,
      entries: [
        {
          eagle_id: 'item-1',
          current_tags: ['Creature/Clothing'],
          operations: [
            {
              operation_id: 'op-suggested',
              decision: 'edit',
              raw_tag: 'Creature/Clothing',
              add_tags: ['creature', 'fashion'],
              remove_tags: ['Creature/Clothing'],
              allowed_decisions: ['approve', 'reject', 'edit'],
            },
          ],
        },
      ],
    }));

    const result = await runCli(['cleanup-apply', '--apply', '--cleanup-plan', cleanupPlan]);

    assert.equal(result.code, 1);
    assert.ok(result.errors.some(line => line.includes('suggested preview')));
  });
});
