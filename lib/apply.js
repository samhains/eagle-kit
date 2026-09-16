import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { normalizeTagText } from './audit.js';

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return unique(tags.map(tag => String(tag || '').trim()).filter(Boolean));
}

function proposalStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'pending';
}

function hasNormalized(values, tag) {
  const normalized = normalizeTagText(tag);
  return cleanTags(values).some(value => normalizeTagText(value) === normalized);
}

function applyTagCleanup(tags, { addTags = [], removeTags = [] } = {}) {
  const currentTags = cleanTags(tags);
  const removals = cleanTags(removeTags);
  const additions = cleanTags(addTags);
  return unique([
    ...currentTags.filter(tag => !hasNormalized(removals, tag)),
    ...additions.filter(tag => !hasNormalized(currentTags, tag)),
  ]);
}

function sameTags(a, b) {
  const left = cleanTags(a).map(normalizeTagText).sort();
  const right = cleanTags(b).map(normalizeTagText).sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function cleanupDecision(operation) {
  return operation?.decision || operation?.default_decision || 'pending';
}

export function loadProposalRun(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function planApplyFromProposalRun(run, { approvedOnly = true } = {}) {
  const entries = Array.isArray(run.proposals) ? run.proposals : [];
  const planned = [];
  const skipped = [];

  for (const entry of entries) {
    const proposal = entry.proposal || entry;
    const status = proposalStatus(entry);
    if (approvedOnly && status !== 'approved') {
      skipped.push({
        eagle_id: proposal.eagle_id || entry.eagle_id,
        reason: `status is ${status}, not approved`,
      });
      continue;
    }

    const currentTags = cleanTags(proposal.current_tags);
    const approvedTags = cleanTags(proposal.safe_auto_tags);
    const additions = approvedTags.filter(tag => !currentTags.includes(tag));
    const afterTags = unique([...currentTags, ...additions]);
    if (additions.length === 0) {
      skipped.push({
        eagle_id: proposal.eagle_id || entry.eagle_id,
        reason: 'no additive tags to apply',
      });
      continue;
    }

    planned.push({
      proposal_id: proposal.id || null,
      eagle_id: proposal.eagle_id || entry.eagle_id,
      action: 'add_tags',
      before_tags: currentTags,
      after_tags: afterTags,
      applied_tags: additions,
      skipped_tags: cleanTags(proposal.review_tags),
      status,
    });
  }

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    approved_only: approvedOnly,
    planned,
    skipped,
    summary: {
      planned_count: planned.length,
      skipped_count: skipped.length,
      additive_tag_count: planned.reduce((sum, item) => sum + item.applied_tags.length, 0),
    },
  };
}

export function planApplyFromCleanupPlan(cleanupPlan) {
  const entries = Array.isArray(cleanupPlan.entries) ? cleanupPlan.entries : [];
  const planned = [];
  const skipped = [];
  let approvedOperationCount = 0;
  let editedOperationCount = 0;
  let rejectedOperationCount = 0;
  let pendingDecisionCount = 0;

  for (const entry of entries) {
    const operations = entry.operations || [];
    const approvedOperations = operations.filter(operation => ['approve', 'edit'].includes(cleanupDecision(operation)));
    const pendingOperations = operations.filter(operation => cleanupDecision(operation) === 'pending');
    const rejectedOperations = operations.filter(operation => cleanupDecision(operation) === 'reject');
    approvedOperationCount += operations.filter(operation => cleanupDecision(operation) === 'approve').length;
    editedOperationCount += operations.filter(operation => cleanupDecision(operation) === 'edit').length;
    rejectedOperationCount += rejectedOperations.length;
    pendingDecisionCount += pendingOperations.length;

    if (!approvedOperations.length) {
      skipped.push({
        eagle_id: entry.eagle_id,
        reason: pendingOperations.length ? 'no approved cleanup operations; decisions still pending' : 'no approved cleanup operations',
        pending_operation_ids: pendingOperations.map(operation => operation.operation_id),
        rejected_operation_ids: rejectedOperations.map(operation => operation.operation_id),
      });
      continue;
    }

    const beforeTags = cleanTags(entry.current_tags);
    const addTags = cleanTags(approvedOperations.flatMap(operation => operation.add_tags || []));
    const removeTags = cleanTags(approvedOperations.flatMap(operation => operation.remove_tags || []));
    const afterTags = applyTagCleanup(beforeTags, { addTags, removeTags });
    if (sameTags(beforeTags, afterTags)) {
      skipped.push({
        eagle_id: entry.eagle_id,
        reason: 'approved cleanup operations do not change tags',
        approved_operation_ids: approvedOperations.map(operation => operation.operation_id),
      });
      continue;
    }

    planned.push({
      proposal_id: null,
      eagle_id: entry.eagle_id,
      action: 'cleanup_tags',
      before_tags: beforeTags,
      after_tags: afterTags,
      applied_tags: addTags,
      removed_tags: removeTags,
      skipped_tags: cleanTags([
        ...pendingOperations.map(operation => operation.raw_tag),
        ...rejectedOperations.map(operation => operation.raw_tag),
      ]),
      approved_operation_ids: approvedOperations.map(operation => operation.operation_id),
      edited_operation_ids: approvedOperations
        .filter(operation => cleanupDecision(operation) === 'edit')
        .map(operation => operation.operation_id),
      pending_operation_ids: pendingOperations.map(operation => operation.operation_id),
      rejected_operation_ids: rejectedOperations.map(operation => operation.operation_id),
      status: pendingOperations.length ? 'partially_reviewed' : 'reviewed',
    });
  }

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    source: 'cleanup-plan',
    source_cleanup_plan_generated_at: cleanupPlan.generated_at || null,
    suggested_review_only: cleanupPlan.suggested_review_only === true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    planned,
    skipped,
    summary: {
      planned_count: planned.length,
      skipped_count: skipped.length,
      cleanup_add_tag_count: planned.reduce((sum, item) => sum + item.applied_tags.length, 0),
      cleanup_remove_tag_count: planned.reduce((sum, item) => sum + item.removed_tags.length, 0),
      approved_operation_count: approvedOperationCount,
      edited_operation_count: editedOperationCount,
      rejected_operation_count: rejectedOperationCount,
      pending_decision_count: pendingDecisionCount,
    },
  };
}

