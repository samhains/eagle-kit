import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  buildGeminiPayload,
  buildOpenRouterPayload,
  buildManualProposalRun,
  buildProposalPrompt,
  buildProposalRun,
  defaultModelForProvider,
  executeProposalRun,
  extractGeminiJson,
  normalizeProposalResponse,
  selectProposalCandidates,
} from '../lib/proposals.js';

const taxonomy = {
  slug: 'default',
  version: 'test',
  visibleTagPolicy: { style: 'plain-natural-language' },
  requiredFields: ['description', 'search_tags', 'confidence', 'review_needed'],
  tagCountPolicy: { minimum: 5, idealMin: 8, idealMax: 15, maximum: 25 },
  safeBroadTags: ['interior', 'render', 'blue'],
  reviewSensitiveTags: ['cyber reality'],
  blockedTags: ['image'],
  genericTags: [],
  synonyms: { scifi: 'sci-fi' },
  facets: {
    subject: { values: { interior: [] } },
    medium: { values: { render: [] } },
    style: { values: { 'cyber reality': [], 'sci-fi': [] } },
    color: { values: { blue: [] } },
    composition: { values: { 'wide shot': [] } },
  },
};

const row = {
  eagle_id: 'item-1',
  name: 'Interior Reference',
  ext: 'jpg',
  width: 100,
  height: 200,
  tags: ['image', 'scifi'],
  folders: ['folder'],
  annotation: '',
};

const audit = {
  eagle_id: 'item-1',
  name: 'Interior Reference',
  score: 40,
  issues: ['blocked_or_vague_tags'],
  missing_facets: ['subject'],
  tag_classifications: [
    { raw: 'image', action: 'blocked', canonical: 'image', reason: 'blocked' },
    { raw: 'scifi', action: 'normalize', canonical: 'sci-fi', facet: 'style', reason: 'synonym' },
  ],
};

const compositionAudit = {
  eagle_id: 'item-2',
  name: 'Composition Reference',
  score: 45,
  issues: ['missing_core_facets'],
  missing_facets: ['composition'],
  tag_classifications: [],
};

test('selects weak proposal candidates from audit and snapshot', () => {
  const report = { items: [audit] };
  const snapshot = { rows: [row] };
  const candidates = selectProposalCandidates(report, snapshot, { limit: 1 });

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].row.eagle_id, 'item-1');
});

test('selects proposal candidates by missing facet', () => {
  const report = { items: [audit, compositionAudit] };
  const snapshot = {
    rows: [
      row,
      { ...row, eagle_id: 'item-2', name: 'Composition Reference' },
    ],
  };
  const candidates = selectProposalCandidates(report, snapshot, {
    limit: 5,
    missingFacets: ['composition'],
  });

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].audit.eagle_id, 'item-2');
});

test('selects proposal candidates by explicit ids in requested order', () => {
  const report = {
    items: [
      audit,
      compositionAudit,
      { ...audit, eagle_id: 'item-3', name: 'Third', score: 1, issues: [], missing_facets: [] },
    ],
  };
  const snapshot = {
    rows: [
      row,
      { ...row, eagle_id: 'item-2', name: 'Composition Reference' },
      { ...row, eagle_id: 'item-3', name: 'Third' },
    ],
  };
  const candidates = selectProposalCandidates(report, snapshot, {
    limit: 5,
    ids: ['item-2', 'item-1'],
  });

  assert.deepEqual(candidates.map(candidate => candidate.audit.eagle_id), ['item-2', 'item-1']);
});

test('builds proposal prompt with current metadata and strict JSON instruction', () => {
  const prompt = buildProposalPrompt({ row, audit, taxonomy });
  const parsed = JSON.parse(prompt);

  assert.match(parsed.rules.join(' '), /Return strict JSON only/);
  assert.equal(parsed.current_item.eagle_id, 'item-1');
  assert.deepEqual(parsed.current_item.current_tags, ['image', 'scifi']);
});

test('builds OpenRouter multimodal-compatible payload', () => {
  const payload = buildOpenRouterPayload({ model: 'google/gemini-3.5-flash', prompt: '{"task":"x"}' });

  assert.equal(payload.model, 'google/gemini-3.5-flash');
  assert.equal(payload.messages[1].content[0].type, 'text');
  assert.deepEqual(payload.response_format, { type: 'json_object' });
});

test('builds Gemini structured multimodal payload', () => {
  const payload = buildGeminiPayload({ prompt: '{"task":"x"}' });

  assert.equal(payload.contents[0].role, 'user');
  assert.equal(payload.contents[0].parts.at(-1).text.includes('Return strict JSON only'), true);
  assert.equal(payload.generationConfig.responseFormat.text.mimeType, 'application/json');
  assert.equal(payload.generationConfig.responseFormat.text.schema.properties.search_tags.type, 'array');
});

test('selects default model by provider', () => {
  assert.equal(DEFAULT_PROVIDER, 'openrouter');
  assert.equal(DEFAULT_MODEL, 'google/gemini-3.5-flash');
  assert.equal(defaultModelForProvider('gemini', {}), 'gemini-3.5-flash');
  assert.equal(defaultModelForProvider('openrouter', {}), 'google/gemini-3.5-flash');
  assert.equal(defaultModelForProvider('gemini', { GEMINI_MODEL: 'gemini-custom' }), 'gemini-custom');
});

