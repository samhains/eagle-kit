import { writeJson, writeText } from './audit.js';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function md(value) {
  if (value === null || value === undefined || value === '') return 'none';
  return String(value).replace(/\|/g, '\\|');
}

function slug(value) {
  return String(value || 'batch')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'batch';
}

function rowId(item) {
  return item?.eagle_id || item?.id || '';
}

function byAuditPriority(a, b) {
  return (a.audit_score ?? a.score ?? 100) - (b.audit_score ?? b.score ?? 100) ||
    (a.quality_score ?? 100) - (b.quality_score ?? 100) ||
    cleanArray(b.audit_issues || b.issues).length - cleanArray(a.audit_issues || a.issues).length ||
    String(a.name || '').localeCompare(String(b.name || ''));
}

function proposalCommandForIds({ id, candidateIds, batchSize }) {
  const ids = candidateIds.slice(0, batchSize);
  const out = `reports/eagle-ai-proposal-run-${slug(id)}-prepared.json`;
  if (!ids.length) return { prepare: '', manifest: '', out };
  return {
    prepare: `node bin/eagle-kit.js propose --ids ${ids.join(',')} --include-images --limit ${ids.length} --out ${out}`,
    manifest: `node bin/eagle-kit.js proposal-manifest --proposals ${out}`,
    out,
  };
}

function proposalCommandForFacet({ facet, batchSize }) {
  const out = `reports/eagle-ai-proposal-run-missing-${slug(facet)}-prepared.json`;
  return {
    prepare: `node bin/eagle-kit.js propose --missing-facet ${facet} --include-images --limit ${batchSize} --out ${out}`,
    manifest: `node bin/eagle-kit.js proposal-manifest --proposals ${out}`,
    out,
  };
}

function previewItem(item) {
  return {
    eagle_id: rowId(item),
    name: item.name || '',
    audit_score: item.audit_score ?? item.score ?? null,
    quality_score: item.quality_score ?? null,
    recommendation: item.recommendation || '',
    missing_facets: cleanArray(item.missing_facets).slice(0, 8),
    issues: cleanArray(item.audit_issues || item.issues).slice(0, 8),
  };
}

function addBatch(batches, batch) {
  if (!batch || batch.item_count <= 0) return;
  batches.push({
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    ...batch,
  });
}

function auditFacetCandidates(auditReport, facet) {
  return (auditReport?.items || [])
    .filter(item => cleanArray(item.missing_facets).includes(facet))
    .sort((a, b) => a.score - b.score || cleanArray(b.issues).length - cleanArray(a.issues).length || String(a.name || '').localeCompare(String(b.name || '')));
}

function searchWarnings(searchEval) {
  return (searchEval?.results || []).filter(result => ['low_recall', 'zero_results'].includes(result.status));
}

