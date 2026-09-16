import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_PROVIDER,
  defaultModelForProvider,
  findLatestReportPaths,
} from './proposals.js';
import { buildSchemaApplyPlan } from './schema-apply.js';
import { findLatestProposalPath } from './search.js';
import { metadataDoctor, supabaseConfig } from './supabase-publish.js';

export const DEFAULT_EAGLE_BASE_URL = 'http://localhost:41595';
export const DEFAULT_EAGLE_PORT_CANDIDATES = [41590, 41591, 41592, 41593, 41594, 41595, 41596, 41597, 41598, 41599, 41600];

function withTimeout(signal, timeoutMs) {
  if (!timeoutMs) return { signal, clear: () => {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function eagleUrl(baseUrl, path, token = '') {
  const url = new URL(path, `${baseUrl.replace(/\/$/, '')}/`);
  if (token) url.searchParams.set('token', token);
  return url.toString();
}

async function fetchJson(url, {
  fetchImpl = fetch,
  timeoutMs = 2500,
} = {}) {
  const timeout = withTimeout(null, timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: timeout.signal });
    const text = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      data: parseJson(text),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error.name === 'AbortError' ? 'timeout' : error.message,
    };
  } finally {
    timeout.clear();
  }
}

function isEagleSuccess(response) {
  return response.ok && response.data?.status === 'success';
}

function eagleData(response) {
  return response.data?.data ?? null;
}

const SENSITIVE_SHAPE_KEYS = new Set([
  'apiKey',
  'apiToken',
  'auth',
  'keybinds',
  'password',
  'preferences',
  'secret',
  'token',
]);

function safeShapeKeys(value) {
  const keys = Object.keys(value || {});
  const safe = keys.filter(key => !SENSITIVE_SHAPE_KEYS.has(key));
  return {
    keys: safe.slice(0, 20),
    redactedCount: keys.length - safe.length,
  };
}

function responseShape(response) {
  const data = response.data;
  if (data === null || data === undefined) return { data_type: 'empty' };
  if (Array.isArray(data)) return { data_type: 'array', item_count: data.length };
  if (typeof data !== 'object') return { data_type: typeof data };
  const topLevel = safeShapeKeys(data);

  const shape = {
    data_type: 'object',
    top_level_keys: topLevel.keys,
  };
  if (topLevel.redactedCount) shape.redacted_key_count = topLevel.redactedCount;
  if (typeof data.status === 'string') shape.status = data.status;
  if (typeof data.message === 'string') shape.message = data.message.slice(0, 500);
  const nested = data.data;
  if (Array.isArray(nested)) {
    shape.payload_type = 'array';
    shape.payload_count = nested.length;
  } else if (nested && typeof nested === 'object') {
    const payload = safeShapeKeys(nested);
    shape.payload_type = 'object';
    shape.payload_keys = payload.keys;
    if (payload.redactedCount) shape.payload_redacted_key_count = payload.redactedCount;
    if (Array.isArray(nested.data)) shape.payload_data_count = nested.data.length;
    if (Number.isFinite(Number(nested.total))) shape.total = Number(nested.total);
    if (Number.isFinite(Number(nested.offset))) shape.offset = Number(nested.offset);
    if (Number.isFinite(Number(nested.limit))) shape.limit = Number(nested.limit);
  } else if (nested !== null && nested !== undefined) {
    shape.payload_type = typeof nested;
  }
  return shape;
}

function summarizeHttpResponse(response) {
  return {
    ok: Boolean(response.ok),
    status: response.status || 0,
    error: response.error || null,
    shape: responseShape(response),
  };
}

function shapeHasKey(summary, key) {
  return (summary?.shape?.top_level_keys || []).includes(key);
}

function isGenericEagleAppPayload(summary) {
  const shape = summary?.shape || {};
  return shape.data_type === 'object'
    && !shape.status
    && shapeHasKey(summary, 'appVersion');
}

