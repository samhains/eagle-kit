import test from 'node:test';
import assert from 'node:assert/strict';

import {
  auditItems,
  buildTaxonomyIndex,
  classifyTag,
  formatAuditMarkdown,
  normalizeTagText,
} from '../lib/audit.js';

const taxonomy = {
  version: 'test',
  tagCountPolicy: {
    minimum: 5,
    idealMin: 8,
    maximum: 25,
  },
  blockedTags: ['image', 'lighting'],
  genericTags: ['reference'],
  synonyms: {
    videogame: 'video game',
    scifi: 'sci-fi',
  },
  facets: {
    subject: {
      values: {
        interior: ['interiors'],
        character: [],
      },
    },
    medium: {
      values: {
        render: ['cgi'],
      },
    },
    domain: {
      values: {
        'video game': ['game'],
      },
    },
    style: {
      values: {
        'sci-fi': ['science fiction'],
      },
    },
    lighting: {
      values: {
        'neon lighting': ['neon-lit'],
      },
    },
    color: {
      values: {
        blue: [],
      },
    },
    composition: {
      values: {
        'wide shot': ['wide view'],
      },
    },
  },
};

test('normalizes tag text for matching', () => {
  assert.equal(normalizeTagText('  Sci_Fi   Interior  '), 'sci fi interior');
});

test('classifies controlled, synonym, blocked, and generic tags', () => {
  const index = buildTaxonomyIndex(taxonomy);

  assert.deepEqual(
    classifyTag('interior', index),
    {
      raw: 'interior',
      normalized: 'interior',
      canonical: 'interior',
      action: 'keep',
      facet: 'subject',
      reason: 'controlled tag',
    },
  );

  assert.equal(classifyTag('videogame', index).canonical, 'video game');
  assert.equal(classifyTag('videogame', index).action, 'normalize');
  assert.equal(classifyTag('image', index).action, 'blocked');
  assert.equal(classifyTag('reference', index).action, 'generic');
  assert.equal(classifyTag('Creature/Clothing', index).action, 'review');
});

test('audits item metadata without changing input rows', () => {
  const rows = [
    {
      eagle_id: 'item-1',
      name: 'Good Item',
      tags: ['interior', 'render', 'videogame', 'neon lighting', 'blue', 'wide shot', 'science fiction'],
      annotation: 'A useful description.',
      folders: ['folder'],
      is_deleted: false,
    },
    {
      eagle_id: 'item-2',
      name: 'Weak Item',
      tags: ['image', 'reference'],
      annotation: '',
      folders: [],
      is_deleted: false,
    },
  ];

  const report = auditItems(rows, taxonomy);

  assert.equal(report.dry_run, true);
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.generated_at, report.summary.generated_at);
  assert.equal(report.summary.active_items, 2);
  assert.equal(report.summary.untagged_items, 0);
  assert.equal(report.summary.missing_description_items, 1);
  assert.equal(report.summary.issue_counts.normalization_candidates, 1);
  assert.equal(report.summary.missing_facet_counts.subject, 1);
  assert.equal(report.summary.missing_facet_counts.medium, 1);
  assert.equal(report.summary.facet_item_coverage.subject, 1);
  assert.deepEqual(
    report.summary.core_facet_coverage.find(item => item.facet === 'subject'),
    {
      facet: 'subject',
      items_with_facet: 1,
      missing_items: 1,
      coverage_pct: 50,
    },
  );
  assert.equal(report.weak_items[0].eagle_id, 'item-2');
  assert.ok(report.weak_items[0].issues.includes('blocked_or_vague_tags'));

  const markdown = formatAuditMarkdown(report);
  assert.match(markdown, /Core Facet Coverage/);
  assert.match(markdown, /\| subject \| 1 \| 1 \| 50% \|/);
});