export function buildEnrichmentPlan({
  auditReport = null,
  descriptionAudit = null,
  tagInventory = null,
  searchEval = null,
  sourceArtifacts = {},
  batchSize = 12,
  topLimit = 50,
} = {}) {
  const batches = [];
  const descriptionMissing = (descriptionAudit?.missing_descriptions || [])
    .slice()
    .sort(byAuditPriority);
  const descriptionWeak = (descriptionAudit?.thin_descriptions || [])
    .slice()
    .sort(byAuditPriority);
  const highPriorityDescriptions = (descriptionAudit?.high_priority_enrichment || descriptionMissing)
    .slice()
    .sort(byAuditPriority);

  const descriptionIds = highPriorityDescriptions.map(rowId).filter(Boolean);
  const descriptionCommands = proposalCommandForIds({
    id: 'description-gaps',
    candidateIds: descriptionIds,
    batchSize,
  });
  addBatch(batches, {
    id: 'description-gaps',
    label: 'Generate missing visual descriptions',
    kind: 'proposal_batch',
    priority: 100,
    source: 'description_audit',
    item_count: descriptionMissing.length,
    candidate_ids: descriptionIds.slice(0, topLimit),
    sample_items: highPriorityDescriptions.slice(0, Math.min(batchSize, topLimit)).map(previewItem),
    prepare_command: descriptionCommands.prepare,
    manifest_command: descriptionCommands.manifest,
    reason: 'Missing descriptions directly reduce search quality and can be filled through proposal-only AI without overwriting existing annotations.',
  });

  const weakIds = descriptionWeak.map(rowId).filter(Boolean);
  const weakCommands = proposalCommandForIds({
    id: 'weak-descriptions',
    candidateIds: weakIds,
    batchSize,
  });
  addBatch(batches, {
    id: 'weak-descriptions',
    label: 'Expand weak or source-like descriptions',
    kind: 'proposal_batch',
    priority: 80,
    source: 'description_audit',
    item_count: descriptionWeak.length,
    candidate_ids: weakIds.slice(0, topLimit),
    sample_items: descriptionWeak.slice(0, Math.min(batchSize, topLimit)).map(previewItem),
    prepare_command: weakCommands.prepare,
    manifest_command: weakCommands.manifest,
    reason: 'Thin/source-like annotations should become reviewable replacement proposals, not automatic overwrites.',
  });

  const facetCoverage = auditReport?.summary?.core_facet_coverage || [];
  for (const facet of facetCoverage
    .slice()
    .sort((a, b) => (a.coverage_pct || 0) - (b.coverage_pct || 0))
    .slice(0, 4)) {
    const facetName = facet.facet;
    const candidates = auditFacetCandidates(auditReport, facetName);
    const commands = proposalCommandForFacet({ facet: facetName, batchSize });
    addBatch(batches, {
      id: `missing-${facetName}`,
      label: `Fill missing ${facetName} facet`,
      kind: 'proposal_batch',
      priority: Math.max(40, 95 - (facet.coverage_pct || 0)),
      source: 'metadata_audit',
      item_count: candidates.length,
      candidate_ids: candidates.slice(0, topLimit).map(rowId).filter(Boolean),
      sample_items: candidates.slice(0, Math.min(batchSize, topLimit)).map(previewItem),
      prepare_command: commands.prepare,
      manifest_command: commands.manifest,
      reason: `${facetName} coverage is ${facet.coverage_pct || 0}% (${facet.missing_items || 0} missing items).`,
    });
  }

  const warnings = searchWarnings(searchEval);
  if (warnings.length) {
    addBatch(batches, {
      id: 'search-recall-gaps',
      label: 'Investigate search recall warnings',
      kind: 'review',
      priority: 75,
      source: 'search_eval',
      item_count: warnings.length,
      candidate_ids: [],
      sample_items: warnings.slice(0, topLimit).map(item => ({
        eagle_id: item.id,
        name: item.label || item.query,
        recommendation: item.status,
        issues: [`${item.result_count}/${item.minimum_results} results`],
        missing_facets: cleanArray(item.facets),
      })),
      prepare_command: 'node bin/eagle-kit.js search-eval',
      manifest_command: '',
      reason: 'Low-recall or zero-result searches should become targeted enrichment or taxonomy work.',
    });
  }

  const cleanupEntries = tagInventory?.review_queue || [];
  addBatch(batches, {
    id: 'legacy-tag-cleanup',
    label: 'Review high-impact legacy tag cleanup',
    kind: 'cleanup_review',
    priority: 70,
    source: 'tag_inventory',
    item_count: tagInventory?.summary?.review_queue_assignment_count || 0,
    candidate_ids: [],
    sample_items: cleanupEntries.slice(0, Math.min(12, topLimit)).map(entry => ({
      eagle_id: entry.normalized_tag,
      name: `${entry.display_tag || entry.normalized_tag} -> ${entry.canonical_tag || ''}`,
      recommendation: entry.recommendation,
      issues: [entry.action],
      missing_facets: entry.facet ? [entry.facet] : [],
    })),
    prepare_command: 'node bin/eagle-kit.js cleanup-impact --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --apply-plan reports/eagle-cleanup-apply-plan-suggested-preview.json',
    manifest_command: '',
    reason: 'Cleanup remains review-first; suggested cleanup previews are not human approval for Eagle writes.',
  });

  const sortedBatches = batches
    .sort((a, b) => b.priority - a.priority || b.item_count - a.item_count || a.id.localeCompare(b.id))
    .map((batch, index) => ({ ...batch, rank: index + 1 }));

  return {
    kind: 'eagle_enrichment_plan',
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_artifacts: sourceArtifacts,
    options: {
      batch_size: batchSize,
      top_limit: topLimit,
    },
    summary: {
      active_items: auditReport?.summary?.active_items || descriptionAudit?.summary?.active_items || 0,
      missing_description_count: descriptionAudit?.summary?.missing_description_count || 0,
      weak_description_count: descriptionAudit?.summary?.weak_description_count || 0,
      missing_core_facets: auditReport?.summary?.issue_counts?.missing_core_facets || 0,
      search_eval_warning_count: searchEval?.summary?.warning_count || 0,
      tag_review_assignment_count: tagInventory?.summary?.review_queue_assignment_count || 0,
      batch_count: sortedBatches.length,
      proposal_batch_count: sortedBatches.filter(batch => batch.kind === 'proposal_batch').length,
    },
    operating_policy: {
      preserve_existing_metadata: true,
      proposal_only_before_review: true,
      apply_to_eagle_requires_reviewed_safe_tags: true,
      overwrite_existing_descriptions_by_default: false,
    },
    batches: sortedBatches,
  };
}

