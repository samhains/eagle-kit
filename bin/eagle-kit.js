#!/usr/bin/env node

import { pathToFileURL } from 'node:url';
import { loadDotenv } from '../lib/env.js';
import {
  buildAuditBundle,
  writeAuditBundle,
} from '../lib/audit-bundle.js';
import {
  applyCleanupPlanToEagle,
  applyPlanToEagle,
  loadProposalRun,
  planApplyFromCleanupPlan,
  planApplyFromProposalRun,
} from '../lib/apply.js';
import {
  applyCleanupReviewSuggestions,
  applyCleanupPlanEdits,
  buildCleanupPlan,
  buildCleanupReviewGroups,
  writeCleanupPlan,
  writeCleanupReviewGroups,
} from '../lib/cleanup-plan.js';
import {
  buildCleanupImpactReport,
  writeCleanupImpactReport,
} from '../lib/cleanup-impact.js';
import {
  buildDescriptionAuditReport,
  writeDescriptionAuditReport,
} from '../lib/description-audit.js';
import {
  buildEnrichmentPlan,
  writeEnrichmentPlan,
} from '../lib/enrichment-plan.js';
import {
  acceptSafeDriftSuggestions,
  applyDriftReviewEdits,
  buildDriftReview,
  writeDriftReview,
} from '../lib/drift-review.js';
import { formatDoctor, runDoctor } from '../lib/doctor.js';
import {
  auditItems,
  formatAuditMarkdown,
  loadTaxonomy,
  snapshotRows,
  writeJson,
  writeText,
} from '../lib/audit.js';
import {
  buildProposalRun,
  buildManualProposalRun,
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  defaultModelForProvider,
  executeProposalRun,
  findLatestReportPaths,
  loadJson,
  selectProposalCandidates,
  writeProposalRun,
} from '../lib/proposals.js';
import {
  auditProposalRun,
  writeProposalQualityReport,
} from '../lib/proposal-quality.js';
import {
  buildProposalManifest,
  writeProposalManifest,
} from '../lib/proposal-manifest.js';
import {
  assertPreparedManifest,
  buildProposalExecutionPlan,
  executedProposalPath,
  writeProposalExecutionPlan,
} from '../lib/proposal-execution-plan.js';
import { loadReviewRun, reviewProposalRun, writeReviewRun } from '../lib/review.js';
import {
  buildReviewPacket,
  findMatchingProposalQualityPath,
  writeReviewPacket,
} from '../lib/review-export.js';
import {
  buildSearchIndex,
  findLatestProposalPath,
  findReviewedProposalPaths,
  formatSearchResults,
  searchIndex,
} from '../lib/search.js';
import {
  buildSearchIndexReport,
  writeSearchIndexReport,
} from '../lib/search-index-report.js';
import {
  buildSearchEvaluation,
  loadSearchEvalSuite,
  writeSearchEvaluation,
} from '../lib/search-eval.js';
import {
  applyMetadataSchema,
  buildSchemaApplyPlan,
  findLatestMetadataMigration,
} from '../lib/schema-apply.js';
import { getMetadataSchemaSql } from '../lib/schema.js';
import {
  buildApplyLogPublishRows,
  buildAuditPublishRows,
  buildProposalPublishRows,
  buildSnapshotPublishRows,
  buildTaxonomyPublishRows,
  insertRows,
  metadataDoctor,
  readJsonArtifact,
  supabaseConfig,
} from '../lib/supabase-publish.js';
import {
  buildWorkflowStatus,
  findWorkflowArtifacts,
  formatWorkflowStatus,
} from '../lib/status.js';
import {
  buildSyncPlan,
  compactSyncPlan,
  diffSyncRows,
  upsertEagleItems,
  writeSyncDiff,
} from '../lib/sync.js';
import {
  buildTaxonomySuggestions,
  formatTaxonomySuggestionsMarkdown,
  validateTaxonomy,
  writeTaxonomySuggestions,
} from '../lib/taxonomy-suggestions.js';
import {
  buildTagInventoryReport,
  writeTagInventoryReport,
} from '../lib/tag-inventory.js';

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    if (eq !== -1) {
      flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { command: positional[0] || '', positional: positional.slice(1), flags };
}

function optionalString(flags, key, fallback = '') {
  const value = flags[key];
  if (value === undefined || value === true || value === false) return fallback;
  return String(value);
}

