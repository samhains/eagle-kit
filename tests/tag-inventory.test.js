import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildTagInventoryReport,
  formatTagInventoryMarkdown,
} from '../lib/tag-inventory.js';

const taxonomy = {
  slug: 'test',
  version: '0.1',
  synonyms: {
    videogame: 'video game',
    dark: 'dark palette',
  },
  blockedTags: ['light'],
  genericTags: ['art'],
  facets: {
    domain: { values: { 'video game': ['game'] } },
    color: { values: { 'dark palette': [] } },
    subject: { values: { character: [] } },
  },
};

test('builds a no-write inventory for existing Eagle-visible tags', () => {
  const report = {
    summary: {
      active_items: 3,
      tagged_items: 2,
      untagged_items: 1,
      missing_description_items: 1,
      core_facet_coverage: [
        { facet: 'subject', items_with_facet: 1, missing_items: 2, coverage_pct: 33 },
      ],
    },
    items: [
      {
        eagle_id: 'item-1',
        name: 'Game character',
        score: 80,
        tags: ['Videogame', 'character', 'light'],
        issues: ['blocked_or_vague_tags'],
        tag_classifications: [
          { raw: 'Videogame', normalized: 'videogame', canonical: 'video game', action: 'normalize', facet: 'domain', reason: 'synonym or variant' },
          { raw: 'character', normalized: 'character', canonical: 'character', action: 'keep', facet: 'subject', reason: 'controlled tag' },
          { raw: 'light', normalized: 'light', canonical: 'light', action: 'blocked', facet: null, reason: 'blocked or too vague' },
        ],
      },
      {
        eagle_id: 'item-2',
        name: 'Poster',
        score: 55,
        tags: ['Graphic/Poster', 'art', 'mystery term'],
        issues: ['prefixed_or_review_tags', 'generic_tags', 'unmapped_tags'],
        tag_classifications: [
          { raw: 'Graphic/Poster', normalized: 'graphic/poster', canonical: 'graphic/poster', action: 'review', facet: null, reason: 'compound or prefixed tag should become plain searchable tags' },
          { raw: 'art', normalized: 'art', canonical: 'art', action: 'generic', facet: null, reason: 'generic low-signal tag' },
          { raw: 'mystery term', normalized: 'mystery term', canonical: 'mystery term', action: 'unmapped', facet: null, reason: 'not in taxonomy yet' },
        ],
      },
    ],
  };

  const inventory = buildTagInventoryReport({ report, taxonomy, topLimit: 10 });
  const markdown = formatTagInventoryMarkdown(inventory);

  assert.equal(inventory.kind, 'eagle_tag_inventory');
  assert.equal(inventory.writes_to_eagle, false);
  assert.equal(inventory.writes_to_supabase, false);
  assert.equal(inventory.operating_recommendation.preserve_existing_eagle_tags, true);
  assert.equal(inventory.operating_recommendation.start_fresh_by_wiping_tags, false);
  assert.equal(inventory.summary.unique_tag_count, 6);
  assert.equal(inventory.summary.total_tag_assignments, 6);
  assert.equal(inventory.summary.action_assignment_counts.keep, 1);
  assert.equal(inventory.summary.action_assignment_counts.normalize, 1);
  assert.equal(inventory.summary.action_assignment_counts.blocked, 1);
  assert.equal(inventory.summary.review_queue_unique_count, 5);
  assert.equal(inventory.top_normalizations[0].normalized_tag, 'videogame');
  assert.equal(inventory.top_low_signal_tags.some(item => item.normalized_tag === 'light'), true);
  assert.equal(inventory.top_compound_or_prefixed_tags[0].recommendation, 'split_or_unprefix');
  assert.equal(inventory.review_queue.some(item => item.recommendation === 'review_cleanup_replacement'), true);
  assert.match(markdown, /Eagle Existing Tag Inventory/);
  assert.match(markdown, /Preserve existing Eagle tags: yes/);
  assert.match(markdown, /Wipe and start fresh: no/);
});