function eagleHeaders() {
  return { 'Content-Type': 'application/json' };
}

function isEagleSuccessResponse(data) {
  return data?.status === 'success';
}

function parseJson(text) {
  if (!text) return null;
  return JSON.parse(text);
}

function eagleItemFromResponse(data) {
  const payload = data?.data;
  if (Array.isArray(payload?.data)) return payload.data[0] || null;
  if (Array.isArray(payload?.items)) return payload.items[0] || null;
  if (Array.isArray(payload)) return payload[0] || null;
  if (payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) return payload.data;
  if (payload && typeof payload === 'object') return payload;
  return null;
}

async function fetchCurrentEagleTags(eagleId, {
  base,
  token = '',
  fetchImpl = fetch,
} = {}) {
  const url = new URL(`${base}/api/v2/item/get`);
  url.searchParams.set('id', eagleId);
  if (token) url.searchParams.set('token', token);
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: eagleHeaders(),
  });
  const text = await response.text();
  const data = parseJson(text);
  const item = eagleItemFromResponse(data);
  if (!response.ok || !isEagleSuccessResponse(data) || !item) {
    throw new Error(`Eagle current-tag read failed for ${eagleId}: ${text.slice(0, 500)}`);
  }
  return cleanTags(item.tags);
}

export function verifyTagsFromLibrary(eagleId, expectedTags, { libraryPath = process.env.EAGLE_LIBRARY_PATH } = {}) {
  if (!libraryPath || !eagleId) {
    return { ok: false, source: 'library-file', reason: 'missing library path or eagle id' };
  }
  const metadataPath = join(libraryPath, 'images', `${eagleId}.info`, 'metadata.json');
  if (!existsSync(metadataPath)) {
    return { ok: false, source: 'library-file', reason: 'metadata file not found', metadata_path: metadataPath };
  }
  const data = JSON.parse(readFileSync(metadataPath, 'utf8'));
  const actualTags = cleanTags(data.tags);
  const missingTags = cleanTags(expectedTags).filter(tag => !actualTags.includes(tag));
  return {
    ok: missingTags.length === 0,
    source: 'library-file',
    metadata_path: metadataPath,
    actual_tags: actualTags,
    missing_tags: missingTags,
  };
}

