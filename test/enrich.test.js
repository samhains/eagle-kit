import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeAnnotation, mergeTags, normalizeAnalysis } from '../src/enrich.js';

test('normalizeAnalysis adds interior tag when model marks an interior', () => {
  const result = normalizeAnalysis({
    description: 'A warm modern living room with wood floors.',
    tags: ['Living Room', 'wood', 'warm lighting'],
    interior: true,
    confidence: 0.91,
  });

  assert.equal(result.interior, true);
  assert.deepEqual(result.tags.slice(0, 2), ['interior', 'living room']);
});

test('mergeTags preserves existing tags and adds marker once', () => {
  const result = mergeTags(['Reference', 'wood'], ['wood', 'interior']);
  assert.deepEqual(result, ['Reference', 'wood', 'ai:eagle-kit', 'interior']);
});

test('mergeAnnotation replaces previous AI block without touching user notes', () => {
  const result = mergeAnnotation('Useful source note.\n\nAI description: old text', 'new text');
  assert.equal(result, 'Useful source note.\n\nAI description: new text');
});