function diagnoseEagleApi(check) {
  if (check.ready) {
    return {
      code: 'web_api_v2_ready',
      message: 'Eagle Web API V2 returned the documented response shape.',
    };
  }
  if (!check.reachable) {
    return {
      code: 'unreachable',
      message: 'No Eagle HTTP server responded at the configured URL.',
    };
  }
  if (isGenericEagleAppPayload(check.app_info) && isGenericEagleAppPayload(check.item_count)) {
    return {
      code: 'generic_app_payload',
      message: 'The configured URL is returning Eagle app metadata for every endpoint, not Web API V2. V2 requires Eagle 4.0 Build 21 or later and the Web API server, usually http://localhost:41595.',
    };
  }
  if (check.response_shape_ok === false) {
    return {
      code: 'unexpected_response_shape',
      message: 'The configured URL is reachable but does not return the documented Eagle Web API V2 JSend response shape.',
    };
  }
  return {
    code: 'not_ready',
    message: 'The Eagle Web API is not ready.',
  };
}

export async function checkEagleApi({
  baseUrl = DEFAULT_EAGLE_BASE_URL,
  token = '',
  fetchImpl = fetch,
  timeoutMs = 2500,
} = {}) {
  const normalizedBaseUrl = (baseUrl || DEFAULT_EAGLE_BASE_URL).replace(/\/$/, '');
  const appInfo = await fetchJson(eagleUrl(normalizedBaseUrl, '/api/v2/app/info', token), {
    fetchImpl,
    timeoutMs,
  });
  const count = await fetchJson(eagleUrl(normalizedBaseUrl, '/api/v2/item/countAll', token), {
    fetchImpl,
    timeoutMs,
  });
  const rawCount = eagleData(count);
  const countValue = rawCount === null || rawCount === undefined || rawCount === '' ? NaN : Number(rawCount);

  const result = {
    base_url: normalizedBaseUrl,
    app_info: summarizeHttpResponse(appInfo),
    item_count: summarizeHttpResponse(count),
    ready: Boolean(isEagleSuccess(appInfo) && isEagleSuccess(count) && Number.isFinite(countValue)),
    reachable: Boolean(appInfo.ok || count.ok),
    response_shape_ok: Boolean(isEagleSuccess(appInfo) && isEagleSuccess(count)),
    count: Number.isFinite(countValue) ? countValue : null,
    version: eagleData(appInfo)?.version || null,
  };
  return {
    ...result,
    diagnosis: diagnoseEagleApi(result),
  };
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function candidateEagleBaseUrls(baseUrl = DEFAULT_EAGLE_BASE_URL) {
  const candidates = [baseUrl || DEFAULT_EAGLE_BASE_URL, DEFAULT_EAGLE_BASE_URL];
  try {
    const parsed = new URL(baseUrl || DEFAULT_EAGLE_BASE_URL);
    const isLocal = ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname);
    if (isLocal) {
      for (const port of DEFAULT_EAGLE_PORT_CANDIDATES) {
        candidates.push(`${parsed.protocol}//${parsed.hostname}:${port}`);
      }
    }
  } catch {
    // Ignore malformed candidate URLs; checkEagleApi will report the configured value separately.
  }
  return unique(candidates.map(value => String(value).replace(/\/$/, '')));
}

export async function checkEagleApiCandidates({
  baseUrl = DEFAULT_EAGLE_BASE_URL,
  token = '',
  fetchImpl = fetch,
  timeoutMs = 500,
} = {}) {
  const urls = candidateEagleBaseUrls(baseUrl);
  const checks = await Promise.all(urls.map(async url => checkEagleApi({
    baseUrl: url,
    token,
    fetchImpl,
    timeoutMs,
  })));
  return checks.map(check => ({
    base_url: check.base_url,
    ready: check.ready,
    reachable: check.reachable,
    response_shape_ok: check.response_shape_ok,
    diagnosis_code: check.diagnosis?.code || null,
    count: check.count,
    version: check.version,
  }));
}

