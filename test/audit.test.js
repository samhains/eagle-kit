import test from 'node:test';
import assert from 'node:assert/strict';
import { auditAsset, auditAssets } from '../src/audit.js';
import { loadTaxonomy } from '../src/taxonomy.js';

test('auditAsset scores rich metadata higher than thin metadata', () => {
  const taxonomy = loadTaxonomy();
  const rich = auditAsset({
    eagle_id: 'rich',
    name: 'warm living room',
    eagle_tags: ['interior', 'living room', 'wood', 'warm lighting', 'modern', 'wide shot'],
    ai_description: 'A warm modern living room with wood floors and soft seating.',
  }, taxonomy);

  const thin = auditAsset({
    eagle_id: 'thin',
    name: 'untitled',
    eagle_tags: ['reference'],
  }, taxonomy);

  assert.ok(rich.score > thin.score);
  assert.equal(rich.issues.includes('missing_facets'), false);
  assert.ok(thin.issues.includes('thin_tags'));
});

test('auditAssets reports unmatched tags so the scheme can be tuned', () => {
  const taxonomy = loadTaxonomy();
  const result = auditAssets([
    { eagle_id: 'a', eagle_tags: ['dreamcore', 'cyber'] },
    { eagle_id: 'b', eagle_tags: ['dreamcore', 'interior'] },
  ], { taxonomy });

  assert.equal(result.summary.total, 2);
  assert.deepEqual(result.summary.topUnmatchedTags[0], { value: 'dreamcore', count: 2 });
});
