import { writeJson, writeText } from './audit.js';

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function rowId(row) {
  return row?.eagle_id || row?.id || row?.raw?.id || '';
}

function rowName(row) {
  return row?.name || row?.title || row?.raw?.name || '';
}

function rowAnnotation(row) {
  return cleanText(row?.annotation || row?.raw?.annotation || '');
}

function rowTags(row) {
  return cleanArray(row?.tags || row?.raw?.tags || []);
}

function rowFolders(row) {
  return cleanArray(row?.folders || row?.raw?.folders || []);
}

function wordCount(text) {
  return cleanText(text).split(/\s+/).filter(Boolean).length;
}

function preview(text, maxChars = 220) {
  const cleaned = cleanText(text);
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars)}...`;
}

function increment(map, key, amount = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + amount);
}

function sortedObject(map) {
  return Object.fromEntries(Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0])));
}

function median(values) {
  const nums = values.filter(value => Number.isFinite(value)).sort((a, b) => a - b);
  if (!nums.length) return 0;
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2) return nums[mid];
  return Math.round((nums[mid - 1] + nums[mid]) / 2);
}

const VISUAL_DETAIL_PATTERNS = {
  subject: /\b(image|photo|painting|render|illustration|figure|person|character|room|interior|object|landscape|structure|building|creature|vehicle|interface|poster|pattern)\b/i,
  color: /\b(red|orange|yellow|green|cyan|blue|purple|pink|black|white|grey|gray|brown|gold|silver|monochrome|palette|warm|cool|saturated|muted|contrast)\b/i,
  lighting: /\b(light|lighting|lit|shadow|glow|neon|backlit|bright|dim|dark|soft|hard|diffuse|dramatic|low key|high key)\b/i,
  composition: /\b(close-up|close up|wide|center|centered|symmetrical|foreground|background|frame|shot|angle|view|portrait|full-body|full body|macro)\b/i,
  material_surface: /\b(wood|metal|concrete|glass|fabric|plastic|stone|ceramic|texture|textured|glossy|matte|rough|smooth|reflective|transparent|translucent)\b/i,
  mood_style: /\b(calm|tense|eerie|playful|luxurious|sterile|cozy|mysterious|dreamlike|ominous|surreal|minimal|industrial|futuristic|fantasy|horror)\b/i,
};

function visualDetailFacets(text) {
  return Object.entries(VISUAL_DETAIL_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([facet]) => facet);
}

function looksSourceLike(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return false;
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (/^@[\w.-]+$/i.test(cleaned)) return true;
  if (/^[\w.-]+\.(jpg|jpeg|png|webp|gif|mp4|mov|tif|tiff)$/i.test(cleaned)) return true;
  if (/^source\s*:/i.test(cleaned)) return true;
  return false;
}

function hasUrlOrHandle(text) {
  return /(https?:\/\/|www\.|@\w{2,})/i.test(text);
}

function classifyDescription(text, {
  minChars = 80,
  idealChars = 160,
  longChars = 900,
} = {}) {
  const cleaned = cleanText(text);
  const words = wordCount(cleaned);
  const chars = cleaned.length;
  const issues = [];
  const facets = visualDetailFacets(cleaned);

  if (!cleaned) issues.push('missing_description');
  if (cleaned && chars < minChars) issues.push('too_short');
  if (cleaned && words < 12) issues.push('too_few_words');
  if (cleaned && looksSourceLike(cleaned)) issues.push('source_like_description');
  if (cleaned && hasUrlOrHandle(cleaned)) issues.push('contains_url_or_handle');
  if (cleaned && chars > longChars) issues.push('very_long_description');
  if (cleaned && chars < idealChars && facets.length < 2) issues.push('low_visual_detail');

  let score = 100;
  if (!cleaned) score = 0;
  else {
    if (chars < minChars) score -= 35;
    if (words < 12) score -= 25;
    if (looksSourceLike(cleaned)) score -= 45;
    if (hasUrlOrHandle(cleaned)) score -= 15;
    if (chars > longChars) score -= 10;
    if (chars < idealChars && facets.length < 2) score -= 20;
    if (facets.length >= 3) score += 5;
    score = Math.max(0, Math.min(100, Math.round(score)));
  }

  let recommendation = 'keep';
  if (!cleaned) recommendation = 'generate_description';
  else if (issues.includes('source_like_description')) recommendation = 'replace_source_note_with_visual_description';
  else if (issues.includes('too_short') || issues.includes('too_few_words') || issues.includes('low_visual_detail')) recommendation = 'expand_description';
  else if (issues.includes('very_long_description')) recommendation = 'review_for_concision';

  return {
    has_description: Boolean(cleaned),
    description_chars: chars,
    description_words: words,
    visual_detail_facets: facets,
    quality_score: score,
    issues,
    recommendation,
  };
}

function sortPriority(a, b) {
  return a.quality_score - b.quality_score ||
    (a.audit_score ?? 100) - (b.audit_score ?? 100) ||
    b.audit_issues.length - a.audit_issues.length ||
    a.name.localeCompare(b.name);
}

export function buildDescriptionAuditReport({
  snapshot,
  auditReport = null,
  sourceSnapshotPath = '',
  sourceAuditPath = '',
  minChars = 80,
  idealChars = 160,
  longChars = 900,
  topLimit = 50,
} = {}) {
  const auditById = new Map((auditReport?.items || []).map(item => [item.eagle_id, item]));
  const rows = (snapshot?.rows || []).filter(row => !row.is_deleted && !row.raw?.isDeleted);
  const issueCounts = new Map();
  const recommendationCounts = new Map();
  const scoreCounts = new Map();
  const chars = [];
  const words = [];

  const items = rows.map(row => {
    const id = rowId(row);
    const audit = auditById.get(id) || {};
    const text = rowAnnotation(row);
    const quality = classifyDescription(text, { minChars, idealChars, longChars });
    for (const issue of quality.issues) increment(issueCounts, issue);
    increment(recommendationCounts, quality.recommendation);
    increment(scoreCounts, String(quality.quality_score));
    if (quality.has_description) {
      chars.push(quality.description_chars);
      words.push(quality.description_words);
    }
    return {
      eagle_id: id,
      name: rowName(row) || audit.name || '',
      audit_score: audit.score ?? null,
      audit_issues: cleanArray(audit.issues),
      missing_facets: cleanArray(audit.missing_facets),
      current_tags: rowTags(row).slice(0, 15),
      folders: rowFolders(row),
      description_preview: preview(text),
      ...quality,
    };
  });

  const weakItems = items.filter(item => item.recommendation !== 'keep').sort(sortPriority);
  const missingDescriptions = items.filter(item => item.issues.includes('missing_description')).sort(sortPriority);
  const thinDescriptions = items
    .filter(item => item.has_description && (
      item.issues.includes('too_short') ||
      item.issues.includes('too_few_words') ||
      item.issues.includes('low_visual_detail') ||
      item.issues.includes('source_like_description')
    ))
    .sort(sortPriority);
  const usableDescriptions = items.filter(item => item.recommendation === 'keep');
  const highPriority = weakItems
    .filter(item => item.issues.includes('missing_description') || item.audit_issues.includes('missing_core_facets'))
    .slice(0, topLimit);

  return {
    kind: 'eagle_description_audit',
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_snapshot_path: sourceSnapshotPath,
    source_audit_path: sourceAuditPath,
    options: { min_chars: minChars, ideal_chars: idealChars, long_chars: longChars, top_limit: topLimit },
    summary: {
      active_items: rows.length,
      with_description_count: items.filter(item => item.has_description).length,
      missing_description_count: missingDescriptions.length,
      weak_description_count: weakItems.length,
      usable_description_count: usableDescriptions.length,
      thin_description_count: thinDescriptions.length,
      average_description_chars: chars.length ? Math.round(chars.reduce((sum, value) => sum + value, 0) / chars.length) : 0,
      median_description_chars: median(chars),
      average_description_words: words.length ? Math.round(words.reduce((sum, value) => sum + value, 0) / words.length) : 0,
      median_description_words: median(words),
      issue_counts: sortedObject(issueCounts),
      recommendation_counts: sortedObject(recommendationCounts),
    },
    operating_recommendation: {
      preserve_existing_descriptions: true,
      overwrite_existing_descriptions_by_default: false,
      approach: 'Preserve existing annotations, generate missing descriptions through proposal/review artifacts, and only replace thin or source-like notes after review.',
    },
    high_priority_enrichment: highPriority,
    missing_descriptions: missingDescriptions.slice(0, topLimit),
    thin_descriptions: thinDescriptions.slice(0, topLimit),
    usable_description_samples: usableDescriptions
      .sort((a, b) => b.quality_score - a.quality_score || a.name.localeCompare(b.name))
      .slice(0, Math.min(20, topLimit)),
    items,
  };
}

function md(value) {
  if (value === null || value === undefined || value === '') return 'none';
  return String(value).replace(/\|/g, '\\|');
}

function formatCountMap(map) {
  const entries = Object.entries(map || {});
  if (!entries.length) return '- None.';
  return entries.map(([key, count]) => `- ${key}: ${count}`).join('\n');
}

function tableRows(items) {
  const lines = [];
  lines.push('| Eagle ID | Score | Audit | Description | Recommendation | Missing facets | Name |');
  lines.push('| --- | ---: | ---: | --- | --- | --- | --- |');
  for (const item of items) {
    lines.push(`| ${[
      item.eagle_id,
      item.quality_score,
      item.audit_score ?? '',
      item.description_chars ? `${item.description_chars} chars` : 'missing',
      item.recommendation,
      item.missing_facets.slice(0, 6).join(', '),
      item.name,
    ].map(md).join(' | ')} |`);
  }
  if (!items.length) lines.push('| none |  |  |  |  |  |  |');
  return lines.join('\n');
}

export function formatDescriptionAuditMarkdown(report) {
  const lines = [];
  const summary = report.summary || {};
  lines.push('# Eagle Description Audit');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Source snapshot: ${report.source_snapshot_path || 'unknown'}`);
  lines.push(`Source audit: ${report.source_audit_path || 'unknown'}`);
  lines.push(`Writes to Eagle: ${report.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${report.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Recommendation');
  lines.push('');
  lines.push(`- Preserve existing descriptions: ${report.operating_recommendation?.preserve_existing_descriptions ? 'yes' : 'no'}`);
  lines.push(`- Overwrite existing descriptions by default: ${report.operating_recommendation?.overwrite_existing_descriptions_by_default ? 'yes' : 'no'}`);
  lines.push(`- Approach: ${report.operating_recommendation?.approach || ''}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Active items: ${summary.active_items}`);
  lines.push(`- With descriptions: ${summary.with_description_count}`);
  lines.push(`- Missing descriptions: ${summary.missing_description_count}`);
  lines.push(`- Weak descriptions: ${summary.weak_description_count}`);
  lines.push(`- Usable descriptions: ${summary.usable_description_count}`);
  lines.push(`- Median description length: ${summary.median_description_chars} chars, ${summary.median_description_words} words`);
  lines.push('');
  lines.push('## Issue Counts');
  lines.push('');
  lines.push(formatCountMap(summary.issue_counts));
  lines.push('');
  lines.push('## Recommendation Counts');
  lines.push('');
  lines.push(formatCountMap(summary.recommendation_counts));
  lines.push('');
  lines.push('## High Priority Enrichment');
  lines.push('');
  lines.push(tableRows(report.high_priority_enrichment || []));
  lines.push('');
  lines.push('## Missing Descriptions');
  lines.push('');
  lines.push(tableRows(report.missing_descriptions || []));
  lines.push('');
  lines.push('## Thin Or Source-Like Descriptions');
  lines.push('');
  lines.push(tableRows(report.thin_descriptions || []));
  lines.push('');
  lines.push('## Usable Description Samples');
  lines.push('');
  lines.push('| Eagle ID | Score | Chars | Preview | Name |');
  lines.push('| --- | ---: | ---: | --- | --- |');
  for (const item of report.usable_description_samples || []) {
    lines.push(`| ${[
      item.eagle_id,
      item.quality_score,
      item.description_chars,
      item.description_preview,
      item.name,
    ].map(md).join(' | ')} |`);
  }
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  lines.push('- This report is read-only and writes nothing to Eagle or Supabase.');
  lines.push('- Use missing and weak descriptions as proposal targets; reviewed apply should preserve existing annotations unless a replacement is explicitly approved.');
  return `${lines.join('\n')}\n`;
}

export function writeDescriptionAuditReport({ report, out, markdownOut }) {
  if (out) writeJson(out, report);
  if (markdownOut) writeText(markdownOut, formatDescriptionAuditMarkdown(report));
}
