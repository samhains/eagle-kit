import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSearchIndex } from '../lib/search.js';
import {
  buildSearchEvaluation,
  formatSearchEvaluationMarkdown,
} from '../lib/search-eval.js';

const snapshot = {
  rows: [
    {
      eagle_id: 'item-1',
      name: 'Warm corridor',
      annotation: 'A useful lighting reference.',
      tags: ['warm lighting', 'interior'],
      is_deleted: false,
    },
  ],
};

const taxonomy = {
  facets: {
    lighting: { values: { 'warm lighting': [] } },
    subject: { values: { interior: [] } },
  },
};

const suite = {
  version: 'test',
  queries: [
    {
      id: 'warm-lighting',
      label: 'Warm Lighting',
      query: 'warm lighting',
      facets: ['lighting:warm lighting'],
      minimum_results: 1,
    },
    {
      id: 'cyber-reality',
      label: 'Cyber Reality',
      query: 'cyber reality',
      minimum_results: 1,
    },
  ],
};

test('evaluates search queries without writing metadata', () => {
  const index = buildSearchIndex({ snapshot, taxonomy });
  const report = buildSearchEvaluation({
    index,
    suite,
    sourceArtifacts: { search_index: 'reports/eagle-search-index-current.json' },
    generatedAt: 'generated-at',
  });

  assert.equal(report.kind, 'eagle_search_evaluation');
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.summary.document_count, 1);
  assert.equal(report.summary.query_count, 2);
  assert.equal(report.summary.pass_count, 1);
  assert.equal(report.summary.zero_result_count, 1);
  assert.equal(report.summary.warning_count, 1);
  assert.equal(report.results[0].status, 'pass');
  assert.equal(report.results[1].status, 'zero_results');
});

test('formats search evaluation markdown with attention items', () => {
  const index = buildSearchIndex({ snapshot, taxonomy });
  const report = buildSearchEvaluation({ index, suite, generatedAt: 'generated-at' });
  const output = formatSearchEvaluationMarkdown(report);

  assert.match(output, /# Eagle Search Evaluation/);
  assert.match(output, /query_count: 2/);
  assert.match(output, /zero_results/);
  assert.match(output, /cyber-reality/);
  assert.match(output, /Writes to Eagle: no/);
});
