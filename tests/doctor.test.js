import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  candidateEagleBaseUrls,
  checkEagleApi,
  formatDoctor,
  inspectAiProvider,
  inspectArtifacts,
  inspectLibraryPath,
  runDoctor,
} from '../lib/doctor.js';

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => JSON.stringify(data),
  };
}

test('checks Eagle V2 app info and item count readiness', async () => {
  const result = await checkEagleApi({
    baseUrl: 'http://localhost:41595',
    fetchImpl: async url => {
      if (url.includes('/api/v2/app/info')) return jsonResponse({ status: 'success', data: { version: '4.0.0' } });
      if (url.includes('/api/v2/item/countAll')) return jsonResponse({ status: 'success', data: 9550 });
      throw new Error(`unexpected url ${url}`);
    },
  });

  assert.equal(result.ready, true);
  assert.equal(result.version, '4.0.0');
  assert.equal(result.count, 9550);
});

test('does not treat generic 200 responses as Eagle Web API readiness', async () => {
  const result = await checkEagleApi({
    baseUrl: 'http://localhost:41593',
    fetchImpl: async () => jsonResponse({
      appVersion: '4.0.0',
      preferences: {
        developer: {
          apiToken: 'secret-token',
        },
      },
    }),
  });

  assert.equal(result.reachable, true);
  assert.equal(result.ready, false);
  assert.equal(result.response_shape_ok, false);
  assert.equal(result.count, null);
  assert.equal(result.diagnosis.code, 'generic_app_payload');
  assert.match(result.diagnosis.message, /Build 21/);
  assert.deepEqual(result.app_info.shape.top_level_keys, ['appVersion']);
  assert.equal(result.app_info.shape.redacted_key_count, 1);
  assert.equal(JSON.stringify(result).includes('secret-token'), false);
  assert.equal(JSON.stringify(result).includes('apiToken'), false);
  assert.equal(JSON.stringify(result).includes('preferences'), false);
});

test('builds local Eagle Web API candidate URLs', () => {
  const urls = candidateEagleBaseUrls('http://localhost:41593/');

  assert.equal(urls[0], 'http://localhost:41593');
  assert.equal(urls.includes('http://localhost:41595'), true);
});

test('inspects local library fallback path', () => {
  const root = mkdtempSync(join(tmpdir(), 'eagle-kit-library-'));
  const images = join(root, 'images');
  mkdirSync(join(images, 'ITEM1.info'), { recursive: true });
  mkdirSync(join(images, 'not-item'), { recursive: true });

  const result = inspectLibraryPath(root);

  assert.equal(result.ready, true);
  assert.equal(result.item_info_dirs, 1);
});

test('doctor recommends a discovered ready Eagle Web API URL', async () => {
  const reports = mkdtempSync(join(tmpdir(), 'eagle-kit-doctor-candidate-reports-'));
  writeFileSync(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), '{}');
  writeFileSync(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), '{}');

  const result = await runDoctor({
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      EAGLE_BASE_URL: 'http://localhost:41593',
    },
    reportDir: reports,
    fetchImpl: async url => {
      if (url.includes('/rest/v1/')) return jsonResponse([]);
      if (url.startsWith('http://localhost:41593')) return jsonResponse({ appVersion: '4.0.0' });
      if (url.startsWith('http://localhost:41595') && url.includes('/api/v2/app/info')) {
        return jsonResponse({ status: 'success', data: { version: '4.0.0' } });
      }
      if (url.startsWith('http://localhost:41595') && url.includes('/api/v2/item/countAll')) {
        return jsonResponse({ status: 'success', data: 2 });
      }
      return { ok: false, status: 0, text: async () => '' };
    },
  });
  const output = formatDoctor(result);

  assert.equal(result.eagle.ready, false);
  assert.equal(result.eagle.recommended_base_url, 'http://localhost:41595');
  assert.equal(result.eagle.candidates.find(candidate => candidate.base_url === 'http://localhost:41593').diagnosis_code, 'generic_app_payload');
  assert.match(output, /Suggested Eagle Web API URL: http:\/\/localhost:41595/);
});