export function verifyCleanupTagsFromLibrary(eagleId, {
  expectedPresent = [],
  expectedAbsent = [],
  libraryPath = process.env.EAGLE_LIBRARY_PATH,
} = {}) {
  if (!libraryPath || !eagleId) {
    return { ok: false, source: 'library-file', reason: 'missing library path or eagle id' };
  }
  const metadataPath = join(libraryPath, 'images', `${eagleId}.info`, 'metadata.json');
  if (!existsSync(metadataPath)) {
    return { ok: false, source: 'library-file', reason: 'metadata file not found', metadata_path: metadataPath };
  }
  const data = JSON.parse(readFileSync(metadataPath, 'utf8'));
  const actualTags = cleanTags(data.tags);
  const missingTags = cleanTags(expectedPresent).filter(tag => !hasNormalized(actualTags, tag));
  const stillPresentTags = cleanTags(expectedAbsent).filter(tag => hasNormalized(actualTags, tag));
  return {
    ok: missingTags.length === 0 && stillPresentTags.length === 0,
    source: 'library-file',
    metadata_path: metadataPath,
    actual_tags: actualTags,
    missing_tags: missingTags,
    still_present_tags: stillPresentTags,
  };
}

export async function applyPlanToEagle(plan, {
  baseUrl = process.env.EAGLE_BASE_URL || 'http://localhost:41595',
  token = process.env.EAGLE_TOKEN || '',
  libraryPath = process.env.EAGLE_LIBRARY_PATH || '',
  fetchImpl = fetch,
  log = console.log,
} = {}) {
  const applied = [];
  const skippedDuringApply = [];
  const base = baseUrl.replace(/\/$/, '');

  for (const item of plan.planned || []) {
    const currentTags = await fetchCurrentEagleTags(item.eagle_id, {
      base,
      token,
      fetchImpl,
    });
    const approvedAdditions = cleanTags(item.applied_tags);
    const additions = approvedAdditions.filter(tag => !currentTags.includes(tag));
    const afterTags = unique([...currentTags, ...additions]);
    if (additions.length === 0) {
      skippedDuringApply.push({
        ...item,
        action: 'skipped_already_present',
        planned_action: item.action || 'add_tags',
        before_tags: currentTags,
        after_tags: afterTags,
        applied_tags: [],
        planned_before_tags: item.before_tags || [],
        planned_after_tags: item.after_tags || [],
        reason: 'all planned additive tags already present in Eagle',
      });
      continue;
    }

    const url = new URL(`${base}/api/v2/item/update`);
    if (token) url.searchParams.set('token', token);
    log(`Applying additive tags to ${item.eagle_id}...`);
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: eagleHeaders(),
      body: JSON.stringify({
        id: item.eagle_id,
        tags: afterTags,
      }),
    });
    const text = await response.text();
    const data = parseJson(text);
    if (!response.ok || !isEagleSuccessResponse(data)) {
      throw new Error(`Eagle update failed for ${item.eagle_id}: ${text.slice(0, 500)}`);
    }
    const verification = verifyTagsFromLibrary(item.eagle_id, afterTags, { libraryPath });
    applied.push({
      ...item,
      planned_before_tags: item.before_tags || [],
      planned_after_tags: item.after_tags || [],
      before_tags: currentTags,
      after_tags: afterTags,
      applied_tags: additions,
      eagle_response: data,
      verification,
      applied_at: new Date().toISOString(),
    });
  }

  return {
    ...plan,
    dry_run: false,
    writes_to_eagle: true,
    writes_to_supabase: false,
    applied,
    skipped_during_apply: skippedDuringApply,
    summary: {
      ...plan.summary,
      applied_count: applied.length,
      skipped_during_apply_count: skippedDuringApply.length,
      applied_tag_count: applied.reduce((sum, item) => sum + item.applied_tags.length, 0),
      verified_count: applied.filter(item => item.verification?.ok).length,
    },
  };
}