test('normalizes proposal response into safe and reviewed tags', () => {
  const proposal = normalizeProposalResponse({
    responseJson: {
      description: 'A blue sci-fi interior.',
      primary_subject: 'interior',
      secondary_subjects: ['architecture'],
      materials: ['metal'],
      notable_objects: ['screen'],
      camera_view: ['wide shot'],
      search_tags: ['interior', 'render', 'blue', 'cyber reality', 'mystery style', 'image'],
      confidence: 0.92,
      review_needed: false,
    },
    row,
    audit,
    taxonomy,
    rawResponse: { id: 'raw' },
  });

  assert.deepEqual(proposal.safe_auto_tags.sort(), ['blue', 'interior', 'render']);
  assert.deepEqual(proposal.review_tags, ['cyber reality', 'mystery style']);
  assert.deepEqual(proposal.blocked_tags, ['image']);
  assert.equal(proposal.review_needed, true);
  assert.deepEqual(proposal.facets.subject, ['interior', 'architecture']);
  assert.deepEqual(proposal.facets.material, 'metal');
  assert.deepEqual(proposal.facets.notable_object, 'screen');
  assert.deepEqual(proposal.facets.composition, 'wide shot');
});

test('extracts Gemini JSON responses', () => {
  const parsed = extractGeminiJson({
    candidates: [
      {
        content: {
          parts: [{ text: '{"description":"x","search_tags":["interior"]}' }],
        },
      },
    ],
  });

  assert.equal(parsed.description, 'x');
  assert.deepEqual(parsed.search_tags, ['interior']);
});

test('builds a prepared proposal run without model calls', () => {
  const run = buildProposalRun({
    candidates: [{ row, audit }],
    taxonomy,
    provider: 'openrouter',
    model: 'google/gemini-3.5-flash',
  });

  assert.equal(run.status, 'prepared');
  assert.equal(run.dry_run, true);
  assert.equal(run.writes_to_eagle, false);
  assert.equal(run.writes_to_supabase, false);
  assert.ok(run.generated_at);
  assert.equal(run.proposals.length, 1);
  assert.equal(run.proposals[0].status, 'prepared');
  assert.equal(run.proposals[0].request.image_mode, 'metadata-only');
});

test('executes a Gemini proposal run through proposal gates', async () => {
  const run = buildProposalRun({
    candidates: [{ row, audit }],
    taxonomy,
    provider: 'gemini',
    model: 'gemini-3.5-flash',
  });

  const executed = await executeProposalRun({
    run,
    taxonomy,
    snapshot: { rows: [row] },
    report: { items: [audit] },
    geminiApiKey: 'gemini-key',
    fetchImpl: async (url, options) => {
      assert.match(url, /gemini-3\.5-flash:generateContent$/);
      assert.equal(options.headers['x-goog-api-key'], 'gemini-key');
      const body = JSON.parse(options.body);
      assert.equal(body.generationConfig.responseFormat.text.mimeType, 'application/json');
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      description: 'A blue rendered interior.',
                      primary_subject: 'interior',
                      content_type: 'environment',
                      medium: 'render',
                      domain: ['reference'],
                      style: ['sci-fi'],
                      lighting: ['soft lighting'],
                      color: ['blue'],
                      composition: ['wide shot'],
                      search_tags: ['interior', 'render', 'blue', 'sci-fi', 'wide shot'],
                      confidence: 0.91,
                      review_needed: false,
                      metadata_source: 'ai:eagle-kit',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    },
    log: () => {},
  });

  assert.equal(executed.status, 'completed');
  assert.equal(executed.proposals[0].status, 'pending_review');
  assert.equal(executed.proposals[0].proposal.description, 'A blue rendered interior.');
  assert.equal(executed.proposals[0].proposal.facets.subject, 'interior');
  assert.deepEqual(executed.proposals[0].proposal.safe_auto_tags.sort(), ['blue', 'interior', 'render', 'sci-fi', 'wide shot']);
});

test('builds manual visual proposal run through normal proposal gates', () => {
  const run = buildManualProposalRun({
    observations: [
      {
        eagle_id: 'item-1',
        response: {
          description: 'A blue rendered interior.',
          primary_subject: 'interior',
          medium: 'render',
          search_tags: ['interior', 'render', 'blue', 'cyber reality'],
          confidence: 0.91,
          review_needed: true,
        },
      },
    ],
    taxonomy,
    snapshot: { rows: [row] },
    report: { items: [audit] },
    source: 'codex-visual-review',
  });

  assert.equal(run.status, 'completed');
  assert.equal(run.dry_run, true);
  assert.equal(run.writes_to_eagle, false);
  assert.equal(run.writes_to_supabase, false);
  assert.equal(run.proposals[0].status, 'pending_review');
  assert.equal(run.proposals[0].proposal.eagle_id, 'item-1');
  assert.deepEqual(run.proposals[0].proposal.safe_auto_tags.sort(), ['blue', 'interior', 'render']);
  assert.deepEqual(run.proposals[0].proposal.review_tags, ['cyber reality']);
});