export function formatEnrichmentPlanMarkdown(plan) {
  const lines = [];
  const summary = plan.summary || {};
  lines.push('# Eagle Enrichment Plan');
  lines.push('');
  lines.push(`Generated: ${plan.generated_at}`);
  lines.push(`Writes to Eagle: ${plan.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${plan.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Policy');
  lines.push('');
  lines.push(`- Preserve existing metadata: ${plan.operating_policy?.preserve_existing_metadata ? 'yes' : 'no'}`);
  lines.push(`- Proposal-only before review: ${plan.operating_policy?.proposal_only_before_review ? 'yes' : 'no'}`);
  lines.push(`- Eagle apply requires reviewed safe tags: ${plan.operating_policy?.apply_to_eagle_requires_reviewed_safe_tags ? 'yes' : 'no'}`);
  lines.push(`- Overwrite existing descriptions by default: ${plan.operating_policy?.overwrite_existing_descriptions_by_default ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Active items: ${summary.active_items}`);
  lines.push(`- Missing descriptions: ${summary.missing_description_count}`);
  lines.push(`- Weak descriptions: ${summary.weak_description_count}`);
  lines.push(`- Missing core facets: ${summary.missing_core_facets}`);
  lines.push(`- Search eval warnings: ${summary.search_eval_warning_count}`);
  lines.push(`- Tag review assignments: ${summary.tag_review_assignment_count}`);
  lines.push(`- Proposal batches: ${summary.proposal_batch_count}`);
  lines.push('');
  lines.push('## Ranked Batches');
  lines.push('');
  lines.push('| Rank | Batch | Kind | Priority | Items | Reason |');
  lines.push('| ---: | --- | --- | ---: | ---: | --- |');
  for (const batch of plan.batches || []) {
    lines.push(`| ${batch.rank} | ${md(batch.label)} | ${md(batch.kind)} | ${batch.priority} | ${batch.item_count} | ${md(batch.reason)} |`);
  }
  lines.push('');
  lines.push('## Commands');
  for (const batch of plan.batches || []) {
    lines.push('');
    lines.push(`### ${batch.rank}. ${batch.label}`);
    if (batch.prepare_command) {
      lines.push('');
      lines.push('```sh');
      lines.push(batch.prepare_command);
      if (batch.manifest_command) lines.push(batch.manifest_command);
      lines.push('```');
    }
    if (batch.sample_items?.length) {
      lines.push('');
      lines.push('| ID | Audit | Quality | Recommendation | Missing facets | Name |');
      lines.push('| --- | ---: | ---: | --- | --- | --- |');
      for (const item of batch.sample_items) {
        lines.push(`| ${[
          item.eagle_id,
          item.audit_score ?? '',
          item.quality_score ?? '',
          item.recommendation || '',
          cleanArray(item.missing_facets).join(', '),
          item.name || '',
        ].map(md).join(' | ')} |`);
      }
    }
  }
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('- This plan is read-only and writes nothing to Eagle or Supabase.');
  lines.push('- Prepared proposal commands still make no model calls unless `--execute` is added deliberately.');
  lines.push('- Run `proposal-manifest` after preparing any batch to audit prompts and image availability before live model execution.');
  return `${lines.join('\n')}\n`;
}

export function writeEnrichmentPlan({ plan, out, markdownOut }) {
  if (out) writeJson(out, plan);
  if (markdownOut) writeText(markdownOut, formatEnrichmentPlanMarkdown(plan));
}
