import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDescriptionAuditReport,
  formatDescriptionAuditMarkdown,
} from '../lib/description-audit.js';

test('builds a no-write audit for missing and weak existing descriptions', () => {
  const snapshot = {
    rows: [
      {
        eagle_id: 'item-1',
        name: 'Missing description',
        annotation: '',
        tags: ['interior'],
        is_deleted: false,
      },
      {
        eagle_id: 'item-2',
        name: 'Thin description',
        annotation: 'Blue room.',
        tags: ['blue'],
        is_deleted: false,
      },
      {
        eagle_id: 'item-3',
        name: 'Useful description',
        annotation: 'A wide render of a concrete sci-fi interior with cool blue lighting, reflective glass panels, and a centered symmetrical corridor composition.',
        tags: ['render', 'blue'],
        is_deleted: false,
      },
      {
        eagle_id: 'item-4',
        name: 'Deleted item',
        annotation: '',
        tags: [],
        is_deleted: true,
      },
    ],
  };
  const auditReport = {
    items: [
      { eagle_id: 'item-1', score: 33, issues: ['missing_description', 'missing_core_facets'], missing_facets: ['composition'] },
      { eagle_id: 'item-2', score: 62, issues: ['thin_tags'], missing_facets: ['domain'] },
      { eagle_id: 'item-3', score: 90, issues: [], missing_facets: [] },
    ],
  };

  const report = buildDescriptionAuditReport({
    snapshot,
    auditReport,
    sourceSnapshotPath: 'reports/snapshot.json',
    sourceAuditPath: 'reports/audit.json',
    topLimit: 10,
  });
  const markdown = formatDescriptionAuditMarkdown(report);

  assert.equal(report.kind, 'eagle_description_audit');
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.operating_recommendation.preserve_existing_descriptions, true);
  assert.equal(report.operating_recommendation.overwrite_existing_descriptions_by_default, false);
  assert.equal(report.summary.active_items, 3);
  assert.equal(report.summary.missing_description_count, 1);
  assert.equal(report.summary.weak_description_count, 2);
  assert.equal(report.summary.usable_description_count, 1);
  assert.equal(report.high_priority_enrichment[0].eagle_id, 'item-1');
  assert.equal(report.thin_descriptions[0].eagle_id, 'item-2');
  assert.equal(report.usable_description_samples[0].eagle_id, 'item-3');
  assert.match(markdown, /Eagle Description Audit/);
  assert.match(markdown, /Overwrite existing descriptions by default: no/);
  assert.match(markdown, /generate_description/);
});