export async function applyCleanupPlanToEagle(plan, {
  baseUrl = process.env.EAGLE_BASE_URL || 'http://localhost:41595',
  token = process.env.EAGLE_TOKEN || '',
  libraryPath = process.env.EAGLE_LIBRARY_PATH || '',
  fetchImpl = fetch,
  log = console.log,
} = {}) {
  const applied = [];
  const skippedDuringApply = [];
  const base = baseUrl.replace(/\/$/, '');

  for (const item of plan.planned || []) {
    const currentTags = await fetchCurrentEagleTags(item.eagle_id, {
      base,
      token,
      fetchImpl,
    });
    const plannedAdditions = cleanTags(item.applied_tags);
    const plannedRemovals = cleanTags(item.removed_tags);
    const afterTags = applyTagCleanup(currentTags, {
      addTags: plannedAdditions,
      removeTags: plannedRemovals,
    });
    const actualAdditions = plannedAdditions.filter(tag => !hasNormalized(currentTags, tag));
    const actualRemovals = plannedRemovals.filter(tag => hasNormalized(currentTags, tag));
    if (sameTags(currentTags, afterTags)) {
      skippedDuringApply.push({
        ...item,
        action: 'skipped_already_present',
        planned_action: item.action || 'cleanup_tags',
        before_tags: currentTags,
        after_tags: afterTags,
        applied_tags: [],
        removed_tags: [],
        planned_before_tags: item.before_tags || [],
        planned_after_tags: item.after_tags || [],
        reason: 'all planned cleanup changes are already reflected in Eagle',
      });
      continue;
    }

    const url = new URL(`${base}/api/v2/item/update`);
    if (token) url.searchParams.set('token', token);
    log(`Applying reviewed cleanup tags to ${item.eagle_id}...`);
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: eagleHeaders(),
      body: JSON.stringify({
        id: item.eagle_id,
        tags: afterTags,
      }),
    });
    const text = await response.text();
    const data = parseJson(text);
    if (!response.ok || !isEagleSuccessResponse(data)) {
      throw new Error(`Eagle cleanup update failed for ${item.eagle_id}: ${text.slice(0, 500)}`);
    }
    const verification = verifyCleanupTagsFromLibrary(item.eagle_id, {
      expectedPresent: plannedAdditions,
      expectedAbsent: plannedRemovals,
      libraryPath,
    });
    applied.push({
      ...item,
      planned_before_tags: item.before_tags || [],
      planned_after_tags: item.after_tags || [],
      before_tags: currentTags,
      after_tags: afterTags,
      applied_tags: actualAdditions,
      removed_tags: actualRemovals,
      eagle_response: data,
      verification,
      applied_at: new Date().toISOString(),
    });
  }

  return {
    ...plan,
    dry_run: false,
    writes_to_eagle: true,
    writes_to_supabase: false,
    applied,
    skipped_during_apply: skippedDuringApply,
    summary: {
      ...plan.summary,
      applied_count: applied.length,
      skipped_during_apply_count: skippedDuringApply.length,
      applied_tag_count: applied.reduce((sum, item) => sum + item.applied_tags.length, 0),
      removed_tag_count: applied.reduce((sum, item) => sum + item.removed_tags.length, 0),
      verified_count: applied.filter(item => item.verification?.ok).length,
    },
  };
}
