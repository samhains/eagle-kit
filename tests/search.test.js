import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSearchIndex,
  findReviewedProposalPaths,
  formatSearchResults,
  searchIndex,
} from '../lib/search.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const snapshot = {
  rows: [
    {
      eagle_id: 'item-1',
      name: 'plain file',
      annotation: '',
      tags: ['Cinema'],
      folders: ['refs'],
      is_deleted: false,
    },
    {
      eagle_id: 'item-2',
      name: 'deleted',
      tags: ['industrial interior'],
      is_deleted: true,
    },
  ],
};

const proposalRun = {
  proposals: [
    {
      status: 'approved',
      proposal: {
        eagle_id: 'item-1',
        status: 'approved',
        proposed_tags: ['interior', 'industrial interior', 'warm lighting', 'wide shot'],
        safe_auto_tags: ['interior', 'industrial interior', 'warm lighting', 'wide shot'],
        review_tags: ['railing'],
        facets: {
          subject: 'interior',
          setting: ['industrial interior', 'hallway'],
          lighting: ['warm lighting'],
        },
        description: 'A warm industrial corridor with metal framing.',
      },
    },
  ],
};

const taxonomy = {
  synonyms: {
    cinema: 'film',
  },
  facets: {
    medium: { values: { film: [] } },
    setting: { values: { 'industrial interior': [] } },
  },
};

test('builds local search index from baseline and approved proposal metadata', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun] });

  assert.equal(index.length, 1);
  assert.equal(index[0].eagle_id, 'item-1');
  assert.deepEqual(index[0].enriched_tags, ['interior', 'industrial interior', 'warm lighting', 'wide shot', 'railing']);
  assert.deepEqual(index[0].safe_tags, ['interior', 'industrial interior', 'warm lighting', 'wide shot']);
  assert.deepEqual(index[0].review_tags, ['railing']);
  assert.equal(index[0].facets.setting[1], 'hallway');
});

test('latest reviewed proposal supersedes earlier metadata for the same item', () => {
  const firstRun = {
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          proposed_tags: ['interior'],
          safe_auto_tags: ['interior'],
          review_tags: [],
          facets: { subject: ['interior'] },
          description: 'An interior reference.',
        },
      },
    ],
  };
  const secondRun = {
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          proposed_tags: ['wide shot', 'runway'],
          safe_auto_tags: ['wide shot'],
          review_tags: ['runway'],
          facets: { composition: ['wide shot'] },
          description: 'A wide runway-like space.',
        },
      },
    ],
  };

  const index = buildSearchIndex({ snapshot, proposalRuns: [firstRun, secondRun] });

  assert.deepEqual(index[0].safe_tags, ['wide shot']);
  assert.deepEqual(index[0].review_tags, ['runway']);
  assert.equal(index[0].facets.subject, undefined);
  assert.deepEqual(index[0].facets.composition, ['wide shot']);
});

test('classifies existing Eagle tags into searchable baseline facets when taxonomy is provided', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun], taxonomy });

  assert.deepEqual(index[0].baseline_facets, { medium: ['film'] });
  assert.deepEqual(index[0].facets.medium, ['film']);

  const results = searchIndex(index, {
    query: 'film',
    facets: ['medium:film'],
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].eagle_id, 'item-1');
});

test('finds reviewed proposal runs with accepted metadata', () => {
  const reports = mkdtempSync(join(tmpdir(), 'eagle-kit-reviewed-proposals-'));
  writeFileSync(join(reports, 'eagle-ai-proposal-run-a-reviewed.json'), JSON.stringify({
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
        },
      },
    ],
  }));
  writeFileSync(join(reports, 'eagle-ai-proposal-run-b-reviewed.json'), JSON.stringify({
    provider: 'fixture',
    proposals: [
      {
        proposal: {
          eagle_id: 'item-2',
          status: 'approved',
        },
      },
    ],
  }));
  writeFileSync(join(reports, 'eagle-ai-proposal-run-c.json'), JSON.stringify({
    proposals: [
      {
        proposal: {
          eagle_id: 'item-3',
          status: 'approved',
        },
      },
    ],
  }));

  const paths = findReviewedProposalPaths(reports);

  assert.equal(paths.length, 1);
  assert.match(paths[0], /eagle-ai-proposal-run-a-reviewed\.json$/);
});

test('search ranks enriched proposal metadata and supports facet filters', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun] });
  const results = searchIndex(index, {
    query: 'industrial hallway',
    requireAllTerms: true,
    facets: ['setting:hallway'],
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].eagle_id, 'item-1');
  assert.ok(results[0].score > 0);
  assert.deepEqual(results[0].matched_terms.sort(), ['hallway', 'industrial']);
});

test('search exposes and filters retained review-only tags separately', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun] });
  const results = searchIndex(index, {
    query: 'railing',
    reviewTags: ['railing'],
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].eagle_id, 'item-1');
  assert.deepEqual(results[0].review_tags, ['railing']);
});

test('formats compact search results', () => {
  const index = buildSearchIndex({ snapshot, proposalRuns: [proposalRun] });
  const results = searchIndex(index, { query: 'warm lighting' });
  const output = formatSearchResults(results, { query: 'warm lighting' });

  assert.match(output, /Found 1 result/);
  assert.match(output, /item-1/);
  assert.match(output, /safe tags: .*warm lighting/);
  assert.match(output, /review tags: railing/);
});
