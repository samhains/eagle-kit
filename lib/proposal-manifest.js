import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, extname } from 'node:path';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function countBy(values) {
  const counts = {};
  for (const value of values) {
    const key = String(value || '').trim();
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

function sha256(value) {
  if (!value) return '';
  return createHash('sha256').update(String(value)).digest('hex');
}

function promptPreview(prompt, maxChars = 280) {
  if (!prompt) return '';
  const compact = String(prompt).replace(/\s+/g, ' ').trim();
  if (compact.length <= maxChars) return compact;
  return `${compact.slice(0, maxChars)}...`;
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

function parsePrompt(prompt) {
  if (!prompt || typeof prompt !== 'string') return {};
  try {
    return JSON.parse(prompt);
  } catch {
    return {};
  }
}

function imageAudit(entry) {
  const requested = entry.request?.image_mode === 'local-image-path';
  const imagePath = entry.image_path || '';
  if (!requested) {
    return {
      requested: false,
      available: false,
      status: 'not_requested',
      path: '',
      basename: '',
      ext: '',
      bytes: null,
    };
  }
  if (!imagePath) {
    return {
      requested: true,
      available: false,
      status: 'missing_path',
      path: '',
      basename: '',
      ext: '',
      bytes: null,
    };
  }
  if (!existsSync(imagePath)) {
    return {
      requested: true,
      available: false,
      status: 'missing_file',
      path: imagePath,
      basename: basename(imagePath),
      ext: extname(imagePath).replace(/^\./, '').toLowerCase(),
      bytes: null,
    };
  }
  const stats = statSync(imagePath);
  const maxBytes = Number(entry.request?.max_image_bytes || 0) || null;
  const tooLarge = maxBytes ? stats.size > maxBytes : false;
  return {
    requested: true,
    available: !tooLarge,
    status: tooLarge ? 'too_large' : 'available',
    path: imagePath,
    basename: basename(imagePath),
    ext: extname(imagePath).replace(/^\./, '').toLowerCase(),
    bytes: stats.size,
    max_bytes: maxBytes,
  };
}

function entryStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'unknown';
}

function buildManifestItem(entry, { promptPreviewChars = 280 } = {}) {
  const parsedPrompt = parsePrompt(entry.prompt);
  const current = parsedPrompt.current_item || {};
  const prompt = typeof entry.prompt === 'string' ? entry.prompt : '';
  const auditIssues = cleanArray(entry.audit_issues || current.audit_issues);
  const missingFacets = cleanArray(entry.missing_facets || current.missing_facets);
  const currentTags = cleanArray(current.current_tags);
  const folders = cleanArray(current.folders);
  const image = imageAudit(entry);
  const status = entryStatus(entry);

  return {
    eagle_id: entry.eagle_id || entry.proposal?.eagle_id || current.eagle_id || '',
    name: entry.name || entry.proposal?.name || current.name || '',
    status,
    audit_score: entry.audit_score ?? current.audit_score ?? null,
    audit_issues: auditIssues,
    missing_facets: missingFacets,
    current_tags: currentTags,
    folders,
    annotation_present: Boolean(String(current.annotation || '').trim()),
    prompt_available: Boolean(prompt),
    prompt_chars: prompt.length,
    prompt_sha256: sha256(prompt),
    prompt_preview: promptPreview(prompt, promptPreviewChars),
    request: {
      provider: entry.request?.provider || null,
      model: entry.request?.model || null,
      prompt_version: entry.request?.prompt_version || null,
      image_mode: entry.request?.image_mode || null,
      max_image_bytes: entry.request?.max_image_bytes || null,
    },
    image,
    has_normalized_proposal: Boolean(entry.proposal),
    model_call_recorded: Boolean(entry.proposal) || status !== 'prepared',
  };
}

function numberSummary(values) {
  const nums = values.filter(value => Number.isFinite(value));
  if (!nums.length) return { min: 0, max: 0, average: 0, total: 0 };
  const total = nums.reduce((sum, value) => sum + value, 0);
  return {
    min: Math.min(...nums),
    max: Math.max(...nums),
    average: Math.round(total / nums.length),
    total,
  };
}

export function buildProposalManifest({
  run,
  proposalPath = '',
  includeImagePreviews = false,
  promptPreviewChars = 280,
} = {}) {
  const entries = Array.isArray(run?.proposals) ? run.proposals : [];
  const items = entries.map(entry => buildManifestItem(entry, { promptPreviewChars }));
  const statusCounts = countBy(items.map(item => item.status));
  const promptStats = numberSummary(items.map(item => item.prompt_chars));
  const imageRequested = items.filter(item => item.image.requested);
  const imageAvailable = imageRequested.filter(item => item.image.available);
  const modelCallsMade = items.some(item => item.model_call_recorded);
  const auditIssueCounts = countBy(items.flatMap(item => item.audit_issues));
  const missingFacetCounts = countBy(items.flatMap(item => item.missing_facets));

  return {
    kind: 'eagle_proposal_manifest',
    generated_at: new Date().toISOString(),
    source_proposal_path: proposalPath,
    source_proposal_basename: proposalPath ? basename(proposalPath) : '',
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    model_calls_made: modelCallsMade,
    provider: run?.provider || null,
    model: run?.model || null,
    prompt_version: run?.prompt_version || null,
    taxonomy_slug: run?.taxonomy_slug || null,
    taxonomy_version: run?.taxonomy_version || null,
    run_status: run?.status || null,
    selection: run?.selection || null,
    options: {
      include_image_previews: includeImagePreviews === true,
      prompt_preview_chars: promptPreviewChars,
    },
    summary: {
      item_count: items.length,
      status_counts: statusCounts,
      prompt_count: items.filter(item => item.prompt_available).length,
      prompt_chars: promptStats,
      image_requested_count: imageRequested.length,
      image_available_count: imageAvailable.length,
      image_missing_count: imageRequested.length - imageAvailable.length,
      normalized_proposal_count: items.filter(item => item.has_normalized_proposal).length,
      model_call_recorded_count: items.filter(item => item.model_call_recorded).length,
      audit_issue_counts: auditIssueCounts,
      missing_facet_counts: missingFacetCounts,
    },
    audit_issue_counts: auditIssueCounts,
    missing_facet_counts: missingFacetCounts,
    items,
    notes: [
      'This manifest is read-only and does not call any AI provider.',
      'Prompt hashes and previews are included so the prepared request can be audited without duplicating every full prompt in Markdown.',
      'Image rows list local paths and byte sizes only; no base64 image data is stored in this manifest.',
      modelCallsMade
        ? 'This source proposal run already contains normalized proposal payloads or non-prepared statuses, so historical model/manual proposal work is recorded.'
        : 'This source proposal run is prepared only: no model calls are recorded in the source run.',
    ],
  };
}

function mdValue(value) {
  if (value === null || value === undefined || value === '') return 'none';
  return String(value).replace(/\|/g, '\\|');
}

function mdList(values, limit = 6) {
  const clean = cleanArray(values);
  if (!clean.length) return 'none';
  const shown = clean.slice(0, limit).map(mdValue);
  if (clean.length > limit) shown.push(`+${clean.length - limit} more`);
  return shown.join(', ');
}

function formatCounts(counts) {
  const entries = Object.entries(counts || {});
  if (!entries.length) return '- None.';
  return entries.map(([key, count]) => `- ${key}: ${count}`).join('\n');
}

export function formatProposalManifestMarkdown(manifest) {
  const lines = [];
  lines.push('# Eagle AI Proposal Manifest');
  lines.push('');
  lines.push(`Generated: ${manifest.generated_at}`);
  lines.push(`Source proposal: ${manifest.source_proposal_path || 'unknown'}`);
  lines.push(`Run status: ${manifest.run_status || 'unknown'}`);
  lines.push(`Provider/model: ${manifest.provider || 'unknown'} / ${manifest.model || 'unknown'}`);
  lines.push(`Prompt version: ${manifest.prompt_version || 'unknown'}`);
  lines.push(`Taxonomy: ${manifest.taxonomy_version || 'unknown'}`);
  lines.push('');
  lines.push('## Safety');
  lines.push('');
  lines.push(`- Writes to Eagle: ${manifest.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`- Writes to Supabase: ${manifest.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push(`- Model calls made by this manifest command: no`);
  lines.push(`- Source run already has model/manual proposal payloads: ${manifest.model_calls_made ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Items: ${manifest.summary.item_count}`);
  lines.push(`- Prompts available: ${manifest.summary.prompt_count}`);
  lines.push(`- Prompt characters: total ${manifest.summary.prompt_chars.total}, average ${manifest.summary.prompt_chars.average}, max ${manifest.summary.prompt_chars.max}`);
  lines.push(`- Images requested: ${manifest.summary.image_requested_count}`);
  lines.push(`- Images available: ${manifest.summary.image_available_count}`);
  lines.push(`- Images missing/unusable: ${manifest.summary.image_missing_count}`);
  lines.push('');
  lines.push('## Missing Facets');
  lines.push('');
  lines.push(formatCounts(manifest.missing_facet_counts));
  lines.push('');
  lines.push('## Audit Issues');
  lines.push('');
  lines.push(formatCounts(manifest.audit_issue_counts));
  lines.push('');
  lines.push('## Items');
  lines.push('');
  lines.push('| Eagle ID | Score | Status | Image | Prompt | Missing facets | Audit issues | Name |');
  lines.push('| --- | ---: | --- | --- | ---: | --- | --- | --- |');
  for (const item of manifest.items.slice(0, 100)) {
    lines.push([
      mdValue(item.eagle_id),
      mdValue(item.audit_score),
      mdValue(item.status),
      mdValue(item.image.status),
      mdValue(item.prompt_chars),
      mdList(item.missing_facets, 5),
      mdList(item.audit_issues, 5),
      mdValue(item.name),
    ].join(' | ').replace(/^/, '| ').replace(/$/, ' |'));
  }
  if (manifest.items.length > 100) {
    lines.push(`| ... |  |  |  |  |  |  | ${manifest.items.length - 100} more omitted from Markdown preview. |`);
  }
  if (manifest.options?.include_image_previews) {
    lines.push('');
    lines.push('## Pre-Execution Review Sheet');
    lines.push('');
    for (const item of manifest.items.slice(0, 100)) {
      lines.push(`### ${item.eagle_id} ${item.name || ''}`.trim());
      lines.push('');
      if (item.image?.path) {
        lines.push(`![${markdownAlt(`${item.eagle_id} ${item.name || ''}`)}](${markdownImageDestination(item.image.path)})`);
        lines.push('');
      }
      lines.push(`- Image: ${item.image?.status || 'unknown'}${item.image?.bytes ? `, ${item.image.bytes} bytes` : ''}`);
      if (item.image?.path) lines.push(`- Image path: ${item.image.path}`);
      lines.push(`- Prompt SHA-256: ${item.prompt_sha256 || 'none'}`);
      lines.push(`- Prompt characters: ${item.prompt_chars || 0}`);
      lines.push(`- Current tags: ${mdList(item.current_tags, 12)}`);
      lines.push(`- Folders: ${mdList(item.folders, 12)}`);
      lines.push(`- Missing facets: ${mdList(item.missing_facets, 12)}`);
      lines.push(`- Audit issues: ${mdList(item.audit_issues, 12)}`);
      if (item.prompt_preview) {
        lines.push('');
        lines.push('Prompt preview:');
        lines.push('');
        lines.push('```text');
        lines.push(item.prompt_preview);
        lines.push('```');
      }
      lines.push('');
    }
    if (manifest.items.length > 100) {
      lines.push(`${manifest.items.length - 100} more items omitted from Markdown review sheet.`);
      lines.push('');
    }
  }
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  for (const note of manifest.notes || []) {
    lines.push(`- ${note}`);
  }
  return lines.join('\n');
}

export function writeProposalManifest({ manifest, out, markdownOut }) {
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  if (markdownOut) {
    mkdirSync(dirname(markdownOut), { recursive: true });
    writeFileSync(markdownOut, `${formatProposalManifestMarkdown(manifest)}\n`);
  }
}
