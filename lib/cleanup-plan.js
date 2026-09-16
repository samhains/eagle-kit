import { buildTaxonomyIndex, classifyTag, normalizeTagText, writeJson, writeText } from './audit.js';
import { resolveLocalImagePath } from './proposals.js';

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function cleanTags(values) {
  if (!Array.isArray(values)) return [];
  return unique(values.map(value => String(value || '').trim()).filter(Boolean));
}

function hasNormalized(values, tag) {
  const normalized = normalizeTagText(tag);
  return cleanTags(values).some(value => normalizeTagText(value) === normalized);
}

function decisionValue(operation) {
  return operation?.decision || operation?.default_decision || 'pending';
}

function countBy(values, keyFn) {
  const counts = {};
  for (const value of values || []) {
    const key = keyFn(value) || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function groupIdForOperation(operation) {
  return [
    operation.action,
    normalizeTagText(operation.raw_tag),
    `add:${cleanTags(operation.add_tags).map(normalizeTagText).sort().join('+')}`,
    `remove:${cleanTags(operation.remove_tags).map(normalizeTagText).sort().join('+')}`,
  ].join('|');
}

function expandGroupedEdit(edit) {
  if (!Array.isArray(edit?.operation_ids)) return [edit];
  const { operation_ids: operationIds, ...rest } = edit;
  return operationIds.map(operationId => ({
    ...rest,
    operation_id: operationId,
  }));
}

function compoundCandidates(rawTag, taxonomy, index) {
  const raw = String(rawTag || '').trim();
  if (!raw.includes(':') && !raw.includes('/')) return [];
  const candidates = [];
  const addCandidate = value => {
    const candidate = String(value || '').trim();
    if (!candidate) return;
    const classification = classifyTag(candidate, index);
    if (!classification.facet || ['blocked', 'generic', 'review', 'empty'].includes(classification.action)) return;
    candidates.push(classification.canonical || candidate);
  };

  addCandidate(raw.replace(/[:/]+/g, ' '));
  for (const part of raw.split(/[:/]+/)) {
    addCandidate(part);
    for (const subpart of part.split(/[_-]+/)) addCandidate(subpart);
  }

  const aliases = taxonomy.cleanupReview?.compoundSuggestions?.[raw]
    || taxonomy.cleanupReview?.compoundSuggestions?.[normalizeTagText(raw)]
    || [];
  for (const alias of aliases) addCandidate(alias);

  return cleanTags(candidates);
}

function groupSuggestion(group, taxonomy, index) {
  if (group.action === 'review_compound_or_prefixed_tag') {
    const addTags = compoundCandidates(group.raw_tag, taxonomy, index);
    if (addTags.length) {
      return {
        suggested_decision: 'edit',
        suggested_add_tags: addTags,
        suggested_remove_tags: group.remove_tags,
        suggestion_confidence: 0.75,
        suggestion_reasons: [
          'The legacy compound tag can be represented as controlled plain tag(s).',
          'Use an edit decision to remove the compound tag and add the suggested searchable replacement.',
        ],
      };
    }
    return {
      suggested_decision: 'approve',
      suggested_add_tags: [],
      suggested_remove_tags: group.remove_tags,
      suggestion_confidence: 0.45,
      suggestion_reasons: [
        'No controlled split was found for this compound/source tag.',
        'Approve only if this source-like tag is not useful in Eagle search.',
      ],
    };
  }

  if (group.action === 'replace_blocked_with_canonical' && group.add_tags.length) {
    return {
      suggested_decision: 'approve',
      suggested_add_tags: group.add_tags,
      suggested_remove_tags: group.remove_tags,
      suggestion_confidence: 0.8,
      suggestion_reasons: [
        'The replacement is backed by the taxonomy synonym map.',
        'Approve if the canonical tag preserves the useful search meaning.',
      ],
    };
  }

  if (group.action === 'review_remove_generic_tag') {
    return {
      suggested_decision: 'approve',
      suggested_add_tags: [],
      suggested_remove_tags: group.remove_tags,
      suggestion_confidence: 0.6,
      suggestion_reasons: [
        'The tag is listed as generic low-signal metadata.',
        'Reject if this library uses the tag as a deliberate collection signal.',
      ],
    };
  }

  if (group.action === 'review_remove_blocked_tag') {
    return {
      suggested_decision: 'approve',
      suggested_add_tags: [],
      suggested_remove_tags: group.remove_tags,
      suggestion_confidence: 0.55,
      suggestion_reasons: [
        'The tag is blocked because it is vague or too broad for useful search.',
        'Edit instead of approving if a more specific controlled replacement is obvious for this group.',
      ],
    };
  }

  return {
    suggested_decision: 'reject',
    suggested_add_tags: [],
    suggested_remove_tags: [],
    suggestion_confidence: 0,
    suggestion_reasons: ['No cleanup suggestion rule matched this group.'],
  };
}

function synonymReplacement(classification, taxonomy, index) {
  const target = taxonomy.synonyms?.[classification.normalized] || taxonomy.synonyms?.[classification.raw];
  if (!target || normalizeTagText(target) === classification.normalized) return null;
  const targetClassification = classifyTag(target, index);
  if (!targetClassification.facet) return null;
  return {
    tag: targetClassification.canonical || target,
    facet: targetClassification.facet,
  };
}

function operationForClassification(classification, { taxonomy, index }) {
  if (classification.action === 'normalize' && classification.canonical) {
    return {
      action: 'replace_with_canonical',
      raw_tag: classification.raw,
      add_tags: [classification.canonical],
      remove_tags: [classification.raw],
      facet: classification.facet,
      reason: 'Existing taxonomy maps this legacy tag to a controlled plain tag.',
      confidence: 'controlled',
    };
  }

  if (classification.action === 'blocked') {
    const replacement = synonymReplacement(classification, taxonomy, index);
    if (replacement) {
      return {
        action: 'replace_blocked_with_canonical',
        raw_tag: classification.raw,
        add_tags: [replacement.tag],
        remove_tags: [classification.raw],
        facet: replacement.facet,
        reason: 'Blocked/vague tag has a controlled synonym replacement.',
        confidence: 'review',
      };
    }
    return {
      action: 'review_remove_blocked_tag',
      raw_tag: classification.raw,
      add_tags: [],
      remove_tags: [classification.raw],
      facet: null,
      reason: 'Blocked/vague tag should not remain as searchable Eagle metadata without review.',
      confidence: 'review',
    };
  }

  if (classification.action === 'generic') {
    return {
      action: 'review_remove_generic_tag',
      raw_tag: classification.raw,
      add_tags: [],
      remove_tags: [classification.raw],
      facet: null,
      reason: 'Generic low-signal tag is unlikely to improve search.',
      confidence: 'review',
    };
  }

  if (classification.action === 'review') {
    return {
      action: 'review_compound_or_prefixed_tag',
      raw_tag: classification.raw,
      add_tags: [],
      remove_tags: [classification.raw],
      facet: null,
      reason: 'Compound or prefixed legacy tag needs human splitting before any cleanup.',
      confidence: 'manual',
    };
  }

  return null;
}

function reviewTier(operation) {
  if (operation.confidence === 'controlled') return 'low_risk_replacement';
  return 'manual_review';
}

function isDestructiveReview(operation) {
  return reviewTier(operation) === 'manual_review' && (operation.remove_tags || []).length > 0;
}

function withReviewMetadata(operation, { eagleId, index }) {
  const tier = reviewTier(operation);
  return {
    operation_id: `${eagleId}:${index + 1}:${operation.action}:${normalizeTagText(operation.raw_tag)}`,
    ...operation,
    review_tier: tier,
    destructive_review: isDestructiveReview(operation),
    default_decision: 'pending',
    recommended_decision: tier === 'low_risk_replacement' ? 'approve' : 'review',
    allowed_decisions: ['approve', 'reject', 'edit'],
  };
}

function applyOperations(tags, operations) {
  const remove = operations.flatMap(operation => operation.remove_tags || []);
  const add = operations.flatMap(operation => operation.add_tags || []);
  return unique([
    ...tags.filter(tag => !hasNormalized(remove, tag)),
    ...add.filter(tag => !hasNormalized(tags, tag)),
  ]);
}

function recomputeEntry(entry) {
  const operations = entry.operations || [];
  const lowRiskOperations = operations.filter(operation => operation.review_tier === 'low_risk_replacement');
  const manualReviewOperations = operations.filter(operation => operation.review_tier !== 'low_risk_replacement');
  const approvedOperations = operations.filter(operation => ['approve', 'edit'].includes(decisionValue(operation)));
  const pendingOperationCount = operations.filter(operation => decisionValue(operation) === 'pending').length;
  return {
    ...entry,
    add_tags: unique(operations.flatMap(operation => operation.add_tags || [])),
    remove_tags: unique(operations.flatMap(operation => operation.remove_tags || [])),
    low_risk_add_tags: unique(lowRiskOperations.flatMap(operation => operation.add_tags || [])),
    low_risk_remove_tags: unique(lowRiskOperations.flatMap(operation => operation.remove_tags || [])),
    manual_review_add_tags: unique(manualReviewOperations.flatMap(operation => operation.add_tags || [])),
    manual_review_remove_tags: unique(manualReviewOperations.flatMap(operation => operation.remove_tags || [])),
    approved_add_tags: unique(approvedOperations.flatMap(operation => operation.add_tags || [])),
    approved_remove_tags: unique(approvedOperations.flatMap(operation => operation.remove_tags || [])),
    low_risk_after_tags_preview: applyOperations(entry.current_tags || [], lowRiskOperations),
    after_tags_preview: applyOperations(entry.current_tags || [], operations),
    approved_after_tags_preview: applyOperations(entry.current_tags || [], approvedOperations),
    pending_operation_count: pendingOperationCount,
    decision_counts: countBy(operations, decisionValue),
    review_decisions: operations.map(operation => ({
      operation_id: operation.operation_id,
      decision: decisionValue(operation),
      recommended_decision: operation.recommended_decision,
      allowed_decisions: operation.allowed_decisions,
      raw_tag: operation.raw_tag,
      add_tags: operation.add_tags,
      remove_tags: operation.remove_tags,
      reviewer_note: operation.reviewer_note || '',
    })),
    review_needed: pendingOperationCount > 0,
  };
}

function recomputeSummary(plan) {
  const entries = (plan.entries || []).map(recomputeEntry);
  const operations = entries.flatMap(entry => entry.operations || []);
  const actionCounts = {};
  for (const operation of operations) {
    actionCounts[operation.action] = (actionCounts[operation.action] || 0) + 1;
  }
  return {
    entries,
    summary: {
      ...plan.summary,
      item_count: entries.length,
      operation_count: operations.length,
      add_tag_count: entries.reduce((sum, entry) => sum + entry.add_tags.length, 0),
      remove_tag_count: entries.reduce((sum, entry) => sum + entry.remove_tags.length, 0),
      low_risk_operation_count: operations.filter(operation => operation.review_tier === 'low_risk_replacement').length,
      manual_review_operation_count: operations.filter(operation => operation.review_tier !== 'low_risk_replacement').length,
      destructive_review_count: operations.filter(operation => operation.destructive_review).length,
      low_risk_add_tag_count: entries.reduce((sum, entry) => sum + entry.low_risk_add_tags.length, 0),
      low_risk_remove_tag_count: entries.reduce((sum, entry) => sum + entry.low_risk_remove_tags.length, 0),
      manual_review_add_tag_count: entries.reduce((sum, entry) => sum + entry.manual_review_add_tags.length, 0),
      manual_review_remove_tag_count: entries.reduce((sum, entry) => sum + entry.manual_review_remove_tags.length, 0),
      approved_operation_count: operations.filter(operation => decisionValue(operation) === 'approve').length,
      edited_operation_count: operations.filter(operation => decisionValue(operation) === 'edit').length,
      rejected_operation_count: operations.filter(operation => decisionValue(operation) === 'reject').length,
      pending_decision_count: operations.filter(operation => decisionValue(operation) === 'pending').length,
      approved_add_tag_count: entries.reduce((sum, entry) => sum + entry.approved_add_tags.length, 0),
      approved_remove_tag_count: entries.reduce((sum, entry) => sum + entry.approved_remove_tags.length, 0),
      decision_counts: countBy(operations, decisionValue),
      action_counts: Object.fromEntries(Object.entries(actionCounts).sort()),
    },
  };
}

export function buildCleanupPlan({
  report,
  taxonomy,
  limit = 100,
} = {}) {
  const index = buildTaxonomyIndex(taxonomy);
  const entries = [];

  for (const item of report.items || []) {
    const tags = cleanTags(item.tags);
    const operations = [];
    for (const classification of item.tag_classifications || []) {
      const operation = operationForClassification(classification, { taxonomy, index });
      if (!operation) continue;
      operations.push(withReviewMetadata(operation, {
        eagleId: item.eagle_id,
        index: operations.length,
      }));
    }
    if (!operations.length) continue;
    entries.push(recomputeEntry({
      eagle_id: item.eagle_id,
      name: item.name,
      score: item.score,
      issues: item.issues || [],
      current_tags: tags,
      operations,
    }));
  }

  entries.sort((a, b) => a.score - b.score || b.operations.length - a.operations.length || a.name.localeCompare(b.name));
  const selected = entries.slice(0, Math.max(1, limit));
  const selectedOperations = selected.flatMap(entry => entry.operations);
  const selectedActionCounts = {};
  for (const operation of selectedOperations) {
    selectedActionCounts[operation.action] = (selectedActionCounts[operation.action] || 0) + 1;
  }

  const plan = {
    generated_at: new Date().toISOString(),
    taxonomy_version: taxonomy.version || null,
    source_audit_generated_at: report.summary?.generated_at || null,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    review_required: true,
    summary: {
      candidate_item_count: entries.length,
      item_count: selected.length,
      operation_count: selected.reduce((sum, entry) => sum + entry.operations.length, 0),
      add_tag_count: selected.reduce((sum, entry) => sum + entry.add_tags.length, 0),
      remove_tag_count: selected.reduce((sum, entry) => sum + entry.remove_tags.length, 0),
      low_risk_operation_count: selectedOperations.filter(operation => operation.review_tier === 'low_risk_replacement').length,
      manual_review_operation_count: selectedOperations.filter(operation => operation.review_tier !== 'low_risk_replacement').length,
      destructive_review_count: selectedOperations.filter(operation => operation.destructive_review).length,
      low_risk_add_tag_count: selected.reduce((sum, entry) => sum + entry.low_risk_add_tags.length, 0),
      low_risk_remove_tag_count: selected.reduce((sum, entry) => sum + entry.low_risk_remove_tags.length, 0),
      manual_review_add_tag_count: selected.reduce((sum, entry) => sum + entry.manual_review_add_tags.length, 0),
      manual_review_remove_tag_count: selected.reduce((sum, entry) => sum + entry.manual_review_remove_tags.length, 0),
      action_counts: Object.fromEntries(Object.entries(selectedActionCounts).sort()),
    },
    entries: selected,
    notes: [
      'This is a no-write cleanup review artifact.',
      'Do not apply removals or replacements to Eagle without human review.',
      'Low-risk replacements are taxonomy-controlled normalizations; they are still pending until reviewed.',
      'Manual-review operations include blocked/generic removals and compound tags that may need splitting instead of deletion.',
    ],
  };
  const recomputed = recomputeSummary(plan);
  return {
    ...plan,
    entries: recomputed.entries,
    summary: recomputed.summary,
  };
}

function editsArray(edits) {
  if (Array.isArray(edits)) return edits.flatMap(expandGroupedEdit);
  const collected = [];
  if (Array.isArray(edits?.group_decisions)) collected.push(...edits.group_decisions);
  if (Array.isArray(edits?.edits)) collected.push(...edits.edits);
  if (Array.isArray(edits?.review_decisions)) collected.push(...edits.review_decisions);
  if (Array.isArray(edits?.entries)) {
    collected.push(...edits.entries.flatMap(entry => [
      ...(entry.review_decisions || []).map(edit => ({ eagle_id: entry.eagle_id, ...edit })),
      ...(entry.operations || []).map(edit => ({ eagle_id: entry.eagle_id, ...edit })),
    ]));
  }
  return collected.flatMap(expandGroupedEdit);
}

function editKey(edit) {
  if (edit.operation_id) return String(edit.operation_id);
  if (edit.eagle_id && edit.action && edit.raw_tag) {
    return `${edit.eagle_id}:${edit.action}:${normalizeTagText(edit.raw_tag)}`;
  }
  if (edit.eagle_id && edit.raw_tag) {
    return `${edit.eagle_id}:${normalizeTagText(edit.raw_tag)}`;
  }
  return '';
}

function operationKeys(entry, operation) {
  return [
    operation.operation_id,
    `${entry.eagle_id}:${operation.action}:${normalizeTagText(operation.raw_tag)}`,
    `${entry.eagle_id}:${normalizeTagText(operation.raw_tag)}`,
  ].filter(Boolean).map(String);
}

export function applyCleanupPlanEdits(plan, edits, { approveLowRisk = false } = {}) {
  const entries = (plan.entries || []).map(entry => ({
    ...entry,
    operations: (entry.operations || []).map(operation => ({ ...operation })),
  }));
  const operationByKey = new Map();
  for (const entry of entries) {
    for (const operation of entry.operations || []) {
      for (const key of operationKeys(entry, operation)) {
        if (!operationByKey.has(key)) operationByKey.set(key, operation);
      }
    }
  }

  let applied = 0;
  let lowRiskApproved = 0;
  const skipped = [];

  if (approveLowRisk) {
    for (const entry of entries) {
      for (const operation of entry.operations || []) {
        if (operation.review_tier !== 'low_risk_replacement' || decisionValue(operation) !== 'pending') continue;
        operation.decision = 'approve';
        lowRiskApproved += 1;
      }
    }
  }

  for (const edit of editsArray(edits)) {
    const key = editKey(edit);
    const operation = operationByKey.get(key);
    if (!operation) {
      skipped.push({ key, reason: 'no matching cleanup operation' });
      continue;
    }

    const decision = String(edit.decision || operation.decision || operation.default_decision || 'pending').trim();
    const allowed = new Set(['pending', ...(operation.allowed_decisions || [])]);
    if (!allowed.has(decision)) {
      throw new Error(`Invalid cleanup decision "${decision}" for ${operation.operation_id}. Allowed: ${Array.from(allowed).join(', ')}`);
    }

    operation.decision = decision;
    if (Array.isArray(edit.add_tags)) operation.add_tags = cleanTags(edit.add_tags);
    if (Array.isArray(edit.remove_tags)) operation.remove_tags = cleanTags(edit.remove_tags);
    if (typeof edit.reviewer_note === 'string') operation.reviewer_note = edit.reviewer_note;
    if (typeof edit.note === 'string') operation.reviewer_note = edit.note;
    applied += 1;
  }

  const next = {
    ...plan,
    generated_at: new Date().toISOString(),
    suggested_review_only: plan.suggested_review_only === true || edits?.suggested_review_only === true,
    entries,
    cleanup_edit_summary: {
      applied_count: applied,
      low_risk_approved_count: lowRiskApproved,
      skipped,
    },
  };
  const recomputed = recomputeSummary(next);
  return {
    ...next,
    entries: recomputed.entries,
    summary: recomputed.summary,
    review_required: recomputed.summary.pending_decision_count > 0 || next.suggested_review_only === true,
  };
}

function cleanupReviewHint(group) {
  if (group.action === 'review_compound_or_prefixed_tag') {
    return 'Prefer an edit that splits this compound tag into controlled plain tags; approve removal only if the tag is genuinely not useful.';
  }
  if (group.action === 'replace_blocked_with_canonical') {
    return 'Approve when the replacement preserves the useful meaning; edit if the canonical replacement is too broad or misses the image-specific intent.';
  }
  if (group.action === 'review_remove_blocked_tag') {
    return 'Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.';
  }
  if (group.action === 'review_remove_generic_tag') {
    return 'Approve removal when the tag is purely generic; reject if this library uses the term as a deliberate collection signal.';
  }
  return 'Review this recurring cleanup pattern before approving any metadata changes.';
}

function cleanupReviewQuestion(group) {
  if (group.suggested_decision === 'edit' && group.suggested_add_tags?.length) {
    return `Should "${group.raw_tag}" be replaced with ${list(group.suggested_add_tags)} across this group?`;
  }
  if (group.add_tags?.length && group.remove_tags?.length) {
    return `Does replacing ${list(group.remove_tags)} with ${list(group.add_tags)} preserve useful search meaning?`;
  }
  if (group.remove_tags?.length) {
    return `Is "${group.raw_tag}" too vague or low-signal to keep as an Eagle-visible tag for this group?`;
  }
  return `How should "${group.raw_tag}" be handled for this recurring cleanup group?`;
}

function cleanupDecisionEffects(group) {
  return {
    approve: `Apply add/remove tags exactly as shown for ${group.operation_ids.length} operation(s).`,
    reject: 'Preserve the current Eagle tags for this group.',
    edit: 'Use the edited add_tags/remove_tags from group_decisions for each operation in this group.',
  };
}

function cleanupReviewWarnings(group, { broadChangeThreshold = 20 } = {}) {
  const threshold = Math.max(1, Number(broadChangeThreshold) || 20);
  if ((group.operation_count || 0) < threshold) return [];

  const warnings = [];
  for (const tag of cleanTags(group.suggested_add_tags || group.add_tags)) {
    warnings.push({
      severity: 'review',
      code: 'broad_group_addition',
      tag,
      count: group.operation_count,
      message: `This decision would add "${tag}" to ${group.operation_count} items.`,
    });
  }
  for (const tag of cleanTags(group.suggested_remove_tags || group.remove_tags)) {
    warnings.push({
      severity: 'review',
      code: 'broad_group_removal',
      tag,
      count: group.operation_count,
      message: `This decision would remove "${tag}" from ${group.operation_count} items.`,
    });
  }
  return warnings;
}

function cleanupSampleImagePath({
  entry,
  operation,
  includeImages = false,
  libraryPath = process.env.EAGLE_LIBRARY_PATH,
  imagePathById = null,
} = {}) {
  if (!includeImages || !entry?.eagle_id) return '';
  if (typeof imagePathById === 'function') {
    return imagePathById(entry.eagle_id, entry, operation) || '';
  }
  return resolveLocalImagePath({ eagle_id: entry.eagle_id }, { libraryPath });
}

export function buildCleanupReviewGroups(plan, {
  sampleLimit = 8,
  taxonomy = null,
  includeImages = false,
  libraryPath = process.env.EAGLE_LIBRARY_PATH,
  imagePathById = null,
  broadChangeThreshold = 20,
} = {}) {
  const index = taxonomy ? buildTaxonomyIndex(taxonomy) : null;
  const groupMap = new Map();
  for (const entry of plan.entries || []) {
    for (const operation of entry.operations || []) {
      if (decisionValue(operation) !== 'pending') continue;
      const groupId = groupIdForOperation(operation);
      if (!groupMap.has(groupId)) {
        groupMap.set(groupId, {
          group_id: groupId,
          action: operation.action,
          raw_tag: operation.raw_tag,
          normalized_tag: normalizeTagText(operation.raw_tag),
          add_tags: cleanTags(operation.add_tags),
          remove_tags: cleanTags(operation.remove_tags),
          review_tier: operation.review_tier,
          destructive_review: operation.destructive_review === true,
          recommended_decision: operation.recommended_decision,
          allowed_decisions: operation.allowed_decisions || ['approve', 'reject', 'edit'],
          operation_ids: [],
          samples: [],
          score_min: null,
          score_max: null,
        });
      }
      const group = groupMap.get(groupId);
      group.operation_ids.push(operation.operation_id);
      group.score_min = group.score_min === null ? entry.score : Math.min(group.score_min, entry.score);
      group.score_max = group.score_max === null ? entry.score : Math.max(group.score_max, entry.score);
      if (group.samples.length < sampleLimit) {
        const imagePath = cleanupSampleImagePath({
          entry,
          operation,
          includeImages,
          libraryPath,
          imagePathById,
        });
        group.samples.push({
          eagle_id: entry.eagle_id,
          name: entry.name,
          score: entry.score,
          operation_id: operation.operation_id,
          current_tags: entry.current_tags || [],
          image_path: imagePath,
          has_image: Boolean(imagePath),
        });
      }
    }
  }

  const groups = Array.from(groupMap.values())
    .map(group => {
      const suggestion = taxonomy && index
        ? groupSuggestion(group, taxonomy, index)
        : {
            suggested_decision: group.action === 'replace_blocked_with_canonical' ? 'approve' : 'reject',
            suggested_add_tags: group.add_tags,
            suggested_remove_tags: group.remove_tags,
            suggestion_confidence: group.action === 'replace_blocked_with_canonical' ? 0.8 : 0.5,
            suggestion_reasons: ['Pass taxonomy to include richer cleanup suggestions.'],
          };
      const withSuggestion = {
        ...group,
        ...suggestion,
        operation_count: group.operation_ids.length,
        item_count: new Set(group.operation_ids.map(id => id.split(':')[0])).size,
        review_hint: cleanupReviewHint(group),
      };
      withSuggestion.review_question = cleanupReviewQuestion(withSuggestion);
      withSuggestion.decision_effects = cleanupDecisionEffects(withSuggestion);
      withSuggestion.review_warnings = cleanupReviewWarnings(withSuggestion, { broadChangeThreshold });
      return withSuggestion;
    })
    .sort((a, b) => b.operation_count - a.operation_count || a.action.localeCompare(b.action) || a.normalized_tag.localeCompare(b.normalized_tag));

  return {
    generated_at: new Date().toISOString(),
    source_cleanup_plan_generated_at: plan.generated_at || null,
    taxonomy_version: plan.taxonomy_version || null,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    summary: {
      group_count: groups.length,
      pending_operation_count: groups.reduce((sum, group) => sum + group.operation_count, 0),
      destructive_review_count: groups.reduce((sum, group) => sum + (group.destructive_review ? group.operation_count : 0), 0),
      review_warning_count: groups.reduce((sum, group) => sum + (group.review_warnings || []).length, 0),
      broad_change_group_count: groups.filter(group => (group.review_warnings || []).length > 0).length,
      sample_count: groups.reduce((sum, group) => sum + group.samples.length, 0),
      sample_image_count: groups.reduce((sum, group) => sum + group.samples.filter(sample => sample.has_image).length, 0),
      action_counts: countBy(groups.flatMap(group => Array.from({ length: group.operation_count }, () => group)), group => group.action),
    },
    groups,
    group_decisions: groups.map(group => ({
      group_id: group.group_id,
      decision: 'pending',
      recommended_decision: group.recommended_decision,
      suggested_decision: group.suggested_decision,
      suggestion_confidence: group.suggestion_confidence,
      allowed_decisions: group.allowed_decisions,
      operation_ids: group.operation_ids,
      raw_tag: group.raw_tag,
      add_tags: group.suggested_add_tags,
      remove_tags: group.suggested_remove_tags,
      review_question: group.review_question,
      review_warnings: group.review_warnings || [],
      decision_effects: group.decision_effects,
      reviewer_note: '',
    })),
    notes: [
      'This is a no-write grouped review artifact for pending cleanup operations.',
      'Edit group_decisions to approve, reject, or edit recurring cleanup patterns, then pass this file to cleanup-plan --edits.',
      'Item-level operation_ids are preserved so grouped decisions still resolve individual cleanup operations.',
    ],
  };
}

export function applyCleanupReviewSuggestions(review, { minConfidence = 0 } = {}) {
  const threshold = Number.isFinite(Number(minConfidence)) ? Number(minConfidence) : 0;
  const groupDecisions = (review.group_decisions || []).map(decision => {
    const suggestedDecision = decision.suggested_decision || 'pending';
    const confidence = Number(decision.suggestion_confidence || 0);
    if (suggestedDecision === 'pending' || confidence < threshold) return { ...decision };
    if (!(decision.allowed_decisions || []).includes(suggestedDecision)) return { ...decision };
    return {
      ...decision,
      decision: suggestedDecision,
      reviewer_note: decision.reviewer_note || 'Suggested cleanup preview only; requires human review before any real apply.',
    };
  });

  return {
    ...review,
    generated_at: new Date().toISOString(),
    suggested_review_only: true,
    suggestion_accept_summary: {
      min_confidence: threshold,
      accepted_count: groupDecisions.filter((decision, index) => decision.decision !== (review.group_decisions?.[index]?.decision || 'pending')).length,
    },
    group_decisions: groupDecisions,
    notes: [
      ...(review.notes || []),
      'Suggested decisions were copied into group_decisions for preview only. Do not treat this as human approval.',
    ],
  };
}

function list(values) {
  return values?.length ? values.join(', ') : '-';
}

function markdownAlt(text) {
  return String(text || 'Eagle item')
    .replace(/[\\[\]\n\r]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Eagle item';
}

function markdownImageDestination(path) {
  const clean = String(path || '').replace(/[<>]/g, '');
  if (/[()\s]/.test(clean)) return `<${clean}>`;
  return clean;
}

export function formatCleanupPlanMarkdown(plan) {
  const lines = [];
  lines.push('# Eagle Tag Cleanup Review Plan');
  lines.push('');
  lines.push(`Generated: ${plan.generated_at}`);
  lines.push(`Taxonomy: ${plan.taxonomy_version || 'unknown'}`);
  if (plan.source_audit_generated_at) lines.push(`Audit: ${plan.source_audit_generated_at}`);
  lines.push(`Dry run: ${plan.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${plan.writes_to_eagle ? 'yes' : 'no'}`);
  if (plan.suggested_review_only) lines.push('Suggested preview only: yes');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- candidate_item_count: ${plan.summary.candidate_item_count}`);
  lines.push(`- item_count: ${plan.summary.item_count}`);
  lines.push(`- operation_count: ${plan.summary.operation_count}`);
  lines.push(`- add_tag_count: ${plan.summary.add_tag_count}`);
  lines.push(`- remove_tag_count: ${plan.summary.remove_tag_count}`);
  lines.push(`- low_risk_operation_count: ${plan.summary.low_risk_operation_count || 0}`);
  lines.push(`- manual_review_operation_count: ${plan.summary.manual_review_operation_count || 0}`);
  lines.push(`- destructive_review_count: ${plan.summary.destructive_review_count || 0}`);
  lines.push(`- low_risk_add_tag_count: ${plan.summary.low_risk_add_tag_count || 0}`);
  lines.push(`- low_risk_remove_tag_count: ${plan.summary.low_risk_remove_tag_count || 0}`);
  lines.push(`- manual_review_add_tag_count: ${plan.summary.manual_review_add_tag_count || 0}`);
  lines.push(`- manual_review_remove_tag_count: ${plan.summary.manual_review_remove_tag_count || 0}`);
  lines.push(`- approved_operation_count: ${plan.summary.approved_operation_count || 0}`);
  lines.push(`- edited_operation_count: ${plan.summary.edited_operation_count || 0}`);
  lines.push(`- rejected_operation_count: ${plan.summary.rejected_operation_count || 0}`);
  lines.push(`- pending_decision_count: ${plan.summary.pending_decision_count || 0}`);
  lines.push(`- approved_add_tag_count: ${plan.summary.approved_add_tag_count || 0}`);
  lines.push(`- approved_remove_tag_count: ${plan.summary.approved_remove_tag_count || 0}`);
  for (const [decision, count] of Object.entries(plan.summary.decision_counts || {})) {
    lines.push(`- decision_${decision}: ${count}`);
  }
  for (const [action, count] of Object.entries(plan.summary.action_counts || {})) {
    lines.push(`- ${action}: ${count}`);
  }
  lines.push('');
  lines.push('## Review Items');
  lines.push('');
  if (!plan.entries.length) {
    lines.push('- No cleanup candidates in this slice.');
  }
  for (const entry of plan.entries) {
    lines.push(`### ${entry.eagle_id} - ${entry.name || 'Untitled'}`);
    lines.push('');
    lines.push(`Score: ${entry.score}`);
    lines.push(`Issues: ${list(entry.issues)}`);
    lines.push(`Current tags: ${list(entry.current_tags)}`);
    lines.push(`Low-risk add tags: ${list(entry.low_risk_add_tags)}`);
    lines.push(`Low-risk remove tags: ${list(entry.low_risk_remove_tags)}`);
    lines.push(`Low-risk preview: ${list(entry.low_risk_after_tags_preview)}`);
    lines.push(`Manual-review add tags: ${list(entry.manual_review_add_tags)}`);
    lines.push(`Manual-review remove tags: ${list(entry.manual_review_remove_tags)}`);
    lines.push(`Full suggested preview: ${list(entry.after_tags_preview)}`);
    lines.push(`Approved add tags: ${list(entry.approved_add_tags)}`);
    lines.push(`Approved remove tags: ${list(entry.approved_remove_tags)}`);
    lines.push(`Approved preview: ${list(entry.approved_after_tags_preview)}`);
    lines.push(`Pending operations: ${entry.pending_operation_count || 0}`);
    lines.push('');
    for (const operation of entry.operations) {
      const add = list(operation.add_tags);
      const remove = list(operation.remove_tags);
      lines.push(`- ${operation.action}: ${operation.raw_tag} | add: ${add} | remove: ${remove}`);
      lines.push(`  Review tier: ${operation.review_tier}; recommended: ${operation.recommended_decision}; decision: ${decisionValue(operation)}`);
      lines.push(`  Reason: ${operation.reason}`);
      if (operation.reviewer_note) lines.push(`  Reviewer note: ${operation.reviewer_note}`);
    }
    lines.push('');
  }
  lines.push('## Notes');
  lines.push('');
  for (const note of plan.notes || []) lines.push(`- ${note}`);
  return `${lines.join('\n')}\n`;
}

export function formatCleanupReviewGroupsMarkdown(review) {
  const lines = [];
  const decisions = new Map((review.group_decisions || []).map(decision => [decision.group_id, decision]));
  lines.push('# Eagle Cleanup Grouped Review');
  lines.push('');
  lines.push(`Generated: ${review.generated_at}`);
  if (review.source_cleanup_plan_generated_at) lines.push(`Cleanup plan: ${review.source_cleanup_plan_generated_at}`);
  lines.push(`Taxonomy: ${review.taxonomy_version || 'unknown'}`);
  lines.push(`Dry run: ${review.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${review.writes_to_eagle ? 'yes' : 'no'}`);
  if (review.suggested_review_only) lines.push('Suggested preview only: yes');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- group_count: ${review.summary.group_count}`);
  lines.push(`- pending_operation_count: ${review.summary.pending_operation_count}`);
  lines.push(`- destructive_review_count: ${review.summary.destructive_review_count}`);
  if (review.summary.review_warning_count != null) lines.push(`- review_warning_count: ${review.summary.review_warning_count}`);
  if (review.summary.broad_change_group_count != null) lines.push(`- broad_change_group_count: ${review.summary.broad_change_group_count}`);
  if (review.summary.sample_count != null) lines.push(`- sample_count: ${review.summary.sample_count}`);
  if (review.summary.sample_image_count != null) lines.push(`- sample_image_count: ${review.summary.sample_image_count}`);
  for (const [action, count] of Object.entries(review.summary.action_counts || {})) {
    lines.push(`- ${action}: ${count}`);
  }
  lines.push('');
  lines.push('## How To Review');
  lines.push('');
  lines.push('- Open the JSON version of this file and edit `group_decisions`.');
  lines.push('- Set `decision` to `approve` to use the listed add/remove tags, `reject` to preserve current Eagle tags, or `edit` to change `add_tags`/`remove_tags` deliberately.');
  lines.push('- Keep suggested-preview files as preview-only; create a deliberate human-reviewed cleanup plan before any real cleanup write.');
  lines.push('- Validate reviewed decisions with `node bin/eagle-kit.js cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-groups-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md`.');
  lines.push('');
  lines.push('## Groups');
  lines.push('');
  if (!review.groups.length) lines.push('- No pending cleanup groups.');
  for (const group of review.groups) {
    const decision = decisions.get(group.group_id) || {};
    lines.push(`### ${group.action}: ${group.raw_tag}`);
    lines.push('');
    lines.push(`Operations: ${group.operation_count}`);
    lines.push(`Items: ${group.item_count}`);
    lines.push(`Decision: ${decision.decision || 'pending'}`);
    lines.push(`Recommended: ${group.recommended_decision}`);
    lines.push(`Suggested: ${group.suggested_decision || '-'} (${Math.round((group.suggestion_confidence || 0) * 100)}% confidence)`);
    lines.push(`Allowed: ${list(group.allowed_decisions)}`);
    lines.push(`Question: ${group.review_question || cleanupReviewQuestion(group)}`);
    lines.push(`Add tags: ${list(group.add_tags)}`);
    lines.push(`Remove tags: ${list(group.remove_tags)}`);
    lines.push(`Suggested add tags: ${list(group.suggested_add_tags)}`);
    lines.push(`Suggested remove tags: ${list(group.suggested_remove_tags)}`);
    lines.push(`Score range: ${group.score_min ?? '-'}-${group.score_max ?? '-'}`);
    lines.push(`Review hint: ${group.review_hint}`);
    if (group.review_warnings?.length) {
      lines.push('Review warnings:');
      for (const warning of group.review_warnings) lines.push(`- ${warning.severity}: ${warning.code} - ${warning.message}`);
    }
    lines.push('Decision effects:');
    const effects = group.decision_effects || cleanupDecisionEffects(group);
    lines.push(`- approve: ${effects.approve}`);
    lines.push(`- reject: ${effects.reject}`);
    lines.push(`- edit: ${effects.edit}`);
    if (decision.reviewer_note) lines.push(`Reviewer note: ${decision.reviewer_note}`);
    if (group.suggestion_reasons?.length) {
      lines.push('Suggestion notes:');
      for (const reason of group.suggestion_reasons) lines.push(`- ${reason}`);
    }
    lines.push('');
    lines.push('Sample items:');
    for (const sample of group.samples) {
      lines.push(`- ${sample.eagle_id} ${sample.name || 'Untitled'} (score ${sample.score})`);
      if (sample.image_path) {
        lines.push(`  ![${markdownAlt(`${sample.eagle_id} ${sample.name || ''}`)}](${markdownImageDestination(sample.image_path)})`);
        lines.push(`  Image path: ${sample.image_path}`);
      }
    }
    lines.push('');
  }
  lines.push('## Notes');
  lines.push('');
  for (const note of review.notes || []) lines.push(`- ${note}`);
  return `${lines.join('\n')}\n`;
}

export function writeCleanupPlan({ plan, out, markdownOut }) {
  if (out) writeJson(out, plan);
  if (markdownOut) writeText(markdownOut, formatCleanupPlanMarkdown(plan));
}

export function writeCleanupReviewGroups({ review, out, markdownOut }) {
  if (out) writeJson(out, review);
  if (markdownOut) writeText(markdownOut, formatCleanupReviewGroupsMarkdown(review));
}