test('doctor explains generic Eagle app payloads separately from V2 readiness', async () => {
  const reports = mkdtempSync(join(tmpdir(), 'eagle-kit-doctor-generic-reports-'));
  writeFileSync(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), '{}');
  writeFileSync(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), '{}');

  const result = await runDoctor({
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      EAGLE_BASE_URL: 'http://localhost:41593',
    },
    reportDir: reports,
    fetchImpl: async url => {
      if (url.includes('/rest/v1/')) return jsonResponse([]);
      if (url.startsWith('http://localhost:41593')) {
        return jsonResponse({ appVersion: '4.0.0', showCollectModal: false, preferences: { developer: { apiToken: 'secret' } } });
      }
      return { ok: false, status: 0, text: async () => '' };
    },
  });
  const output = formatDoctor(result);

  assert.equal(result.eagle.diagnosis.code, 'generic_app_payload');
  assert.equal(result.readiness.can_apply_to_eagle, false);
  assert.match(output, /Eagle API diagnosis: The configured URL is returning Eagle app metadata/);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

test('reports artifact and AI readiness', () => {
  const reports = mkdtempSync(join(tmpdir(), 'eagle-kit-reports-'));
  writeFileSync(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), '{}');
  writeFileSync(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), '{}');
  writeFileSync(join(reports, 'eagle-ai-proposal-run-manual-reviewed.json'), '{}');

  assert.equal(inspectArtifacts(reports).ready, true);
  assert.equal(inspectAiProvider({ OPENROUTER_API_KEY: 'key', OPENROUTER_MODEL: 'model' }).ready, true);
  assert.equal(inspectAiProvider({}).provider, 'openrouter');
  assert.equal(inspectAiProvider({}).model, 'google/gemini-3.5-flash');
  assert.equal(inspectAiProvider({ GEMINI_API_KEY: 'key' }).provider, 'gemini');
  assert.equal(inspectAiProvider({ GEMINI_API_KEY: 'key' }).model, 'gemini-3.5-flash');
  assert.equal(inspectAiProvider({}).ready, false);
});

test('formats combined doctor readiness report', async () => {
  const reports = mkdtempSync(join(tmpdir(), 'eagle-kit-doctor-reports-'));
  writeFileSync(join(reports, 'eagle-baseline-snapshot-2026-05-23T00-00-00-000Z.json'), '{}');
  writeFileSync(join(reports, 'eagle-metadata-audit-2026-05-23T00-00-00-000Z.json'), '{}');
  const library = mkdtempSync(join(tmpdir(), 'eagle-kit-doctor-library-'));
  mkdirSync(join(library, 'images', 'ITEM1.info'), { recursive: true });

  const result = await runDoctor({
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      EAGLE_BASE_URL: 'http://localhost:41595',
      EAGLE_LIBRARY_PATH: library,
      OPENROUTER_API_KEY: 'openrouter-key',
    },
    reportDir: reports,
    fetchImpl: async url => {
      if (url.includes('/api/v2/app/info')) return jsonResponse({ status: 'success', data: { version: '4.0.0' } });
      if (url.includes('/api/v2/item/countAll')) return jsonResponse({ status: 'success', data: 3 });
      if (url.includes('/rest/v1/')) return jsonResponse([]);
      throw new Error(`unexpected url ${url}`);
    },
  });

  const output = formatDoctor(result);

  assert.equal(result.readiness.can_audit, true);
  assert.equal(result.readiness.can_publish_workflow, true);
  assert.equal(result.readiness.can_apply_schema, false);
  assert.equal(result.schema_apply.db_url_configured, false);
  assert.equal(result.schema_apply.schema_safety.ready, true);
  assert.match(output, /Eagle API: ready/);
  assert.match(output, /AI provider: ready/);
  assert.match(output, /Schema apply: not ready \(missing_SUPABASE_DB_URL\)/);
  assert.match(output, /Schema safety: ready \(9\/9 RLS tables, 2\/2 security-invoker views, 0 security definer\)/);
  assert.match(output, /openrouter\/google\/gemini-3\.5-flash/);
  assert.match(output, /eagle_item_search: ready/);
});
