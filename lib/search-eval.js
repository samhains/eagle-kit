import { existsSync, readFileSync } from 'node:fs';

import { writeJson, writeText } from './audit.js';
import { searchIndex } from './search.js';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return values.map(value => String(value || '').trim()).filter(Boolean);
}

function normalizeQuery(raw = {}) {
  return {
    id: String(raw.id || raw.label || raw.query || '').trim(),
    label: String(raw.label || raw.id || raw.query || '').trim(),
    query: String(raw.query || '').trim(),
    intent: String(raw.intent || '').trim(),
    minimum_results: Number.isFinite(raw.minimum_results) ? raw.minimum_results : Number(raw.minimum_results || 0),
    all: Boolean(raw.all),
    tags: cleanArray(raw.tags),
    safe_tags: cleanArray(raw.safe_tags || raw.safeTags),
    review_tags: cleanArray(raw.review_tags || raw.reviewTags),
    facets: cleanArray(raw.facets),
  };
}

function queryStatus(resultCount, minimum) {
  if (minimum <= 0) return resultCount > 0 ? 'observed' : 'empty_observation';
  if (resultCount >= minimum) return 'pass';
  if (resultCount > 0) return 'low_recall';
  return 'zero_results';
}

function previewResult(item) {
  return {
    eagle_id: item.eagle_id,
    name: item.name,
    score: item.score,
    matched_terms: item.matched_terms || [],
    eagle_tags: (item.eagle_tags || []).slice(0, 10),
    safe_tags: (item.safe_tags || []).slice(0, 10),
    review_tags: (item.review_tags || []).slice(0, 10),
    facets: item.facets || {},
    description: (item.descriptions?.[0] || item.annotation || '').slice(0, 240),
  };
}

export function loadSearchEvalSuite(path = 'metadata/search-eval-queries.json') {
  if (!path || !existsSync(path)) {
    return {
      version: 'ad-hoc',
      description: '',
      queries: [],
    };
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function buildSearchEvaluation({
  index,
  suite,
  sourceArtifacts = {},
  resultLimit = 5,
  generatedAt = new Date().toISOString(),
} = {}) {
  const documents = Array.isArray(index) ? index : [];
  const queries = (suite?.queries || []).map(normalizeQuery).filter(query => query.id || query.query);
  const results = queries.map(query => {
    const matches = searchIndex(documents, {
      query: query.query,
      limit: documents.length,
      requireAllTerms: query.all,
      tags: query.tags,
      safeTags: query.safe_tags,
      reviewTags: query.review_tags,
      facets: query.facets,
    });
    const minimum = Math.max(0, Number.isFinite(query.minimum_results) ? query.minimum_results : 0);
    const status = queryStatus(matches.length, minimum);
    return {
      ...query,
      minimum_results: minimum,
      result_count: matches.length,
      status,
      top_results: matches.slice(0, Math.max(0, resultLimit)).map(previewResult),
    };
  });
  const statusCounts = results.reduce((counts, result) => {
    counts[result.status] = (counts[result.status] || 0) + 1;
    return counts;
  }, {});
  const warningStatuses = new Set(['low_recall', 'zero_results']);

  return {
    kind: 'eagle_search_evaluation',
    schema_version: 1,
    generated_at: generatedAt,
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    suite: {
      version: suite?.version || null,
      description: suite?.description || '',
      query_count: queries.length,
    },
    source_artifacts: sourceArtifacts,
    summary: {
      document_count: documents.length,
      query_count: results.length,
      pass_count: statusCounts.pass || 0,
      observed_count: statusCounts.observed || 0,
      low_recall_count: statusCounts.low_recall || 0,
      zero_result_count: statusCounts.zero_results || 0,
      empty_observation_count: statusCounts.empty_observation || 0,
      warning_count: results.filter(result => warningStatuses.has(result.status)).length,
      status_counts: statusCounts,
    },
    results,
  };
}

function filterSummary(query) {
  const parts = [];
  if (query.all) parts.push('all terms');
  if (query.tags?.length) parts.push(`tags=${query.tags.join(', ')}`);
  if (query.safe_tags?.length) parts.push(`safe=${query.safe_tags.join(', ')}`);
  if (query.review_tags?.length) parts.push(`review=${query.review_tags.join(', ')}`);
  if (query.facets?.length) parts.push(`facets=${query.facets.join(', ')}`);
  return parts.join('; ');
}

export function formatSearchEvaluationMarkdown(report) {
  const summary = report.summary || {};
  const lines = [];
  lines.push('# Eagle Search Evaluation');
  lines.push('');
  lines.push(`Generated: ${report.generated_at}`);
  lines.push(`Dry run: ${report.dry_run ? 'yes' : 'no'}`);
  lines.push(`Writes to Eagle: ${report.writes_to_eagle ? 'yes' : 'no'}`);
  lines.push(`Writes to Supabase: ${report.writes_to_supabase ? 'yes' : 'no'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- document_count: ${summary.document_count || 0}`);
  lines.push(`- query_count: ${summary.query_count || 0}`);
  lines.push(`- pass_count: ${summary.pass_count || 0}`);
  lines.push(`- observed_count: ${summary.observed_count || 0}`);
  lines.push(`- low_recall_count: ${summary.low_recall_count || 0}`);
  lines.push(`- zero_result_count: ${summary.zero_result_count || 0}`);
  lines.push(`- warning_count: ${summary.warning_count || 0}`);
  lines.push('');
  lines.push('## Query Results');
  lines.push('');
  lines.push('| Status | Count | Minimum | Query | Filters |');
  lines.push('| --- | ---: | ---: | --- | --- |');
  for (const result of report.results || []) {
    const query = result.query || result.label || result.id;
    const filters = filterSummary(result).replace(/\|/g, '\\|') || '-';
    lines.push(`| ${result.status} | ${result.result_count} | ${result.minimum_results} | ${String(query).replace(/\|/g, '\\|')} | ${filters} |`);
  }
  lines.push('');
  lines.push('## Attention');
  const warnings = (report.results || []).filter(result => ['low_recall', 'zero_results'].includes(result.status));
  if (!warnings.length) {
    lines.push('');
    lines.push('- No low-recall or zero-result checks.');
  } else {
    lines.push('');
    for (const result of warnings) {
      lines.push(`- ${result.id}: ${result.status}, ${result.result_count}/${result.minimum_results} results for "${result.query}". ${result.intent || ''}`.trim());
    }
  }
  lines.push('');
  lines.push('## Top Result Samples');
  for (const result of (report.results || []).filter(item => item.top_results?.length)) {
    lines.push('');
    lines.push(`### ${result.label || result.id}`);
    for (const [index, item] of result.top_results.entries()) {
      lines.push(`${index + 1}. ${item.eagle_id} ${item.name} score=${item.score}`);
    }
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function writeSearchEvaluation({ report, out, markdownOut = '' }) {
  writeJson(out, report);
  if (markdownOut) writeText(markdownOut, formatSearchEvaluationMarkdown(report));
}
