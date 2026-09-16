import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildProposalManifest,
  formatProposalManifestMarkdown,
} from '../lib/proposal-manifest.js';

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'eagle-kit-proposal-manifest-'));
}

test('builds a read-only manifest for prepared proposal prompts and images', () => {
  const root = tempDir();
  const imagePath = join(root, 'item.jpg');
  writeFileSync(imagePath, Buffer.from([1, 2, 3, 4]));
  const prompt = JSON.stringify({
    current_item: {
      eagle_id: 'item-1',
      name: 'Warm corridor',
      current_tags: ['interior', 'warm lighting'],
      folders: ['References'],
      annotation: '',
      audit_score: 42,
      audit_issues: ['missing_core_facets'],
      missing_facets: ['composition', 'domain'],
    },
  }, null, 2);

  const manifest = buildProposalManifest({
    proposalPath: 'reports/eagle-ai-proposal-run-prepared.json',
    includeImagePreviews: true,
    promptPreviewChars: 120,
    run: {
      provider: 'openrouter',
      model: 'google/gemini-3.5-flash',
      prompt_version: 'eagle-metadata-v1',
      taxonomy_version: 'test',
      status: 'prepared',
      proposals: [
        {
          eagle_id: 'item-1',
          name: 'Warm corridor',
          audit_score: 42,
          audit_issues: ['missing_core_facets'],
          image_path: imagePath,
          has_image: true,
          prompt,
          request: {
            provider: 'openrouter',
            model: 'google/gemini-3.5-flash',
            prompt_version: 'eagle-metadata-v1',
            image_mode: 'local-image-path',
            max_image_bytes: 4_000_000,
          },
          status: 'prepared',
        },
      ],
    },
  });
  const markdown = formatProposalManifestMarkdown(manifest);

  assert.equal(manifest.kind, 'eagle_proposal_manifest');
  assert.equal(manifest.writes_to_eagle, false);
  assert.equal(manifest.writes_to_supabase, false);
  assert.equal(manifest.model_calls_made, false);
  assert.equal(manifest.summary.item_count, 1);
  assert.equal(manifest.summary.prompt_count, 1);
  assert.equal(manifest.summary.image_requested_count, 1);
  assert.equal(manifest.summary.image_available_count, 1);
  assert.equal(manifest.options.include_image_previews, true);
  assert.equal(manifest.options.prompt_preview_chars, 120);
  assert.equal(manifest.summary.audit_issue_counts.missing_core_facets, 1);
  assert.equal(manifest.summary.missing_facet_counts.composition, 1);
  assert.equal(manifest.items[0].prompt_sha256.length, 64);
  assert.equal(manifest.items[0].image.bytes, 4);
  assert.deepEqual(manifest.items[0].current_tags, ['interior', 'warm lighting']);
  assert.match(markdown, /Eagle AI Proposal Manifest/);
  assert.match(markdown, /Pre-Execution Review Sheet/);
  assert.match(markdown, /!\[item-1 Warm corridor\]/);
  assert.match(markdown, /Prompt SHA-256/);
  assert.match(markdown, /No Eagle or Supabase metadata was changed|Writes to Eagle: no/);
  assert.match(markdown, /composition, domain/);
});
