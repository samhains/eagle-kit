import test from 'node:test';
import assert from 'node:assert/strict';

import {
  auditProposalRun,
  formatProposalQualityMarkdown,
} from '../lib/proposal-quality.js';

const taxonomy = {
  slug: 'default',
  version: 'test',
  requiredFields: [
    'description',
    'primary_subject',
    'medium',
    'domain',
    'style',
    'lighting',
    'color',
    'composition',
    'search_tags',
    'confidence',
    'review_needed',
  ],
  tagCountPolicy: { minimum: 5, maximum: 25 },
  confidencePolicy: {
    autoApply: { min: 0.9 },
    reviewOnly: { min: 0.5 },
  },
};

const goodProposal = {
  eagle_id: 'item-1',
  status: 'approved',
  current_tags: ['interior'],
  proposed_tags: ['interior', 'render', 'blue', 'warm lighting', 'wide shot'],
  safe_auto_tags: ['render', 'blue', 'warm lighting', 'wide shot'],
  review_tags: [],
  blocked_tags: [],
  facets: {
    subject: 'interior',
    medium: 'render',
    domain: ['reference'],
    style: ['minimal'],
    lighting: ['warm lighting'],
    color: ['blue'],
    composition: ['wide shot'],
  },
  description: 'A useful proposal.',
  confidence: 0.94,
  review_needed: false,
};

test('proposal quality report marks approved complete proposals apply-ready', () => {
  const report = auditProposalRun({
    taxonomy,
    run: {
      status: 'completed',
      provider: 'codex-manual',
      model: 'codex-visual-review',
      proposals: [{ status: 'approved', proposal: goodProposal }],
    },
  });

  assert.equal(report.dry_run, true);
  assert.equal(report.writes_to_eagle, false);
  assert.equal(report.writes_to_supabase, false);
  assert.equal(report.summary.item_count, 1);
  assert.equal(report.summary.ready_for_apply_count, 1);
  assert.equal(report.summary.error_item_count, 0);
  assert.equal(report.items[0].recommended_action, 'ready_for_apply_dry_run');
});

test('proposal quality report catches missing fields and unsafe approved proposals', () => {
  const report = auditProposalRun({
    taxonomy,
    run: {
      status: 'completed',
      proposals: [
        {
          status: 'approved',
          proposal: {
            eagle_id: 'item-2',
            status: 'approved',
            proposed_tags: ['image'],
            safe_auto_tags: [],
            review_tags: ['cyber reality'],
            blocked_tags: ['image'],
            facets: {},
            description: '',
            confidence: 0.4,
            review_needed: true,
          },
        },
      ],
    },
  });

  assert.equal(report.summary.error_item_count, 1);
  assert.equal(report.items[0].recommended_action, 'repair_or_reject');
  assert.equal(report.summary.issue_counts.blocked_tags_present, 1);
  assert.equal(report.summary.issue_counts.approved_but_review_needed, 1);
  assert.equal(report.summary.issue_counts.missing_required_field > 0, true);
});

test('proposal quality allows approved safe subsets with retained review tags', () => {
  const report = auditProposalRun({
    taxonomy,
    run: {
      status: 'completed',
      proposals: [
        {
          status: 'approved',
          proposal: {
            ...goodProposal,
            eagle_id: 'item-review-retained',
            safe_auto_tags: ['render', 'blue', 'warm lighting'],
            review_tags: ['specific mural claim'],
            proposed_tags: ['render', 'blue', 'warm lighting', 'specific mural claim'],
            confidence: 0.86,
            review_needed: true,
          },
        },
      ],
    },
  });

  assert.equal(report.summary.ready_for_apply_count, 1);
  assert.equal(report.summary.error_item_count, 0);
  assert.equal(report.items[0].recommended_action, 'ready_for_apply_dry_run');
  assert.equal(report.summary.issue_counts.review_tags_present, 1);
});

test('proposal quality report handles prepared entries without proposal payloads', () => {
  const report = auditProposalRun({
    taxonomy,
    run: {
      status: 'prepared',
      proposals: [{ eagle_id: 'item-3', status: 'prepared' }],
    },
  });

  assert.equal(report.items[0].recommended_action, 'execute_or_import_proposal');
  assert.equal(report.summary.issue_counts.missing_proposal_payload, 1);
});

test('formats proposal quality markdown', () => {
  const report = auditProposalRun({
    taxonomy,
    run: {
      status: 'completed',
      proposals: [{ status: 'approved', proposal: goodProposal }],
    },
  });
  const markdown = formatProposalQualityMarkdown(report);

  assert.match(markdown, /Eagle Proposal Quality Report/);
  assert.match(markdown, /Ready for apply dry-run: 1/);
  assert.match(markdown, /item-1/);
});