export function inspectLibraryPath(libraryPath = '') {
  if (!libraryPath) {
    return { configured: false, ready: false, path: '' };
  }

  const imagesPath = join(libraryPath, 'images');
  const ready = existsSync(libraryPath) && existsSync(imagesPath);
  let item_info_dirs = 0;
  if (ready) {
    item_info_dirs = readdirSync(imagesPath, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name.endsWith('.info'))
      .length;
  }

  return {
    configured: true,
    ready,
    path: libraryPath,
    images_path: imagesPath,
    item_info_dirs,
  };
}

export function inspectAiProvider(env = process.env) {
  const provider = env.AI_PROVIDER || (env.OPENROUTER_API_KEY ? 'openrouter' : env.GEMINI_API_KEY ? 'gemini' : DEFAULT_PROVIDER);
  const providers = {
    gemini: {
      model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      configured: Boolean(env.GEMINI_API_KEY),
      key_env: 'GEMINI_API_KEY',
    },
    openrouter: {
      model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
      configured: Boolean(env.OPENROUTER_API_KEY),
      key_env: 'OPENROUTER_API_KEY',
    },
  };
  const selected = providers[provider] || {
    model: defaultModelForProvider(provider, env),
    configured: false,
    key_env: '',
  };
  return {
    provider,
    model: selected.model,
    configured: selected.configured,
    ready: selected.configured,
    key_env: selected.key_env,
    available_providers: providers,
  };
}

export function inspectArtifacts(reportDir = 'reports') {
  const latest = findLatestReportPaths(reportDir);
  const proposalPath = findLatestProposalPath(reportDir);
  return {
    report_dir: reportDir,
    ready: Boolean(latest.auditPath && latest.snapshotPath),
    audit_path: latest.auditPath,
    snapshot_path: latest.snapshotPath,
    proposal_path: proposalPath,
  };
}

export async function runDoctor({
  env = process.env,
  fetchImpl = fetch,
  reportDir = 'reports',
  timeoutMs = 2500,
} = {}) {
  const supabase = await metadataDoctor({
    ...supabaseConfig(env),
    fetchImpl,
    reportDir,
  });
  const eagle = await checkEagleApi({
    baseUrl: env.EAGLE_BASE_URL || DEFAULT_EAGLE_BASE_URL,
    token: env.EAGLE_TOKEN || '',
    fetchImpl,
    timeoutMs,
  });
  const eagleCandidates = eagle.ready
    ? []
    : await checkEagleApiCandidates({
      baseUrl: env.EAGLE_BASE_URL || DEFAULT_EAGLE_BASE_URL,
      token: env.EAGLE_TOKEN || '',
      fetchImpl,
      timeoutMs: Math.min(timeoutMs, 500),
    });
  const recommendedEagle = eagle.ready
    ? eagle.base_url
    : eagleCandidates.find(candidate => candidate.ready)?.base_url || null;
  const library = inspectLibraryPath(env.EAGLE_LIBRARY_PATH || '');
  const artifacts = inspectArtifacts(reportDir);
  const ai = inspectAiProvider(env);
  const schemaApply = buildSchemaApplyPlan({ env });
  const workflowTables = supabase.tables.filter(table => table.table !== 'eagle_items');

  return {
    generated_at: new Date().toISOString(),
    eagle: {
      ...eagle,
      candidates: eagleCandidates,
      recommended_base_url: recommendedEagle,
    },
    library,
    supabase,
    schema_apply: schemaApply,
    artifacts,
    ai,
    readiness: {
      can_audit: Boolean(supabase.tables.find(table => table.table === 'eagle_items')?.ok),
      can_use_local_fallback: library.ready,
      can_prepare_proposals: artifacts.ready,
      can_execute_ai: ai.ready,
      can_apply_schema: schemaApply.can_apply,
      can_publish_workflow: workflowTables.every(table => table.ok),
      can_apply_to_eagle: eagle.ready,
    },
  };
}