function optionalInt(flags, key, fallback) {
  const raw = optionalString(flags, key, '');
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function booleanFlag(flags, key, fallback = false) {
  if (flags[key] === undefined) return fallback;
  if (flags[key] === true) return true;
  if (flags[key] === false) return false;
  return ['1', 'true', 'yes', 'on'].includes(String(flags[key]).toLowerCase());
}

function optionalList(flags, key) {
  return optionalString(flags, key, '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
}

function proposalPathsFromFlags(flags, { reportDir = 'reports' } = {}) {
  if (booleanFlag(flags, 'no-proposals', false)) return [];
  const explicit = optionalList(flags, 'proposals');
  if (explicit.length) return explicit;
  const reviewed = findReviewedProposalPaths(reportDir);
  if (reviewed.length) return reviewed;
  const latest = findLatestProposalPath(reportDir);
  return latest ? [latest] : [];
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function requireEnv(name, env = process.env) {
  const value = env[name];
  if (!value) throw new Error(`Missing ${name}. Add it to .env first.`);
  return value;
}

function driftHasChanges(diff) {
  return Boolean(
    (diff.summary?.added_count || 0) > 0
    || (diff.summary?.removed_count || 0) > 0
    || (diff.summary?.changed_count || 0) > 0
  );
}

function pendingDriftDecisionCount(review) {
  if (Array.isArray(review.entries) && review.entries.length > 0) {
    return review.entries
      .filter(entry => (entry.decision || entry.default_decision || 'pending') === 'pending')
      .length;
  }
  return review.summary?.pending_decision_count || 0;
}

function assertNoPendingDrift(flags, { operation, reportDir = 'reports' } = {}) {
  if (booleanFlag(flags, 'allow-pending-drift', false)) return;
  const paths = findWorkflowArtifacts(reportDir);
  if (!paths.drift) return;
  const diff = loadJson(paths.drift);
  if (!driftHasChanges(diff)) return;

  if (!paths.drift_review) {
    throw new Error(`Refusing ${operation}: latest drift has ${diff.summary?.removed_count || 0} removed, ${diff.summary?.changed_count || 0} changed, and ${diff.summary?.added_count || 0} added rows. Run drift-review first, or pass --allow-pending-drift to override.`);
  }

  const review = loadJson(paths.drift_review);
  if (review.source_diff_path && review.source_diff_path !== paths.drift) {
    throw new Error(`Refusing ${operation}: drift review ${paths.drift_review} was created from ${review.source_diff_path}, but latest drift is ${paths.drift}. Regenerate drift-review, or pass --allow-pending-drift to override.`);
  }

  const pending = pendingDriftDecisionCount(review);
  if (pending > 0) {
    throw new Error(`Refusing ${operation}: ${pending} pending drift review decisions remain in ${paths.drift_review}. Resolve them before continuing, or pass --allow-pending-drift to override.`);
  }
}

function buildDriftExecutionBlockers({ reportDir = 'reports' } = {}) {
  const paths = findWorkflowArtifacts(reportDir);
  if (!paths.drift) return { pendingCount: 0, blockers: [] };
  const diff = loadJson(paths.drift);
  if (!driftHasChanges(diff)) return { pendingCount: 0, blockers: [] };

  const driftSummary = `${diff.summary?.removed_count || 0} removed, ${diff.summary?.changed_count || 0} changed, ${diff.summary?.added_count || 0} added`;
  if (!paths.drift_review) {
    return {
      pendingCount: 0,
      blockers: [{
        id: 'missing_drift_review',
        message: `Latest drift has ${driftSummary} rows; run drift-review before execution.`,
      }],
    };
  }

  const review = loadJson(paths.drift_review);
  if (review.source_diff_path && review.source_diff_path !== paths.drift) {
    return {
      pendingCount: 0,
      blockers: [{
        id: 'stale_drift_review',
        message: `Drift review ${paths.drift_review} was created from ${review.source_diff_path}, but latest drift is ${paths.drift}.`,
      }],
    };
  }

  return {
    pendingCount: pendingDriftDecisionCount(review),
    blockers: [],
  };
}

function supabaseHeaders(key) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const detail = typeof data === 'string' ? data : JSON.stringify(data);
    throw new Error(`Request failed (${response.status}): ${detail}`);
  }
  return data;
}

async function fetchSupabaseEagleItems({
  supabaseUrl = requireEnv('SUPABASE_URL'),
  supabaseKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  limit = 1000000,
  pageSize = 1000,
  log = console.log,
} = {}) {
  const rows = [];
  const base = supabaseUrl.replace(/\/$/, '');
  const cappedPageSize = Math.max(1, Math.min(pageSize, 5000));
  let offset = 0;

  while (rows.length < limit) {
    const batchLimit = Math.min(cappedPageSize, limit - rows.length);
    const params = new URLSearchParams({
      select: 'eagle_id,name,ext,size,width,height,url,annotation,tags,folders,is_deleted,raw,synced_at',
      is_deleted: 'eq.false',
      order: 'eagle_id.asc',
      limit: String(batchLimit),
      offset: String(offset),
    });
    const url = `${base}/rest/v1/eagle_items?${params.toString()}`;
    const page = await requestJson(url, { headers: supabaseHeaders(supabaseKey) });
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    log(`Loaded ${rows.length} metadata rows...`);
    if (page.length < batchLimit) break;
    offset += page.length;
  }

  return rows;
}

async function auditCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const taxonomyPath = optionalString(flags, 'taxonomy', 'metadata/taxonomy.json');
  const taxonomy = loadTaxonomy(taxonomyPath);
  const limit = optionalInt(flags, 'limit', 1000000);
  const pageSize = optionalInt(flags, 'page-size', 1000);
  const runStamp = stamp();
  const out = optionalString(flags, 'out', `reports/eagle-metadata-audit-${runStamp}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', `reports/eagle-metadata-audit-${runStamp}.md`);
  const snapshotOut = optionalString(flags, 'snapshot-out', `reports/eagle-baseline-snapshot-${runStamp}.json`);
  const rows = await fetchSupabaseEagleItems({ limit, pageSize, log });
  const snapshot = snapshotRows(rows);
  const report = auditItems(rows, taxonomy);

  writeJson(snapshotOut, snapshot);
  writeJson(out, report);
  writeText(markdownOut, formatAuditMarkdown(report));

  log('');
  log(`Snapshot: ${snapshotOut}`);
  log(`Audit JSON: ${out}`);
  log(`Audit summary: ${markdownOut}`);
  log('');
  log(`Active items: ${report.summary.active_items}`);
  log(`Average score: ${report.summary.average_score}/100`);
  log(`Untagged items: ${report.summary.untagged_items}`);
  log(`Missing descriptions: ${report.summary.missing_description_items}`);
  return report;
}

async function syncCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const config = supabaseConfig();
  const limit = optionalInt(flags, 'limit', 1000);
  const offset = optionalInt(flags, 'offset', 0);
  const pageSize = optionalInt(flags, 'page-size', 500);
  const source = optionalString(flags, 'source', 'auto');
  const checkOnly = booleanFlag(flags, 'check-only', false);
  const write = booleanFlag(flags, 'write', false) && !checkOnly;
  const includeRows = booleanFlag(flags, 'include-rows', false);
  const out = optionalString(flags, 'out', `reports/eagle-sync-${stamp()}.json`);
  if (write) assertNoPendingDrift(flags, { operation: 'sync --write' });
  const plan = await buildSyncPlan({
    source,
    baseUrl: process.env.EAGLE_BASE_URL,
    token: process.env.EAGLE_TOKEN,
    libraryPath: process.env.EAGLE_LIBRARY_PATH,
    limit: checkOnly ? 1 : limit,
    offset,
  });

  plan.dry_run = !write;
  plan.write_requested = write;
  plan.writes_to_eagle = false;
  plan.writes_to_supabase = write;
  plan.summary.upserted_count = 0;

  if (write) {
    if (!plan.source_ready) throw new Error(`Sync source is not ready: ${plan.source_detail.reason || plan.source}`);
    for (let i = 0; i < plan.rows.length; i += Math.max(1, pageSize)) {
      const batch = plan.rows.slice(i, i + Math.max(1, pageSize));
      await upsertEagleItems(batch, config);
      plan.summary.upserted_count += batch.length;
      log(`Upserted ${plan.summary.upserted_count} metadata rows...`);
    }
  }

  writeJson(out, compactSyncPlan(plan, { includeRows }));
  log(`Sync ${write ? 'log' : 'plan'}: ${out}`);
  log(`Source: ${plan.source}${plan.source_ready ? '' : ' (not ready)'}`);
  log(`Rows: ${plan.summary.normalized_count}`);
  if (!plan.source_ready) log(`Source issue: ${plan.source_detail.reason || plan.source_detail.api_reason || 'unknown'}`);
  if (!write) log('Dry run only. Pass --write to upsert into Supabase eagle_items.');
  return plan;
}

async function syncDiffCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const latest = findLatestReportPaths('reports');
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');

  const limit = optionalInt(flags, 'limit', 1000000);
  const offset = optionalInt(flags, 'offset', 0);
  const source = optionalString(flags, 'source', 'auto');
  const previewLimit = optionalInt(flags, 'preview-limit', 25);
  const activeOnly = !booleanFlag(flags, 'include-deleted', false);
  const out = optionalString(flags, 'out', `reports/eagle-sync-diff-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const plan = await buildSyncPlan({
    source,
    baseUrl: process.env.EAGLE_BASE_URL,
    token: process.env.EAGLE_TOKEN,
    libraryPath: process.env.EAGLE_LIBRARY_PATH,
    limit,
    offset,
  });
  const totalFiles = plan.source_detail.total_metadata_files;
  const completeSourceScan = offset === 0 && (
    (Number.isFinite(totalFiles) && plan.rows.length >= totalFiles) ||
    plan.summary.loaded_count < limit
  );
  const diff = diffSyncRows({
    currentRows: plan.rows,
    snapshot: loadJson(snapshotPath),
    previewLimit,
    completeSourceScan,
    activeOnly,
  });
  diff.source = {
    type: plan.source,
    ready: plan.source_ready,
    detail: plan.source_detail,
  };
  diff.options = { source, limit, offset, preview_limit: previewLimit, active_only: activeOnly, snapshot_path: snapshotPath };

  writeSyncDiff({ out, markdownOut, diff });
  log(`Sync drift JSON: ${out}`);
  log(`Sync drift report: ${markdownOut}`);
  log(`Added: ${diff.summary.added_count}`);
  log(`Removed: ${diff.summary.removed_count}`);
  log(`Changed: ${diff.summary.changed_count}`);
  log(`Unchanged: ${diff.summary.unchanged_count}`);
  return diff;
}

function taxonomyCommand(flags, { log = console.log } = {}) {
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  if (booleanFlag(flags, 'validate', false)) {
    const result = validateTaxonomy(taxonomy);
    log(JSON.stringify(result, null, 2));
    return result;
  }
  const facets = Object.keys(taxonomy.facets || {});
  log(`Taxonomy ${taxonomy.slug || 'unknown'} ${taxonomy.version || ''}`.trim());
  log(`Facets: ${facets.join(', ')}`);
  log(`Required fields: ${(taxonomy.requiredFields || []).join(', ')}`);
  return taxonomy;
}

function taxonomySuggestCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const report = loadJson(auditPath);
  const out = optionalString(flags, 'out', `reports/eagle-taxonomy-candidates-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const suggestions = buildTaxonomySuggestions({
    report,
    taxonomy,
    minCount: optionalInt(flags, 'min-count', 25),
    limit: optionalInt(flags, 'limit', 50),
  });

  writeTaxonomySuggestions({ suggestions, out, markdownOut });
  log(`Taxonomy candidate JSON: ${out}`);
  log(`Taxonomy candidate report: ${markdownOut}`);
  log(`Controlled normalizations: ${suggestions.summary.normalization}`);
  log(`Blocked/vague candidates: ${suggestions.summary.blocked_or_vague}`);
  log(`Promotion/map candidates: ${suggestions.summary.promote_or_map}`);
  return suggestions;
}

function tagInventoryCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const inventory = buildTagInventoryReport({
    report: loadJson(auditPath),
    taxonomy,
    topLimit: optionalInt(flags, 'top-limit', 40),
  });
  inventory.source_audit_path = auditPath;
  const out = optionalString(flags, 'out', 'reports/eagle-tag-inventory-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeTagInventoryReport({ report: inventory, out, markdownOut });
  log(`Tag inventory JSON: ${out}`);
  log(`Tag inventory report: ${markdownOut}`);
  log(`Unique tag entries: ${inventory.summary.unique_tag_count}`);
  log(`Review queue assignments: ${inventory.summary.review_queue_assignment_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return inventory;
}

function descriptionAuditCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  const report = buildDescriptionAuditReport({
    snapshot: loadJson(snapshotPath),
    auditReport: loadJson(auditPath),
    sourceSnapshotPath: snapshotPath,
    sourceAuditPath: auditPath,
    minChars: optionalInt(flags, 'min-chars', 80),
    idealChars: optionalInt(flags, 'ideal-chars', 160),
    longChars: optionalInt(flags, 'long-chars', 900),
    topLimit: optionalInt(flags, 'top-limit', 50),
  });
  const out = optionalString(flags, 'out', 'reports/eagle-description-audit-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeDescriptionAuditReport({ report, out, markdownOut });
  log(`Description audit JSON: ${out}`);
  log(`Description audit report: ${markdownOut}`);
  log(`Missing descriptions: ${report.summary.missing_description_count}`);
  log(`Weak descriptions: ${report.summary.weak_description_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return report;
}

function enrichmentPlanCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const workflow = findWorkflowArtifacts('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  const descriptionAuditPath = optionalString(flags, 'description-audit', workflow.description_audit);
  const tagInventoryPath = optionalString(flags, 'tag-inventory', workflow.tag_inventory);
  const searchEvalPath = optionalString(flags, 'search-eval', workflow.search_eval);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  const sourceArtifacts = {
    audit: auditPath,
    description_audit: descriptionAuditPath || null,
    tag_inventory: tagInventoryPath || null,
    search_eval: searchEvalPath || null,
  };
  const plan = buildEnrichmentPlan({
    auditReport: loadJson(auditPath),
    descriptionAudit: descriptionAuditPath ? loadJson(descriptionAuditPath) : null,
    tagInventory: tagInventoryPath ? loadJson(tagInventoryPath) : null,
    searchEval: searchEvalPath ? loadJson(searchEvalPath) : null,
    sourceArtifacts,
    batchSize: optionalInt(flags, 'batch-size', 12),
    topLimit: optionalInt(flags, 'top-limit', 50),
  });
  const out = optionalString(flags, 'out', 'reports/eagle-enrichment-plan-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeEnrichmentPlan({ plan, out, markdownOut });
  log(`Enrichment plan JSON: ${out}`);
  log(`Enrichment plan report: ${markdownOut}`);
  log(`Proposal batches: ${plan.summary.proposal_batch_count}`);
  log(`Search eval warnings: ${plan.summary.search_eval_warning_count}`);
  log('No AI calls were made. No Eagle or Supabase metadata was changed.');
  return plan;
}

function cleanupPlanCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const report = loadJson(auditPath);
  const out = optionalString(flags, 'out', `reports/eagle-cleanup-plan-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const plan = buildCleanupPlan({
    report,
    taxonomy,
    limit: optionalInt(flags, 'limit', 100),
  });
  const editsPath = optionalString(flags, 'edits', '');
  let reviewedPlan = plan;
  if (booleanFlag(flags, 'approve-low-risk', false) || editsPath) {
    reviewedPlan = applyCleanupPlanEdits(
      plan,
      editsPath ? loadJson(editsPath) : [],
      { approveLowRisk: booleanFlag(flags, 'approve-low-risk', false) },
    );
  }

  writeCleanupPlan({ plan: reviewedPlan, out, markdownOut });
  log(`Cleanup plan JSON: ${out}`);
  log(`Cleanup review report: ${markdownOut}`);
  log(`Items: ${reviewedPlan.summary.item_count}`);
  log(`Operations: ${reviewedPlan.summary.operation_count}`);
  log(`Pending decisions: ${reviewedPlan.summary.pending_decision_count || 0}`);
  log(`Approved operations: ${(reviewedPlan.summary.approved_operation_count || 0) + (reviewedPlan.summary.edited_operation_count || 0)}`);
  if (reviewedPlan.cleanup_edit_summary) log(`Applied edits: ${reviewedPlan.cleanup_edit_summary.applied_count}`);
  log('No Eagle metadata was changed.');
  return reviewedPlan;
}

function cleanupReviewCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const latest = findWorkflowArtifacts('reports');
  const cleanupPlanPath = optionalString(flags, 'cleanup-plan', optionalString(flags, 'plan', latest.cleanup_plan));
  if (!cleanupPlanPath) throw new Error('Missing cleanup plan. Run cleanup-plan first or pass --cleanup-plan path.');
  const out = optionalString(flags, 'out', `reports/eagle-cleanup-review-groups-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const review = buildCleanupReviewGroups(loadJson(cleanupPlanPath), {
    sampleLimit: optionalInt(flags, 'sample-limit', 8),
    taxonomy,
    includeImages: booleanFlag(flags, 'include-images', false),
    libraryPath: optionalString(flags, 'library-path', process.env.EAGLE_LIBRARY_PATH || ''),
  });
  const outputReview = booleanFlag(flags, 'accept-suggestions', false)
    ? applyCleanupReviewSuggestions(review, {
        minConfidence: Number(optionalString(flags, 'min-confidence', '0')),
      })
    : review;

  writeCleanupReviewGroups({ review: outputReview, out, markdownOut });
  log(`Cleanup grouped review JSON: ${out}`);
  log(`Cleanup grouped review report: ${markdownOut}`);
  log(`Groups: ${outputReview.summary.group_count}`);
  log(`Pending operations: ${outputReview.summary.pending_operation_count}`);
  if (outputReview.summary.sample_image_count != null) log(`Sample images: ${outputReview.summary.sample_image_count}/${outputReview.summary.sample_count}`);
  if (outputReview.suggestion_accept_summary) log(`Suggested decisions copied: ${outputReview.suggestion_accept_summary.accepted_count}`);
  log('No Eagle metadata was changed.');
  return outputReview;
}

function cleanupImpactCommand(flags, { log = console.log } = {}) {
  const latest = findWorkflowArtifacts('reports');
  const cleanupPlanPath = optionalString(flags, 'cleanup-plan', optionalString(flags, 'plan', latest.cleanup_plan));
  const applyPlanPath = optionalString(flags, 'apply-plan', latest.cleanup_apply);
  if (!cleanupPlanPath) throw new Error('Missing cleanup plan. Run cleanup-plan first or pass --cleanup-plan path.');
  if (!applyPlanPath) throw new Error('Missing cleanup apply plan. Run cleanup-apply first or pass --apply-plan path.');
  const out = optionalString(flags, 'out', `reports/eagle-cleanup-impact-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const report = buildCleanupImpactReport({
    cleanupPlan: loadJson(cleanupPlanPath),
    applyPlan: loadJson(applyPlanPath),
  });

  writeCleanupImpactReport({ report, out, markdownOut });
  log(`Cleanup impact JSON: ${out}`);
  log(`Cleanup impact report: ${markdownOut}`);
  log(`Planned items: ${report.summary.planned_count}`);
  log(`Warnings: ${report.summary.warnings_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return report;
}

function driftReviewCommand(flags, { log = console.log } = {}) {
  const latest = findWorkflowArtifacts('reports');
  const diffPath = optionalString(flags, 'diff', latest.drift);
  if (!diffPath) throw new Error('Missing drift report. Run sync-diff first or pass --diff path.');
  const out = optionalString(flags, 'out', `reports/eagle-drift-review-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  let review = buildDriftReview({
    diff: loadJson(diffPath),
    diffPath,
    evidenceDiff: optionalString(flags, 'evidence-diff', '') ? loadJson(optionalString(flags, 'evidence-diff', '')) : null,
    evidenceDiffPath: optionalString(flags, 'evidence-diff', ''),
  });
  const editsPath = optionalString(flags, 'edits', '');
  if (editsPath) {
    review = applyDriftReviewEdits(review, loadJson(editsPath));
  }
  if (booleanFlag(flags, 'accept-safe-suggestions', false)) {
    review = acceptSafeDriftSuggestions(review);
  }

  writeDriftReview({ review, out, markdownOut });
  log(`Drift review JSON: ${out}`);
  log(`Drift review report: ${markdownOut}`);
  log(`Review items: ${review.summary.review_item_count}`);
  log(`Pending decisions: ${review.summary.pending_decision_count}`);
  log(`Safe suggestions: ${review.summary.safe_suggestion_count || 0}`);
  if (review.review_edit_summary) log(`Applied edits: ${review.review_edit_summary.applied_count}`);
  if (review.safe_suggestion_accept_summary) log(`Accepted safe suggestions: ${review.safe_suggestion_accept_summary.accepted_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return review;
}

function schemaCommand(flags, { log = console.log } = {}) {
  const out = optionalString(flags, 'out', '');
  const print = booleanFlag(flags, 'print', !out);
  const sql = getMetadataSchemaSql();
  if (out) {
    writeText(out, `${sql}\n`);
    log(`Schema SQL: ${out}`);
  }
  if (print) log(sql);
  return sql;
}

async function schemaApplyCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const migrationPath = optionalString(flags, 'migration', findLatestMetadataMigration());
  const dbUrlEnv = optionalString(flags, 'db-url-env', '');
  const psqlBin = optionalString(flags, 'psql-bin', process.env.PSQL_BIN || 'psql');
  const shouldApply = booleanFlag(flags, 'apply', false);
  const plan = buildSchemaApplyPlan({
    migrationPath,
    dbUrlEnv,
    psqlBin,
  });

  log(`Migration: ${plan.migration_path || 'missing'}`);
  log(`Migration matches generated schema: ${plan.migration_matches_generated_schema ? 'yes' : 'no'}`);
  log(`Schema safety: ${plan.schema_safety?.ready ? 'yes' : 'no'}`);
  log(`RLS tables: ${plan.schema_safety?.rls_enabled_count || 0}/${plan.schema_safety?.table_count || 0}`);
  log(`Security-invoker views: ${plan.schema_safety?.security_invoker_view_count || 0}/${plan.schema_safety?.view_count || 0}`);
  log(`Security definer blocks: ${plan.schema_safety?.security_definer_count || 0}`);
  log(`Database URL env: ${plan.db_url_env}`);
  log(`Database URL configured: ${plan.db_url_configured ? 'yes' : 'no'}`);
  if (plan.db_target) log(`Database target: ${plan.db_target}`);
  log(`Can apply: ${plan.can_apply ? 'yes' : 'no'}`);
  if (plan.ready_reasons.length) log(`Not ready: ${plan.ready_reasons.join(', ')}`);

  if (!shouldApply) {
    log('Dry run only. Pass --apply after setting SUPABASE_DB_URL or DATABASE_URL to run the migration with psql.');
    return plan;
  }

  const result = await applyMetadataSchema({
    migrationPath,
    dbUrlEnv,
    psqlBin,
  });
  if (!result.applied) {
    throw new Error(`psql failed with status ${result.status}: ${String(result.stderr || result.stdout).slice(0, 1000)}`);
  }

  log('Schema migration applied with psql.');
  log('Run `node bin/eagle-kit.js doctor` next; PostgREST may need a short moment to refresh its schema cache.');
  return result;
}

async function doctorCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const result = await runDoctor({
    reportDir: optionalString(flags, 'reports', 'reports'),
    timeoutMs: optionalInt(flags, 'timeout-ms', 2500),
  });
  if (booleanFlag(flags, 'json', false)) log(JSON.stringify(result, null, 2));
  else log(formatDoctor(result));
  return result;
}

async function statusCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const reportDir = optionalString(flags, 'reports', 'reports');
  const doctor = booleanFlag(flags, 'no-doctor', false)
    ? null
    : await runDoctor({
      reportDir,
      timeoutMs: optionalInt(flags, 'timeout-ms', 2500),
    });
  const status = buildWorkflowStatus({ reportDir, doctor });
  const out = optionalString(flags, 'out', '');
  const markdownOut = optionalString(flags, 'markdown-out', '');

  if (out) {
    writeJson(out, status);
    log(`Workflow status JSON: ${out}`);
  }
  if (markdownOut) {
    writeText(markdownOut, formatWorkflowStatus(status));
    log(`Workflow status report: ${markdownOut}`);
  }

  if (booleanFlag(flags, 'json', false)) log(JSON.stringify(status, null, 2));
  else if (!out && !markdownOut) log(formatWorkflowStatus(status));
  return status;
}

async function auditBundleCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const reportDir = optionalString(flags, 'reports', 'reports');
  const doctor = booleanFlag(flags, 'no-doctor', false)
    ? null
    : await runDoctor({
      reportDir,
      timeoutMs: optionalInt(flags, 'timeout-ms', 2500),
    });
  const status = buildWorkflowStatus({ reportDir, doctor });
  const bundle = buildAuditBundle({ status });
  const out = optionalString(flags, 'out', 'reports/eagle-audit-bundle-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeAuditBundle({ bundle, out, markdownOut });
  log(`Audit bundle JSON: ${out}`);
  log(`Audit bundle report: ${markdownOut}`);
  log(`Active items: ${bundle.key_metrics.active_items}`);
  log(`Search eval warnings: ${bundle.key_metrics.search_eval_warning_count}`);
  log(`Review actions: ${bundle.review_focus.length}`);
  log('No Eagle or Supabase metadata was changed.');
  return bundle;
}

async function proposeCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const latest = findLatestReportPaths('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');

  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const report = loadJson(auditPath);
  const snapshot = loadJson(snapshotPath);
  const limit = optionalInt(flags, 'limit', 10);
  const issue = optionalString(flags, 'issue', '');
  const missingFacets = optionalList(flags, 'missing-facet');
  const ids = optionalList(flags, 'ids');
  const fromPrepared = optionalString(flags, 'from-prepared', optionalString(flags, 'prepared', ''));
  const provider = optionalString(flags, 'provider', process.env.AI_PROVIDER || DEFAULT_PROVIDER);
  const model = optionalString(flags, 'model', defaultModelForProvider(provider, process.env) || DEFAULT_MODEL);
  const includeImages = booleanFlag(flags, 'include-images', false);
  const execute = booleanFlag(flags, 'execute', false);
  const maxImageBytes = optionalInt(flags, 'max-image-bytes', 4_000_000);
  const out = optionalString(flags, 'out', `reports/eagle-ai-proposal-run-${stamp()}.json`);

  if (fromPrepared) {
    if (!execute) throw new Error('Pass --execute when using --from-prepared so the prepared run is executed deliberately.');
    let run = loadJson(fromPrepared);
    const proposalEntries = Array.isArray(run.proposals) ? run.proposals : [];
    if (run.status !== 'prepared' || proposalEntries.some(entry => entry.proposal)) {
      throw new Error('--from-prepared expects a prepared proposal run with no normalized proposal payloads.');
    }
    const allowUnmanifested = booleanFlag(flags, 'allow-unmanifested', false);
    const manifestPath = optionalString(flags, 'manifest', findWorkflowArtifacts('reports').proposal_manifest);
    if (!allowUnmanifested) {
      if (!manifestPath) throw new Error('Missing proposal manifest for prepared run. Run proposal-manifest first or pass --manifest path.');
      assertPreparedManifest({
        manifest: loadJson(manifestPath),
        manifestPath,
        preparedRun: run,
        preparedPath: fromPrepared,
      });
    }
    assertNoPendingDrift(flags, { operation: 'propose --execute --from-prepared' });
    run = await executeProposalRun({
      run,
      taxonomy,
      snapshot,
      report,
      openRouterApiKey: process.env.OPENROUTER_API_KEY,
      geminiApiKey: process.env.GEMINI_API_KEY,
      log,
    });
    run.source_prepared_run_path = fromPrepared;
    run.execution = {
      from_prepared: true,
      source_prepared_run_path: fromPrepared,
      executed_at: new Date().toISOString(),
    };
    writeProposalRun(out, run);
    log(`Proposal run: ${out}`);
    log(`Executed from prepared run: ${fromPrepared}`);
    if (!allowUnmanifested) log(`Validated manifest: ${manifestPath}`);
    if (allowUnmanifested) log('Manifest validation was bypassed with --allow-unmanifested.');
    log(`Status: ${run.status}`);
    log(`Items: ${run.proposals.length}`);
    return run;
  }

  const candidates = selectProposalCandidates(report, snapshot, { limit, issue, missingFacets, ids });

  let run = buildProposalRun({
    candidates,
    taxonomy,
    provider,
    model,
    includeImages,
    maxImageBytes,
  });
  run.selection = {
    limit,
    issue: issue || null,
    missing_facets: missingFacets,
    ids,
  };

  if (execute) {
    assertNoPendingDrift(flags, { operation: 'propose --execute' });
    run = await executeProposalRun({
      run,
      taxonomy,
      snapshot,
      report,
      openRouterApiKey: process.env.OPENROUTER_API_KEY,
      geminiApiKey: process.env.GEMINI_API_KEY,
      log,
    });
  }

  writeProposalRun(out, run);
  log(`Proposal run: ${out}`);
  log(`Status: ${run.status}`);
  log(`Items: ${run.proposals.length}`);
  if (!execute) {
    log('No AI calls were made. Pass --execute to call the configured provider.');
  }
  return run;
}

function manualProposeCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const inputPath = optionalString(flags, 'input', '');
  if (!inputPath) throw new Error('Pass --input path to a manual observation JSON file.');
  const latest = findLatestReportPaths('reports');
  const auditPath = optionalString(flags, 'audit', latest.auditPath);
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  if (!auditPath) throw new Error('Missing audit report. Run audit first or pass --audit path.');
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const input = loadJson(inputPath);
  const observations = Array.isArray(input) ? input : input.observations || [];
  if (!observations.length) throw new Error('Manual observation file must contain an observations array.');
  const run = buildManualProposalRun({
    observations,
    taxonomy,
    snapshot: loadJson(snapshotPath),
    report: loadJson(auditPath),
    provider: optionalString(flags, 'provider', input.provider || 'codex-manual'),
    model: optionalString(flags, 'model', input.model || 'codex-visual-review'),
    source: input.source || 'manual',
  });
  const out = optionalString(flags, 'out', `reports/eagle-ai-proposal-run-manual-${stamp()}.json`);
  writeProposalRun(out, run);
  log(`Manual proposal run: ${out}`);
  log(`Items: ${run.proposals.length}`);
  log('No Eagle metadata was changed.');
  return run;
}

function searchCommand(flags, { positional = [], log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');

  const query = optionalString(flags, 'query', positional.join(' ')).trim();
  const proposalPaths = proposalPathsFromFlags(flags);
  const proposalRuns = proposalPaths.map(path => loadJson(path));
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const index = buildSearchIndex({
    snapshot: loadJson(snapshotPath),
    proposalRuns,
    includePending: booleanFlag(flags, 'include-pending', false),
    taxonomy,
  });
  const results = searchIndex(index, {
    query,
    limit: optionalInt(flags, 'limit', 20),
    requireAllTerms: booleanFlag(flags, 'all', false),
    tags: optionalList(flags, 'tag'),
    safeTags: optionalList(flags, 'safe-tag'),
    reviewTags: optionalList(flags, 'review-tag'),
    facets: optionalList(flags, 'facet'),
  });

  log(formatSearchResults(results, { query }));
  if (proposalPaths.length === 1) log(`\nUsing proposal metadata: ${proposalPaths[0]}`);
  else if (proposalPaths.length > 1) log(`\nUsing proposal metadata: ${proposalPaths.length} reviewed runs`);
  return results;
}

function searchIndexCommand(flags, { log = console.log } = {}) {
  const latest = findLatestReportPaths('reports');
  const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
  if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');

  const proposalPaths = proposalPathsFromFlags(flags);
  const proposalRuns = proposalPaths.map(path => loadJson(path));
  const taxonomyPath = optionalString(flags, 'taxonomy', 'metadata/taxonomy.json');
  const taxonomy = loadTaxonomy(taxonomyPath);
  const includePending = booleanFlag(flags, 'include-pending', false);
  const index = buildSearchIndex({
    snapshot: loadJson(snapshotPath),
    proposalRuns,
    includePending,
    taxonomy,
  });
  const report = buildSearchIndexReport({
    index,
    snapshotPath,
    proposalPaths,
    taxonomyPath,
    includePending,
    topLimit: optionalInt(flags, 'top-limit', 25),
  });
  const out = optionalString(flags, 'out', 'reports/eagle-search-index-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeSearchIndexReport({ report, out, markdownOut });
  log(`Search index JSON: ${out}`);
  log(`Search index report: ${markdownOut}`);
  log(`Documents: ${report.summary.document_count}`);
  log(`With enriched tags: ${report.summary.with_enriched_tags_count}`);
  log(`With facets: ${report.summary.with_facets_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return report;
}

function searchEvalCommand(flags, { log = console.log } = {}) {
  const latestWorkflow = findWorkflowArtifacts('reports');
  const explicitSearchIndexPath = optionalString(flags, 'search-index', '');
  const searchIndexPath = explicitSearchIndexPath || (booleanFlag(flags, 'rebuild', false) ? '' : latestWorkflow.search_index);
  let index = [];
  let sourceArtifacts = {};

  if (searchIndexPath) {
    const indexReport = loadJson(searchIndexPath);
    index = Array.isArray(indexReport.documents) ? indexReport.documents : [];
    sourceArtifacts = {
      ...(indexReport.source_artifacts || {}),
      search_index: searchIndexPath,
    };
  } else {
    const latest = findLatestReportPaths('reports');
    const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
    if (!snapshotPath) throw new Error('Missing baseline snapshot. Run audit first or pass --snapshot path.');
    const proposalPaths = proposalPathsFromFlags(flags);
    const proposalRuns = proposalPaths.map(path => loadJson(path));
    const taxonomyPath = optionalString(flags, 'taxonomy', 'metadata/taxonomy.json');
    const taxonomy = loadTaxonomy(taxonomyPath);
    index = buildSearchIndex({
      snapshot: loadJson(snapshotPath),
      proposalRuns,
      includePending: booleanFlag(flags, 'include-pending', false),
      taxonomy,
    });
    sourceArtifacts = {
      snapshot: snapshotPath,
      proposals: proposalPaths.length === 1 ? proposalPaths[0] : proposalPaths,
      proposal_paths: proposalPaths,
      taxonomy: taxonomyPath,
      include_pending: booleanFlag(flags, 'include-pending', false),
    };
  }

  const suitePath = optionalString(flags, 'suite', 'metadata/search-eval-queries.json');
  const suite = loadSearchEvalSuite(suitePath);
  const report = buildSearchEvaluation({
    index,
    suite,
    sourceArtifacts: {
      ...sourceArtifacts,
      suite: suitePath,
    },
    resultLimit: optionalInt(flags, 'result-limit', 5),
  });
  const out = optionalString(flags, 'out', 'reports/eagle-search-eval-current.json');
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));

  writeSearchEvaluation({ report, out, markdownOut });
  log(`Search evaluation JSON: ${out}`);
  log(`Search evaluation report: ${markdownOut}`);
  log(`Queries: ${report.summary.query_count}`);
  log(`Warnings: ${report.summary.warning_count}`);
  log('No Eagle or Supabase metadata was changed.');
  return report;
}

async function applyCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const shouldApply = booleanFlag(flags, 'apply', false);
  const explicitProposalPath = optionalString(flags, 'proposals', '');
  if (shouldApply && !explicitProposalPath) {
    throw new Error('Pass --proposals path when using --apply so the reviewed Eagle write target is explicit.');
  }
  if (shouldApply) {
    assertNoPendingDrift(flags, { operation: 'apply --apply' });
  }
  const proposalPath = explicitProposalPath || findLatestProposalPath('reports');
  if (!proposalPath) throw new Error('No proposal run found. Pass --proposals path to a proposal run JSON file.');
  const approvedOnly = !booleanFlag(flags, 'all', false);
  const out = optionalString(flags, 'out', `reports/eagle-apply-plan-${stamp()}.json`);
  const run = loadProposalRun(proposalPath);
  const plan = planApplyFromProposalRun(run, { approvedOnly });
  log(`Using proposal run: ${proposalPath}`);

  if (!shouldApply) {
    writeJson(out, plan);
    log(`Dry-run apply plan: ${out}`);
    log(`Planned items: ${plan.summary.planned_count}`);
    log(`Skipped items: ${plan.summary.skipped_count}`);
    return plan;
  }

  if (!approvedOnly) {
    throw new Error('Refusing non-reviewed apply. Remove --all and apply approved proposals only.');
  }

  const result = await applyPlanToEagle(plan, { log });
  writeJson(out, result);
  log(`Apply log: ${out}`);
  log(`Applied items: ${result.summary.applied_count}`);
  return result;
}

async function cleanupApplyCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const shouldApply = booleanFlag(flags, 'apply', false);
  const explicitPlanPath = optionalString(flags, 'cleanup-plan', optionalString(flags, 'plan', ''));
  if (shouldApply && !explicitPlanPath) {
    throw new Error('Pass --cleanup-plan path when using --apply so the reviewed cleanup write target is explicit.');
  }
  if (shouldApply) {
    assertNoPendingDrift(flags, { operation: 'cleanup-apply --apply' });
  }
  const latest = findWorkflowArtifacts('reports');
  const cleanupPlanPath = explicitPlanPath || latest.cleanup_plan;
  if (!cleanupPlanPath) throw new Error('No cleanup plan found. Pass --cleanup-plan path to a reviewed cleanup plan JSON file.');
  const out = optionalString(flags, 'out', `reports/eagle-cleanup-apply-${shouldApply ? 'log' : 'plan'}-${stamp()}.json`);
  const reviewedCleanup = loadJson(cleanupPlanPath);
  const plan = planApplyFromCleanupPlan(reviewedCleanup);
  log(`Using cleanup plan: ${cleanupPlanPath}`);

  if (!shouldApply) {
    writeJson(out, plan);
    log(`Dry-run cleanup apply plan: ${out}`);
    log(`Planned items: ${plan.summary.planned_count}`);
    log(`Pending decisions: ${plan.summary.pending_decision_count || 0}`);
    log(`Tags to add: ${plan.summary.cleanup_add_tag_count || 0}`);
    log(`Tags to remove: ${plan.summary.cleanup_remove_tag_count || 0}`);
    return plan;
  }

  if ((plan.summary.pending_decision_count || 0) > 0 && !booleanFlag(flags, 'allow-pending-cleanup', false)) {
    throw new Error(`Refusing cleanup-apply --apply: ${plan.summary.pending_decision_count} cleanup decisions are still pending in ${cleanupPlanPath}. Resolve them first, or pass --allow-pending-cleanup to apply only approved/edited operations.`);
  }
  if (reviewedCleanup.suggested_review_only === true) {
    throw new Error('Refusing cleanup-apply --apply: cleanup plan is a suggested preview, not a human-reviewed cleanup plan. Edit decisions deliberately and regenerate the cleanup plan without suggested_review_only before writing to Eagle.');
  }

  const result = await applyCleanupPlanToEagle(plan, { log });
  writeJson(out, result);
  log(`Cleanup apply log: ${out}`);
  log(`Applied items: ${result.summary.applied_count}`);
  log(`Tags added: ${result.summary.applied_tag_count || 0}`);
  log(`Tags removed: ${result.summary.removed_tag_count || 0}`);
  return result;
}

function reviewCommand(flags, { log = console.log } = {}) {
  const proposalPath = optionalString(flags, 'proposals', findLatestProposalPath('reports'));
  if (!proposalPath) throw new Error('No proposal run found. Pass --proposals path to a proposal run JSON file.');
  const approveSafe = booleanFlag(flags, 'approve-safe', false);
  const rejectBlocked = booleanFlag(flags, 'reject-blocked', false);
  const approveIds = optionalString(flags, 'approve', '');
  const rejectIds = optionalString(flags, 'reject', '');
  const editsPath = optionalString(flags, 'edits', '');
  const note = optionalString(flags, 'note', '');
  const promoteReviewTags = booleanFlag(flags, 'promote-review-tags', false);
  const out = optionalString(flags, 'out', proposalPath.replace(/\.json$/, '-reviewed.json'));
  const run = loadReviewRun(proposalPath);
  const reviewEdits = editsPath ? loadJson(editsPath) : [];
  const reviewed = reviewProposalRun(run, {
    approveSafe,
    rejectBlocked,
    approveIds,
    rejectIds,
    reviewEdits,
    note,
    promoteReviewTags,
  });
  writeReviewRun(out, reviewed);
  log(`Using proposal run: ${proposalPath}`);
  log(`Reviewed proposal run: ${out}`);
  log(`Approved: ${reviewed.review_summary.approved}`);
  log(`Rejected: ${reviewed.review_summary.rejected}`);
  log(`Pending: ${reviewed.review_summary.pending}`);
  log(`Skipped: ${reviewed.review_summary.skipped}`);
  log(`Edited: ${reviewed.review_summary.edited}`);
  return reviewed;
}

function reviewExportCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const proposalPath = optionalString(flags, 'proposals', findLatestProposalPath('reports'));
  if (!proposalPath) throw new Error('Pass --proposals path to a proposal run JSON file.');
  const qualityPath = optionalString(flags, 'quality', findMatchingProposalQualityPath(proposalPath));
  const out = optionalString(flags, 'out', `reports/eagle-review-packet-${stamp()}.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const includeImages = booleanFlag(flags, 'include-images', false);
  const packet = buildReviewPacket({
    run: loadJson(proposalPath),
    qualityReport: qualityPath ? loadJson(qualityPath) : null,
    statuses: optionalList(flags, 'status'),
    limit: optionalInt(flags, 'limit', 100),
    includeImages,
    libraryPath: optionalString(flags, 'library-path', process.env.EAGLE_LIBRARY_PATH || ''),
  });
  writeReviewPacket({ packet, out, markdownOut });
  log(`Review packet JSON: ${out}`);
  log(`Review packet report: ${markdownOut}`);
  log(`Items: ${packet.summary.item_count}`);
  log(`Editable entries: ${packet.summary.edit_count}`);
  if (!qualityPath) log('No proposal quality report was found. Pass --quality for issue/recommendation context.');
  return packet;
}

function proposalReportCommand(flags, { log = console.log } = {}) {
  const proposalPath = optionalString(flags, 'proposals', findLatestProposalPath('reports'));
  if (!proposalPath) throw new Error('Pass --proposals path to a proposal run JSON file.');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  const report = auditProposalRun({
    run: loadJson(proposalPath),
    taxonomy,
  });
  const out = optionalString(flags, 'out', proposalPath.replace(/\.json$/, '-quality.json'));
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  writeProposalQualityReport({ report, out, markdownOut });
  log(`Proposal quality JSON: ${out}`);
  log(`Proposal quality report: ${markdownOut}`);
  log(`Items: ${report.summary.item_count}`);
  log(`Ready for apply dry-run: ${report.summary.ready_for_apply_count}`);
  log(`Needs human review: ${report.summary.human_review_count}`);
  log(`Items with errors: ${report.summary.error_item_count}`);
  return report;
}

function proposalManifestCommand(flags, { log = console.log } = {}) {
  const proposalPath = optionalString(flags, 'proposals', findLatestProposalPath('reports'));
  if (!proposalPath) throw new Error('Pass --proposals path to a proposal run JSON file.');
  const manifest = buildProposalManifest({
    run: loadJson(proposalPath),
    proposalPath,
    includeImagePreviews: booleanFlag(flags, 'include-image-previews', false),
    promptPreviewChars: optionalInt(flags, 'prompt-preview-chars', 280),
  });
  const out = optionalString(flags, 'out', proposalPath.replace(/\.json$/, '-manifest.json'));
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  writeProposalManifest({ manifest, out, markdownOut });
  log(`Proposal manifest JSON: ${out}`);
  log(`Proposal manifest report: ${markdownOut}`);
  log(`Items: ${manifest.summary.item_count}`);
  log(`Prompts available: ${manifest.summary.prompt_count}`);
  log(`Images available: ${manifest.summary.image_available_count}/${manifest.summary.image_requested_count}`);
  log('No AI calls were made. No Eagle or Supabase metadata was changed.');
  return manifest;
}

function proposalExecutionPlanCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const reportDir = optionalString(flags, 'reports', 'reports');
  const workflow = findWorkflowArtifacts(reportDir);
  const explicitPreparedPath = optionalString(flags, 'from-prepared', optionalString(flags, 'prepared', ''));
  const optional = booleanFlag(flags, 'optional', false);
  const preparedPath = explicitPreparedPath || workflow.prepared_proposal || workflow.proposal || '';
  if (!preparedPath) {
    if (optional) {
      log('No prepared proposal run found; skipped proposal execution plan refresh.');
      return { skipped: true, reason: 'missing_prepared_run' };
    }
    throw new Error('Pass --from-prepared path to a prepared proposal run JSON file.');
  }

  const preparedRun = loadJson(preparedPath);
  const proposalEntries = Array.isArray(preparedRun.proposals) ? preparedRun.proposals : [];
  const isPreparedRun = preparedRun.status === 'prepared' && !proposalEntries.some(entry => entry.proposal);
  if (!explicitPreparedPath && !isPreparedRun) {
    if (optional) {
      log(`Latest proposal run ${preparedPath} is not prepared-only; skipped proposal execution plan refresh.`);
      return { skipped: true, reason: 'latest_proposal_not_prepared', proposal_path: preparedPath };
    }
    throw new Error(`Latest proposal run ${preparedPath} is not prepared-only. Pass --from-prepared explicitly to inspect it anyway.`);
  }
  const allowUnmanifested = booleanFlag(flags, 'allow-unmanifested', false);
  const manifestPath = optionalString(flags, 'manifest', workflow.proposal_manifest || '');
  const manifest = manifestPath ? loadJson(manifestPath) : null;
  const executionOut = optionalString(flags, 'execute-out', executedProposalPath(preparedPath));
  const normalizedReportDir = reportDir.replace(/\/$/, '') || 'reports';
  const out = optionalString(flags, 'out', `${normalizedReportDir}/eagle-proposal-execution-plan-current.json`);
  const markdownOut = optionalString(flags, 'markdown-out', out.replace(/\.json$/, '.md'));
  const drift = buildDriftExecutionBlockers({ reportDir });
  const plan = buildProposalExecutionPlan({
    preparedRun,
    preparedPath,
    manifest,
    manifestPath,
    outputPath: executionOut,
    env: process.env,
    pendingDriftDecisionCount: drift.pendingCount,
    extraBlockers: drift.blockers,
    allowUnmanifested,
  });

  writeProposalExecutionPlan({ plan, out, markdownOut });
  log(`Proposal execution plan JSON: ${out}`);
  log(`Proposal execution plan report: ${markdownOut}`);
  log(`Ready: ${plan.ready ? 'yes' : 'no'}`);
  log(`Blockers: ${plan.blockers.length}`);
  log('No AI calls were made. No Eagle or Supabase metadata was changed.');
  return plan;
}

async function publishCommand(flags, { log = console.log } = {}) {
  loadDotenv('.env');
  const config = supabaseConfig();
  const kind = optionalString(flags, 'kind', flags._kind || '');
  const write = booleanFlag(flags, 'write', false);
  const out = optionalString(flags, 'out', `reports/eagle-publish-${kind || 'bundle'}-${stamp()}.json`);
  const latest = findLatestReportPaths('reports');
  const taxonomy = loadTaxonomy(optionalString(flags, 'taxonomy', 'metadata/taxonomy.json'));
  let payload;

  if (kind === 'taxonomy') {
    payload = { kind, rows: { eagle_taxonomies: buildTaxonomyPublishRows(taxonomy) } };
  } else if (kind === 'audit') {
    const auditPath = optionalString(flags, 'audit', latest.auditPath);
    const snapshotPath = optionalString(flags, 'snapshot', latest.snapshotPath);
    if (!auditPath || !snapshotPath) throw new Error('Missing audit or snapshot artifact. Run audit first or pass --audit and --snapshot.');
    const auditArtifact = readJsonArtifact(auditPath);
    const snapshotArtifact = readJsonArtifact(snapshotPath);
    const auditRows = buildAuditPublishRows({
      report: auditArtifact.data,
      artifactPath: auditPath,
      artifactSha256: auditArtifact.sha256,
      artifactBytes: auditArtifact.bytes,
      taxonomy,
      includeItems: !booleanFlag(flags, 'summary-only', false),
    });
    payload = {
      kind,
      rows: {
        eagle_metadata_snapshots: buildSnapshotPublishRows({
          snapshot: snapshotArtifact.data,
          artifactPath: snapshotPath,
          artifactSha256: snapshotArtifact.sha256,
          artifactBytes: snapshotArtifact.bytes,
          taxonomy,
        }),
        eagle_metadata_audits: auditRows.audit,
        eagle_metadata_audit_items: auditRows.items,
      },
    };
  } else if (kind === 'proposals') {
    const explicitProposalPath = optionalString(flags, 'proposals', '');
    if (write && !explicitProposalPath) {
      throw new Error('Pass --proposals path when using --write so the Supabase publish artifact is explicit.');
    }
    const proposalPath = explicitProposalPath || findLatestProposalPath('reports');
    if (!proposalPath) throw new Error('No proposal run found. Pass --proposals path for proposal publishing.');
    const proposalArtifact = readJsonArtifact(proposalPath);
    const proposalRows = buildProposalPublishRows({
      run: proposalArtifact.data,
      artifactPath: proposalPath,
      artifactSha256: proposalArtifact.sha256,
      artifactBytes: proposalArtifact.bytes,
    });
    payload = {
      kind,
      rows: {
        eagle_ai_proposal_runs: proposalRows.run,
        eagle_ai_proposals: proposalRows.proposals,
        eagle_ai_proposal_tags: proposalRows.proposalTags,
      },
    };
  } else if (kind === 'apply-log' || kind === 'apply') {
    const applyLogPath = optionalString(flags, 'apply-log', optionalString(flags, 'apply-plan', ''));
    if (!applyLogPath) throw new Error('Pass --apply-log path for apply-log publishing.');
    const applyLogArtifact = readJsonArtifact(applyLogPath);
    payload = {
      kind: 'apply-log',
      rows: {
        eagle_apply_logs: buildApplyLogPublishRows({
          applyLog: applyLogArtifact.data,
          artifactPath: applyLogPath,
          artifactSha256: applyLogArtifact.sha256,
          artifactBytes: applyLogArtifact.bytes,
        }),
      },
    };
  } else {
    throw new Error('Pass --kind taxonomy, --kind audit, --kind proposals, or --kind apply-log.');
  }

  writeJson(out, payload);
  log(`Publish payload: ${out}`);
  if (!write) {
    log('Dry run only. Apply the schema, then pass --write to insert rows into Supabase.');
    return payload;
  }

  const doctor = await metadataDoctor(config);
  const missing = doctor.tables.filter(table => table.table !== 'eagle_items' && !table.ok);
  if (missing.length > 0) {
    throw new Error(`Metadata tables are not ready: ${missing.map(item => item.table).join(', ')}. Run node bin/eagle-kit.js schema --print and apply it first.`);
  }

  if (payload.rows.eagle_taxonomies) {
    await insertRows('eagle_taxonomies', payload.rows.eagle_taxonomies, config);
  }
  if (payload.rows.eagle_metadata_snapshots) {
    const snapshotRows = await insertRows('eagle_metadata_snapshots', payload.rows.eagle_metadata_snapshots, config);
    const snapshotId = snapshotRows[0]?.id || null;
    if (payload.rows.eagle_metadata_audits) {
      payload.rows.eagle_metadata_audits[0].snapshot_id = snapshotId;
    }
  }
  if (payload.rows.eagle_metadata_audits) {
    const auditRows = await insertRows('eagle_metadata_audits', payload.rows.eagle_metadata_audits, config);
    const auditId = auditRows[0]?.id || null;
    const items = (payload.rows.eagle_metadata_audit_items || []).map(item => ({ ...item, audit_id: auditId }));
    if (items.length) await insertRows('eagle_metadata_audit_items', items, { ...config, returning: 'minimal' });
  }
  if (payload.rows.eagle_ai_proposal_runs) {
    const runRows = await insertRows('eagle_ai_proposal_runs', payload.rows.eagle_ai_proposal_runs, config);
    const runId = runRows[0]?.id || null;
    const proposals = (payload.rows.eagle_ai_proposals || []).map(item => ({ ...item, run_id: runId }));
    const proposalRows = proposals.length ? await insertRows('eagle_ai_proposals', proposals, config) : [];
    const proposalTags = (payload.rows.eagle_ai_proposal_tags || [])
      .map(tag => {
        const proposalId = proposalRows[tag.proposal_index]?.id || null;
        const { proposal_index, ...row } = tag;
        return { ...row, proposal_id: proposalId };
      })
      .filter(tag => tag.proposal_id);
    if (proposalTags.length) await insertRows('eagle_ai_proposal_tags', proposalTags, { ...config, returning: 'minimal' });
  }
  if (payload.rows.eagle_apply_logs) {
    await insertRows('eagle_apply_logs', payload.rows.eagle_apply_logs, { ...config, returning: 'minimal' });
  }
  log('Published to Supabase.');
  return payload;
}

function showHelp(log = console.log) {
  log(`eagle-kit

Commands:
  doctor                            Check Eagle, Supabase, reports, library fallback, and AI readiness
  status                            Summarize workflow artifacts, gates, and next safe actions
  schema --print                   Print Supabase SQL for metadata/audit/proposal tables
  schema --out path                 Write Supabase SQL to a file
  schema-apply                      Check/apply the metadata workflow migration with psql
  sync                              Mirror Eagle metadata into Supabase; dry-run by default
  sync-diff                         Compare current Eagle metadata with latest baseline snapshot
  audit                             Snapshot and audit current Supabase eagle_items metadata
  tag-inventory                     Summarize existing Eagle-visible tags by usefulness/review bucket
  description-audit                 Summarize existing Eagle annotations/descriptions and enrichment targets
  enrichment-plan                   Rank no-write proposal/cleanup batches from current audit evidence
  propose                           Prepare proposal-only AI enrichment prompts; no model call by default
  manual-propose --input path        Import human/Codex visual observations as proposal-only metadata
  proposal-manifest [--proposals path]
                                    Audit prepared proposal prompts/images before model execution
  proposal-execution-plan --from-prepared path
                                    Write dry-run readiness report for executing a prepared batch
  proposal-report [--proposals path] Audit proposal quality before review/apply
  audit-bundle                      Write one read-only audit front page across status, search, cleanup, and proposals
  review-export [--proposals path]   Build editable proposal review packet
  review [--proposals path]          Review proposal run gates; can approve safe proposals
  apply [--proposals path]           Dry-run reviewed additive apply plan; pass --apply with explicit --proposals to write to Eagle
  publish --kind audit              Build dry-run Supabase publish payload; pass --write to insert
  search "query"                    Search baseline plus reviewed proposal metadata
  search-index                      Write a no-write local search index artifact
  search-eval                       Evaluate representative searches against the local index
  taxonomy                         Print taxonomy summary
  taxonomy-suggest                  Build reviewable taxonomy candidate report from latest audit
  cleanup-plan                      Build no-write review plan for legacy tag cleanup
  cleanup-review                    Group pending cleanup decisions for easier no-write review
  cleanup-impact                    Summarize cleanup apply impact and risk without writing
  cleanup-apply                     Dry-run reviewed cleanup tag changes; pass --apply with explicit --cleanup-plan to write to Eagle
  drift-review                      Build no-write review packet for Eagle/Supabase drift

Audit options:
  --limit N                        Maximum rows to read
  --page-size N                    Supabase page size
  --taxonomy path                  Taxonomy JSON path
  --snapshot-out path              Baseline snapshot JSON output
  --out path                       Audit JSON output
  --markdown-out path              Markdown report output

Sync options:
  --source auto|files|api           Metadata source; auto tries Eagle API then library files
  --limit N                        Maximum items to scan
  --offset N                       Offset into source list
  --page-size N                    Supabase upsert batch size when writing
  --check-only                     Scan one item and do not write
  --write                          Upsert into Supabase eagle_items
  --allow-pending-drift            Allow write despite unresolved drift-review decisions
  --include-rows                   Include every normalized row in the sync artifact
  --out path                       Sync plan/log output

Sync diff options:
  --snapshot path                  Baseline snapshot JSON path
  --source auto|files|api          Metadata source
  --limit N                        Maximum items to scan; defaults high for full diff
  --include-deleted                Compare deleted/local archived items too
  --preview-limit N                Maximum added/removed/changed entries in report
  --markdown-out path              Markdown drift report output

Doctor options:
  --json                           Print machine-readable readiness report
  --timeout-ms N                   Eagle API timeout

Status options:
  --reports path                    Reports directory
  --json                            Print machine-readable workflow status
  --no-doctor                       Read local artifacts only; skip Eagle/Supabase checks
  --timeout-ms N                    Eagle API timeout when doctor is enabled
  --out path                        Workflow status JSON output
  --markdown-out path               Markdown workflow status output

Audit bundle options:
  --reports path                    Reports directory
  --no-doctor                       Read local artifacts only; skip Eagle/Supabase checks
  --timeout-ms N                    Eagle API timeout when doctor is enabled
  --out path                        Audit bundle JSON output
  --markdown-out path               Markdown audit bundle output

Schema apply options:
  --migration path                  Migration SQL path; defaults to latest eagle metadata workflow migration
  --db-url-env NAME                 Env var containing the Postgres URL; defaults to SUPABASE_DB_URL then DATABASE_URL
  --psql-bin path                   psql binary; defaults to psql or PSQL_BIN
  --apply                           Actually run psql; default is readiness dry-run only

Taxonomy options:
  --validate                       Validate taxonomy references
  --audit path                     Audit JSON path for taxonomy-suggest
  --min-count N                    Minimum occurrence count for candidates
  --limit N                        Maximum candidates per section
  --markdown-out path              Markdown candidate report output

Tag inventory options:
  --audit path                     Audit JSON path; defaults to latest report
  --taxonomy path                  Taxonomy JSON path
  --top-limit N                    Maximum tags per Markdown section
  --out path                       Tag inventory JSON output
  --markdown-out path              Markdown tag inventory output

Description audit options:
  --snapshot path                  Baseline snapshot JSON path; defaults to latest report
  --audit path                     Audit JSON path; defaults to latest report
  --min-chars N                    Minimum useful description length; default 80
  --ideal-chars N                  Ideal detail threshold for visual specificity checks; default 160
  --long-chars N                   Very long description threshold; default 900
  --top-limit N                    Maximum items per Markdown queue
  --out path                       Description audit JSON output
  --markdown-out path              Markdown description audit output

Enrichment plan options:
  --audit path                     Audit JSON path; defaults to latest report
  --description-audit path         Description audit JSON path; defaults to latest
  --tag-inventory path             Tag inventory JSON path; defaults to latest
  --search-eval path               Search evaluation JSON path; defaults to latest
  --batch-size N                   Number of item ids to include in proposal commands
  --top-limit N                    Maximum candidate ids/samples per batch
  --out path                       Enrichment plan JSON output
  --markdown-out path              Markdown enrichment plan output

Cleanup plan options:
  --audit path                     Audit JSON path; defaults to latest report
  --taxonomy path                  Taxonomy JSON path
  --limit N                        Maximum cleanup items in review packet
  --edits path                     Edited cleanup decisions JSON; accepts {edits:[...]} or an edited cleanup plan
  --approve-low-risk               Mark taxonomy-controlled low-risk replacements approved in the no-write review artifact
  --out path                       Cleanup plan JSON output
  --markdown-out path              Markdown cleanup review output

Cleanup review options:
  --cleanup-plan path              Cleanup plan JSON; defaults to latest
  --plan path                      Alias for --cleanup-plan
  --taxonomy path                  Taxonomy JSON path for controlled suggestions
  --sample-limit N                 Sample items per grouped decision
  --include-images                 Include local Eagle image paths/previews for sample items
  --library-path path              Eagle .library path for resolving image previews
  --accept-suggestions             Copy suggested decisions into group_decisions for no-write preview only
  --min-confidence N               Minimum suggestion confidence for --accept-suggestions
  --out path                       Grouped cleanup review JSON output
  --markdown-out path              Markdown grouped cleanup review output

Cleanup impact options:
  --cleanup-plan path              Cleanup plan JSON; defaults to latest
  --plan path                      Alias for --cleanup-plan
  --apply-plan path                Cleanup apply plan/log JSON; defaults to latest
  --out path                       Cleanup impact JSON output
  --markdown-out path              Markdown cleanup impact output

Cleanup apply options:
  --cleanup-plan path              Reviewed cleanup plan JSON; defaults to latest for dry-run only
  --plan path                      Alias for --cleanup-plan
  --apply                          Write reviewed cleanup tag changes to Eagle
  --allow-pending-cleanup          Allow write with pending cleanup decisions, applying only approved/edited operations
  --allow-pending-drift            Allow write despite unresolved drift-review decisions
  --out path                       Output dry-run/apply log JSON

Drift review options:
  --diff path                      Sync drift JSON path; defaults to latest drift report
  --evidence-diff path             Optional full sync-diff JSON used to support safe suggestions
  --edits path                     Edited decisions JSON; accepts {edits:[...]} or an edited drift review
  --accept-safe-suggestions         Resolve only low-risk suggested decisions in the no-write review artifact
  --out path                       Drift review JSON output
  --markdown-out path              Markdown drift review output

Proposal options:
  --audit path                      Audit JSON path (defaults to latest report)
  --snapshot path                   Baseline snapshot JSON path (defaults to latest report)
  --limit N                         Number of weak items to prepare
  --issue name                      Restrict candidates to one audit issue
  --missing-facet name[,name]        Restrict candidates to items missing one of these facets
  --ids id[,id]                     Restrict candidates to exact Eagle item ids, preserving this order
  --from-prepared path              Execute an already-audited prepared proposal run verbatim
  --manifest path                   Manifest required by --from-prepared; defaults to matching current manifest
  --allow-unmanifested              Deliberately execute --from-prepared without manifest validation
  --provider openrouter|gemini      AI provider; defaults to openrouter
  --model google/gemini-3.5-flash   Model id
  --include-images                  Include local image paths and image data when executing
  --execute                         Actually call the model; otherwise prepare prompts only
  --allow-pending-drift             Allow live execution despite unresolved drift-review decisions
  --out path                        Output proposal run JSON

Proposal report options:
  --proposals path                  Proposal run JSON path
  --taxonomy path                   Taxonomy JSON path
  --markdown-out path               Markdown quality report output

Proposal manifest options:
  --proposals path                  Proposal run JSON path
  --out path                        Manifest JSON output
  --markdown-out path               Markdown manifest output
  --include-image-previews          Add image embeds and prompt previews to the Markdown manifest
  --prompt-preview-chars N          Prompt preview length for image-preview manifests

Proposal execution plan options:
  --from-prepared path              Prepared proposal run JSON path; defaults to latest active proposal
  --prepared path                   Alias for --from-prepared
  --manifest path                   Proposal manifest JSON path; defaults to matching current manifest
  --execute-out path                Output path the live execution command would write
  --optional                        Skip successfully if no latest prepared-only proposal exists
  --allow-unmanifested              Deliberately bypass manifest validation in the plan
  --reports path                    Reports directory
  --out path                        Execution plan JSON output
  --markdown-out path               Markdown execution plan output

Review export options:
  --proposals path                  Proposal run JSON path
  --quality path                    Proposal quality JSON path
  --status value[,value]            Filter by proposal status
  --limit N                         Maximum items in review packet
  --include-images                  Include local Eagle image paths/previews when available
  --library-path path               Eagle .library path for resolving image previews
  --out path                        Editable review packet JSON output
  --markdown-out path               Markdown review packet output

Review options:
  --proposals path                  Proposal run JSON path
  --approve-safe                    Approve only proposals that need no human review
  --approve EAGLE_ID[,EAGLE_ID]     Explicitly approve proposal ids
  --reject EAGLE_ID[,EAGLE_ID]      Explicitly reject proposal ids
  --edits path                      Review edit JSON with an edits array
  --promote-review-tags             Move review_tags into safe_auto_tags for explicitly approved ids
  --out path                        Reviewed proposal output

Manual proposal input:
  {
    "source": "codex-visual-review",
    "observations": [
      { "eagle_id": "...", "response": { "description": "...", "search_tags": [], "confidence": 0.8, "review_needed": true } }
    ]
  }

Apply options:
  --proposals path                  Proposal run JSON
  --approve-safe                    For review: approve only no-review-needed safe proposals
  --reject-blocked                  For review: reject proposals that only contain blocked tags
  --approve id1,id2                 For review: explicitly approve proposal ids
  --reject id1,id2                  For review: explicitly reject proposal ids
  --promote-review-tags             For explicit approve: move review_tags into safe_auto_tags
  --note text                       For review: reviewer note
  --apply                           Write approved additive tags to Eagle
  --allow-pending-drift             Allow write despite unresolved drift-review decisions
  --out path                        Output dry-run/apply log JSON

Publish options:
  --kind taxonomy|audit|proposals|apply-log
                                    Artifact type to publish
  --proposals path                  Proposal artifact; defaults to latest for dry-run proposal publishing, required with --write
  --apply-log path                  Apply plan/log JSON path for apply-log publishing
  --write                           Insert into Supabase; default is dry-run payload only
  --summary-only                    For audit: do not include per-item audit rows

Search options:
  --snapshot path                   Baseline snapshot JSON path
  --taxonomy path                   Taxonomy JSON path for classifying existing Eagle tags into facets
  --proposals path                  Comma-separated proposal run JSON paths; defaults to all reviewed runs
  --no-proposals                    Search baseline only
  --limit N                         Maximum results
  --all                             Require all query terms to match
  --tag tag1,tag2                   Require exact Eagle/enriched tags
  --safe-tag tag1,tag2              Require exact reviewed safe tags
  --review-tag tag1,tag2            Require exact retained review-only tags
  --facet facet:value               Require a baseline or enriched facet value

Search index options:
  --snapshot path                   Baseline snapshot JSON path
  --taxonomy path                   Taxonomy JSON path
  --proposals path                  Comma-separated proposal run JSON paths; defaults to all reviewed runs
  --no-proposals                    Build from baseline only
  --include-pending                 Include pending proposal metadata in the index
  --top-limit N                     Number of top tags/facets in summary
  --out path                        Search index JSON output
  --markdown-out path               Markdown search index report output

Search eval options:
  --search-index path               Search index JSON path; defaults to latest
  --rebuild                         Rebuild from snapshot/proposals instead of latest search index
  --suite path                      Query suite JSON path
  --snapshot path                   Baseline snapshot JSON path when rebuilding
  --taxonomy path                   Taxonomy JSON path when rebuilding
  --proposals path                  Comma-separated proposal run JSON paths when rebuilding; defaults to all reviewed runs
  --no-proposals                    Rebuild from baseline only
  --include-pending                 Include pending proposal metadata when rebuilding
  --result-limit N                  Top result samples per query
  --out path                        Search evaluation JSON output
  --markdown-out path               Markdown search evaluation output
`);
}

export async function main({
  argv = process.argv.slice(2),
  log = console.log,
  logError = console.error,
  exit = process.exit,
} = {}) {
  const { command, flags, positional } = parseArgs(argv);
  if (command === 'publish' && positional[0] && !flags.kind) flags._kind = positional[0];
  try {
    switch (command) {
      case 'audit':
        await auditCommand(flags, { log });
        return 0;
      case 'doctor':
        await doctorCommand(flags, { log });
        return 0;
      case 'status':
        await statusCommand(flags, { log });
        return 0;
      case 'audit-bundle':
        await auditBundleCommand(flags, { log });
        return 0;
      case 'sync':
        await syncCommand(flags, { log });
        return 0;
      case 'sync-diff':
        await syncDiffCommand(flags, { log });
        return 0;
      case 'schema':
        schemaCommand(flags, { log });
        return 0;
      case 'schema-apply':
        await schemaApplyCommand(flags, { log });
        return 0;
      case 'propose':
        await proposeCommand(flags, { log });
        return 0;
      case 'manual-propose':
        manualProposeCommand(flags, { log });
        return 0;
      case 'proposal-manifest':
        proposalManifestCommand(flags, { log });
        return 0;
      case 'proposal-execution-plan':
        proposalExecutionPlanCommand(flags, { log });
        return 0;
      case 'proposal-report':
        proposalReportCommand(flags, { log });
        return 0;
      case 'review-export':
        reviewExportCommand(flags, { log });
        return 0;
      case 'apply':
        await applyCommand(flags, { log });
        return 0;
      case 'review':
        reviewCommand(flags, { log });
        return 0;
      case 'publish':
        await publishCommand(flags, { log });
        return 0;
      case 'search':
        searchCommand(flags, { positional, log });
        return 0;
      case 'search-index':
        searchIndexCommand(flags, { log });
        return 0;
      case 'search-eval':
        searchEvalCommand(flags, { log });
        return 0;
      case 'taxonomy':
        taxonomyCommand(flags, { log });
        return 0;
      case 'taxonomy-suggest':
        taxonomySuggestCommand(flags, { log });
        return 0;
      case 'tag-inventory':
        tagInventoryCommand(flags, { log });
        return 0;
      case 'description-audit':
        descriptionAuditCommand(flags, { log });
        return 0;
      case 'enrichment-plan':
        enrichmentPlanCommand(flags, { log });
        return 0;
      case 'cleanup-plan':
        cleanupPlanCommand(flags, { log });
        return 0;
      case 'cleanup-review':
        cleanupReviewCommand(flags, { log });
        return 0;
      case 'cleanup-impact':
        cleanupImpactCommand(flags, { log });
        return 0;
      case 'cleanup-apply':
        await cleanupApplyCommand(flags, { log });
        return 0;
      case 'drift-review':
        driftReviewCommand(flags, { log });
        return 0;
      case '':
      case 'help':
      case '--help':
      case '-h':
        showHelp(log);
        return 0;
      default:
        logError(`Unknown command: ${command}`);
        showHelp(logError);
        exit(1);
        return 1;
    }
  } catch (error) {
    logError(`Error: ${error.message}`);
    exit(1);
    return 1;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
