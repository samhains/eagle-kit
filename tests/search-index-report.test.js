import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSearchIndex } from '../lib/search.js';
import {
  buildSearchIndexReport,
  formatSearchIndexMarkdown,
} from '../lib/search-index-report.js';

const snapshot = {
  rows: [
    {
      eagle_id: 'item-1',
      name: 'Warm corridor',
      annotation: 'Useful lighting reference.',
      tags: ['Cinema', 'warm lighting'],
      folders: ['refs'],
      ext: 'jpg',
      is_deleted: false,
    },
    {
      eagle_id: 'item-2',
      name: 'Deleted file',
      tags: ['render'],
      ext: 'png',
      is_deleted: true,
    },
  ],
};

const taxonomy = {
  synonyms: {
    cinema: 'film',
  },
  facets: {
    medium: { values: { film: [] } },
    lighting: { values: { 'warm lighting': [] } },
  },
};

const proposalRun = {
  proposals: [
    {
      proposal: {
        eagle_id: 'item-1',
        status: 'approved',
        safe_auto_tags: ['interior', 'wide shot'],
        review_tags: ['specific building'],
        proposed_tags: ['interior', 'wide shot', 'specific building'],
        facets: {
          subject: ['interior'],
          composition: ['wide shot'],
        },
        description: 'A warm interior corridor.',
      },
    },
  ],
};

test('builds a durable no-write search index report', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun], taxonomy });
  const report = buildSearchIndexReport({
    index,
    snapshotPath: 'reports/snapshot.json',
    proposalPaths: ['reports/proposals-a.json', 'reports/proposals-b.json'],
    taxonomyPath: 'metadata/taxonomy.json',
    generatedAt: 'generated-at',
  });

  assert.equal(report.kind, 'eagle_search_index');
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.source_artifacts.snapshot, 'reports/snapshot.json');
  assert.deepEqual(report.source_artifacts.proposal_paths, ['reports/proposals-a.json', 'reports/proposals-b.json']);
  assert.equal(report.summary.document_count, 1);
  assert.equal(report.summary.with_eagle_tags_count, 1);
  assert.equal(report.summary.with_enriched_tags_count, 1);
  assert.equal(report.summary.with_safe_tags_count, 1);
  assert.equal(report.summary.with_review_tags_count, 1);
  assert.equal(report.summary.with_descriptions_count, 1);
  assert.equal(report.summary.with_facets_count, 1);
  assert.deepEqual(report.summary.facet_document_counts, {
    composition: 1,
    lighting: 1,
    medium: 1,
    subject: 1,
  });
  assert.equal(report.documents[0].eagle_id, 'item-1');
  assert.equal(report.documents.some(doc => doc.eagle_id === 'item-2'), false);
});

test('formats search index markdown for handoff review', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun], taxonomy });
  const report = buildSearchIndexReport({
    index,
    generatedAt: 'generated-at',
  });
  const output = formatSearchIndexMarkdown(report);

  assert.match(output, /# Eagle Search Index/);
  assert.match(output, /document_count: 1/);
  assert.match(output, /proposals: none/);
  assert.match(output, /safe tags: .*interior/);
  assert.match(output, /review tags: .*specific building/);
  assert.match(output, /Writes to Eagle: no/);
});