function tableState(check) {
  if (check.ok) return 'ready';
  if (check.missing) return 'missing';
  if (check.missingConfig) return 'missing config';
  return `error ${check.status}`;
}

export function formatDoctor(result) {
  const lines = [];
  lines.push(`Eagle API: ${result.eagle.ready ? 'ready' : result.eagle.reachable ? 'partial' : 'unavailable'} (${result.eagle.base_url})`);
  if (result.eagle.version) lines.push(`Eagle version: ${result.eagle.version}`);
  if (result.eagle.count !== null) lines.push(`Eagle item count: ${result.eagle.count}`);
  if (result.eagle.reachable && !result.eagle.response_shape_ok) {
    lines.push('Eagle API response shape: unexpected; check EAGLE_BASE_URL points to the Web API server.');
  }
  if (result.eagle.diagnosis?.message && !result.eagle.ready) {
    lines.push(`Eagle API diagnosis: ${result.eagle.diagnosis.message}`);
  }
  if (!result.eagle.ready && result.eagle.candidates?.length) {
    if (result.eagle.recommended_base_url) {
      lines.push(`Suggested Eagle Web API URL: ${result.eagle.recommended_base_url}`);
    } else {
      lines.push('Eagle Web API candidates checked: no ready V2 endpoint found.');
    }
  }
  if (!result.eagle.ready && result.eagle.app_info.error) lines.push(`Eagle app info error: ${result.eagle.app_info.error}`);
  if (!result.eagle.ready && result.eagle.item_count.error) lines.push(`Eagle item count error: ${result.eagle.item_count.error}`);
  lines.push(`Library fallback: ${result.library.ready ? 'ready' : result.library.configured ? 'missing images folder' : 'not configured'}`);
  if (result.library.item_info_dirs) lines.push(`Library metadata folders: ${result.library.item_info_dirs}`);
  lines.push(`Supabase configured: ${result.supabase.supabase_configured ? 'yes' : 'no'}`);
  lines.push(`Reports present: ${result.supabase.report_dir_present ? 'yes' : 'no'}`);
  lines.push(`Artifacts ready: ${result.artifacts.ready ? 'yes' : 'no'}`);
  if (result.artifacts.audit_path) lines.push(`Latest audit: ${result.artifacts.audit_path}`);
  if (result.artifacts.snapshot_path) lines.push(`Latest snapshot: ${result.artifacts.snapshot_path}`);
  if (result.artifacts.proposal_path) lines.push(`Latest proposals: ${result.artifacts.proposal_path}`);
  lines.push(`AI provider: ${result.ai.ready ? 'ready' : `missing ${result.ai.key_env || 'key'}`} (${result.ai.provider}/${result.ai.model})`);
  if (result.schema_apply) {
    const schemaState = result.schema_apply.can_apply ? 'ready' : `not ready (${result.schema_apply.ready_reasons.join(', ') || 'unknown reason'})`;
    lines.push(`Schema apply: ${schemaState}`);
    if (result.schema_apply.schema_safety) {
      const safety = result.schema_apply.schema_safety;
      lines.push(`Schema safety: ${safety.ready ? 'ready' : 'needs review'} (${safety.rls_enabled_count}/${safety.table_count} RLS tables, ${safety.security_invoker_view_count}/${safety.view_count} security-invoker views, ${safety.security_definer_count} security definer)`);
    }
    lines.push(`Schema DB URL env: ${result.schema_apply.db_url_env}${result.schema_apply.db_url_configured ? ' configured' : ' missing'}`);
  }
  lines.push('');
  lines.push('Supabase tables/views:');
  for (const check of result.supabase.tables) {
    lines.push(`- ${check.table}: ${tableState(check)}`);
  }
  lines.push('');
  lines.push('Workflow readiness:');
  for (const [key, value] of Object.entries(result.readiness)) {
    lines.push(`- ${key}: ${value ? 'yes' : 'no'}`);
  }
  return lines.join('\n');
}
