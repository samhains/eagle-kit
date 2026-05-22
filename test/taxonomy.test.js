import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTags, loadTaxonomy, normalizeTagList } from '../src/taxonomy.js';

test('normalizes first-pass vocabulary into stable search terms', () => {
  const taxonomy = loadTaxonomy();
  assert.deepEqual(
    normalizeTagList(['Videogame', 'Graphic-Design', 'Textural', 'Interiors'], taxonomy),
    ['video game', 'graphic design', 'texture', 'interior'],
  );
});

test('classifies normalized tags into facets', () => {
  const taxonomy = loadTaxonomy();
  const result = classifyTags(['interiors', 'living room', 'warm light', 'wide'], taxonomy);

  assert.deepEqual(result.facets.subject, ['interior']);
  assert.deepEqual(result.facets.interior, ['living room']);
  assert.deepEqual(result.facets.lighting, ['warm lighting']);
  assert.deepEqual(result.facets.composition, ['wide shot']);
});
