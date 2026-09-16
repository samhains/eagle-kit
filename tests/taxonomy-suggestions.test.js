import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildTaxonomyIndex,
  classifyTag,
} from '../lib/audit.js';
import {
  buildTaxonomySuggestions,
  formatTaxonomySuggestionsMarkdown,
  validateTaxonomy,
} from '../lib/taxonomy-suggestions.js';

const taxonomy = {
  slug: 'default',
  version: 'test',
  blockedTags: ['image', 'lighting and color'],
  genericTags: ['reference'],
  synonyms: {
    scifi: 'sci-fi',
    textural: 'texture',
  },
  facets: {
    subject: { values: { interior: [], character: [] } },
    medium: { values: { render: [], texture: [] } },
    style: { values: { 'sci-fi': [] } },
    lighting: { values: { 'warm lighting': [] } },
    color: { values: { blue: [] } },
    setting: { values: { hallway: [] } },
  },
};

const report = {
  summary: { generated_at: 'now' },
  items: [
    {
      eagle_id: 'item-1',
      name: 'One',
      score: 40,
      tag_classifications: [
        { raw: 'scifi', normalized: 'scifi', canonical: 'sci-fi', action: 'normalize', facet: 'style', reason: 'synonym' },
        { raw: 'Lighting and Color', normalized: 'lighting and color', canonical: 'lighting and color', action: 'blocked', reason: 'blocked' },
        { raw: 'industrial hallway', normalized: 'industrial hallway', canonical: 'industrial hallway', action: 'unmapped', reason: 'not in taxonomy yet' },
        { raw: 'folder/bunker', normalized: 'folder/bunker', canonical: 'folder/bunker', action: 'review', reason: 'compound' },
      ],
    },
    {
      eagle_id: 'item-2',
      name: 'Two',
      score: 50,
      tag_classifications: [
        { raw: 'scifi', normalized: 'scifi', canonical: 'sci-fi', action: 'normalize', facet: 'style', reason: 'synonym' },
        { raw: 'Lighting and Color', normalized: 'lighting and color', canonical: 'lighting and color', action: 'blocked', reason: 'blocked' },
        { raw: 'industrial hallway', normalized: 'industrial hallway', canonical: 'industrial hallway', action: 'unmapped', reason: 'not in taxonomy yet' },
        { raw: 'folder/bunker', normalized: 'folder/bunker', canonical: 'folder/bunker', action: 'review', reason: 'compound' },
      ],
    },
  ],
};

test('builds reviewable taxonomy suggestions from audit evidence', () => {
  const suggestions = buildTaxonomySuggestions({ report, taxonomy, minCount: 2, limit: 10 });

  assert.equal(suggestions.summary.normalization, 1);
  assert.equal(suggestions.summary.blocked_or_vague, 1);
  assert.equal(suggestions.summary.split_or_prefixed, 1);
  assert.equal(suggestions.summary.promote_or_map, 1);
  assert.equal(suggestions.candidates.normalization[0].canonical, 'sci-fi');
  assert.equal(suggestions.candidates.normalization[0].resolved, true);
  assert.equal(suggestions.candidates.normalization[0].action, 'already_controlled_normalization');
  assert.equal(suggestions.candidates.promote_or_map[0].suggested_facet, 'setting');
});

test('formats taxonomy suggestion markdown', () => {
  const suggestions = buildTaxonomySuggestions({ report, taxonomy, minCount: 2, limit: 10 });
  const markdown = formatTaxonomySuggestionsMarkdown(suggestions);

  assert.match(markdown, /Eagle Taxonomy Candidate Report/);
  assert.match(markdown, /controlled_normalizations: 1/);
  assert.match(markdown, /Existing Normalizations/);
  assert.match(markdown, /already_controlled_normalization/);
  assert.match(markdown, /industrial hallway/);
  assert.match(markdown, /scifi/);
});

test('validates taxonomy duplicate and synonym target problems', () => {
  const result = validateTaxonomy({
    facets: {
      subject: { values: { interior: [] } },
      setting: { values: { interior: [] } },
    },
    synonyms: {
      loop: 'loop',
      unknown: 'missing target',
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.warnings.some(problem => problem.type === 'duplicate_canonical'), true);
  assert.equal(result.warnings.some(problem => problem.type === 'self_synonym'), true);
  assert.equal(result.errors.some(problem => problem.type === 'synonym_target_not_controlled'), true);
});

test('real taxonomy controls promoted audit candidates without accepting unknown tags', () => {
  const realTaxonomy = JSON.parse(readFileSync('metadata/taxonomy.json', 'utf8'));
  const index = buildTaxonomyIndex(realTaxonomy);

  assert.equal(realTaxonomy.version, '0.3.4');
  assert.deepEqual(classifyTag('night', index), {
    raw: 'night',
    normalized: 'night',
    canonical: 'night lighting',
    action: 'normalize',
    facet: 'lighting',
    reason: 'synonym or variant',
  });
  assert.equal(classifyTag('cityscape', index).facet, 'setting');
  assert.equal(classifyTag('collage', index).facet, 'medium');
  assert.equal(classifyTag('dark gray', index).canonical, 'dark grey');
  assert.equal(classifyTag('lights', index).canonical, 'light fixture');
  assert.equal(classifyTag('warm', index).canonical, 'warm palette');
  assert.equal(classifyTag('metallic', index).canonical, 'metal');
  assert.equal(classifyTag('screen', index).facet, 'notable_object');
  assert.equal(classifyTag('artwork', index).action, 'generic');
  assert.equal(classifyTag('mystery style', index).action, 'unmapped');
});
