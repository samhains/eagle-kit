import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';

import { buildTaxonomyIndex, classifyTag, normalizeTagText, writeJson } from './audit.js';

export const DEFAULT_GEMINI_PROVIDER = 'gemini';
export const DEFAULT_OPENROUTER_PROVIDER = 'openrouter';
export const DEFAULT_PROVIDER = DEFAULT_OPENROUTER_PROVIDER;
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';
export const DEFAULT_OPENROUTER_MODEL = 'google/gemini-3.5-flash';
export const DEFAULT_MODEL = DEFAULT_OPENROUTER_MODEL;
export const PROMPT_VERSION = 'eagle-metadata-v1';
export const OPENROUTER_CHAT_COMPLETIONS_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const GEMINI_GENERATE_CONTENT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export const GEMINI_METADATA_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    description: { type: 'string', description: 'Short visual description of the image.' },
    primary_subject: { type: 'string', description: 'Primary depicted subject.' },
    secondary_subjects: { type: 'array', items: { type: 'string' } },
    content_type: { type: 'string' },
    medium: { type: 'string' },
    domain: { type: 'array', items: { type: 'string' } },
    setting: { type: 'array', items: { type: 'string' } },
    style: { type: 'array', items: { type: 'string' } },
    materials: { type: 'array', items: { type: 'string' } },
    surface_quality: { type: 'array', items: { type: 'string' } },
    lighting: { type: 'array', items: { type: 'string' } },
    color: { type: 'array', items: { type: 'string' } },
    composition: { type: 'array', items: { type: 'string' } },
    camera_view: { type: 'array', items: { type: 'string' } },
    mood: { type: 'array', items: { type: 'string' } },
    era: { type: 'array', items: { type: 'string' } },
    utility: { type: 'array', items: { type: 'string' } },
    notable_objects: { type: 'array', items: { type: 'string' } },
    room_type: { type: 'array', items: { type: 'string' } },
    environment_type: { type: 'array', items: { type: 'string' } },
    character_type: { type: 'array', items: { type: 'string' } },
    creature_type: { type: 'array', items: { type: 'string' } },
    search_tags: {
      type: 'array',
      minItems: 5,
      maxItems: 25,
      items: { type: 'string' },
      description: 'Plain Eagle-visible search tags with no facet prefixes.',
    },
    cleanup_suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tag: { type: 'string' },
          action: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['tag', 'action', 'reason'],
      },
    },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    review_needed: { type: 'boolean' },
    metadata_source: { type: 'string' },
  },
  required: [
    'description',
    'primary_subject',
    'content_type',
    'medium',
    'domain',
    'style',
    'lighting',
    'color',
    'composition',
    'search_tags',
    'confidence',
    'review_needed',
    'metadata_source',
  ],
};

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function cleanTag(tag) {
  return String(tag || '').trim();
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return unique(tags.map(cleanTag).filter(Boolean));
}

function rowId(row) {
  return row?.eagle_id || row?.id || row?.raw?.id || '';
}

function rowName(row) {
  return row?.name || row?.title || row?.raw?.name || '';
}

function rowAnnotation(row) {
  return String(row?.annotation || row?.raw?.annotation || '').trim();
}

function rowTags(row) {
  return cleanTags(row?.tags || row?.raw?.tags || []);
}

function rowFolders(row) {
  return cleanTags(row?.folders || row?.raw?.folders || []);
}

function findLatestPath(paths, pattern) {
  return paths
    .filter(path => pattern.test(path))
    .sort()
    .at(-1) || '';
}

export function defaultModelForProvider(provider = DEFAULT_PROVIDER, env = process.env) {
  if (provider === DEFAULT_GEMINI_PROVIDER) {
    return env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  }
  if (provider === 'openrouter') {
    return env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL;
  }
  return env.OPENROUTER_MODEL || env.GEMINI_MODEL || DEFAULT_MODEL;
}

export function findLatestReportPaths(reportDir = 'reports') {
  if (!existsSync(reportDir)) return { auditPath: '', snapshotPath: '' };
  const paths = readdirSync(reportDir).map(name => join(reportDir, name));
  return {
    auditPath: findLatestPath(paths, /eagle-metadata-audit-.*\.json$/),
    snapshotPath: findLatestPath(paths, /eagle-baseline-snapshot-.*\.json$/),
  };
}

export function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function selectProposalCandidates(report, snapshot, {
  limit = 25,
  issue = '',
  missingFacets = [],
  ids = [],
} = {}) {
  const rowsById = new Map((snapshot.rows || []).map(row => [rowId(row), row]));
  const auditedItems = Array.isArray(report.items) ? report.items : [];
  const wantedMissingFacets = (Array.isArray(missingFacets) ? missingFacets : [missingFacets])
    .map(value => normalizeTagText(value))
    .filter(Boolean);
  const wantedIds = (Array.isArray(ids) ? ids : [ids]).map(value => String(value || '').trim()).filter(Boolean);
  const wantedIdSet = new Set(wantedIds);
  const wantedIdOrder = new Map(wantedIds.map((id, index) => [id, index]));
  const candidates = auditedItems
    .filter(item => !wantedIdSet.size || wantedIdSet.has(item.eagle_id))
    .filter(item => !issue || item.issues?.includes(issue))
    .filter(item => {
      if (!wantedMissingFacets.length) return true;
      const itemMissingFacets = new Set((item.missing_facets || []).map(value => normalizeTagText(value)));
      return wantedMissingFacets.some(facet => itemMissingFacets.has(facet));
    })
    .sort((a, b) => {
      if (wantedIdSet.size) {
        return (wantedIdOrder.get(a.eagle_id) ?? Number.MAX_SAFE_INTEGER) -
          (wantedIdOrder.get(b.eagle_id) ?? Number.MAX_SAFE_INTEGER);
      }
      return a.score - b.score || b.issues.length - a.issues.length || a.name.localeCompare(b.name);
    })
    .slice(0, Math.max(0, limit))
    .map(audit => {
      const row = rowsById.get(audit.eagle_id) || {};
      return { audit, row };
    })
    .filter(candidate => candidate.audit?.eagle_id);
  return candidates;
}

function compactFacetValues(taxonomy, maxPerFacet = 40) {
  const facets = {};
  for (const [facet, def] of Object.entries(taxonomy.facets || {})) {
    facets[facet] = Object.keys(def.values || {}).slice(0, maxPerFacet);
  }
  return facets;
}

function normalizationHints(audit, limit = 20) {
  return (audit.tag_classifications || [])
    .filter(item => item.action !== 'keep')
    .slice(0, limit)
    .map(item => ({
      raw: item.raw,
      action: item.action,
      canonical: item.canonical,
      facet: item.facet,
      reason: item.reason,
    }));
}

export function buildProposalPrompt({ row, audit, taxonomy }) {
  const payload = {
    task: 'Create proposal-only metadata for an Eagle library item. Do not overwrite existing human metadata.',
    rules: [
      'Return strict JSON only.',
      'Use plain natural-language tags for search_tags. Do not use facet prefixes.',
      'Prefer additive tags. Only suggest cleanup in cleanup_suggestions.',
      'Use 5-15 search_tags unless the image truly needs fewer or more.',
      'Use blocked/vague current tags as evidence, but do not repeat vague tags like image, art, design, lighting, color, textural, cool, nice, beautiful, interesting.',
      'Set review_needed true for subjective, named, cultural, historical, or uncertain claims.',
      'If visual evidence is unavailable, rely on existing name, tags, folders, and annotation, and lower confidence accordingly.',
    ],
    response_schema: {
      description: 'short visual description',
      primary_subject: 'one controlled or plain subject',
      secondary_subjects: ['optional related subjects'],
      content_type: 'environment | character | object | texture | interface | other',
      medium: 'photo | render | illustration | screenshot | concept art | graphic design | other',
      domain: ['video game | film | worldbuilding | architecture | UI design | reference | other'],
      setting: ['optional setting tags'],
      style: ['aesthetic/style tags'],
      materials: ['optional material tags'],
      surface_quality: ['optional surface tags'],
      lighting: ['lighting tags'],
      color: ['color/palette tags'],
      composition: ['composition/camera tags'],
      camera_view: ['optional camera/view tags'],
      mood: ['optional mood tags'],
      era: ['optional temporal tags'],
      room_type: ['optional specific room/interior tags'],
      environment_type: ['optional environment type tags'],
      character_type: ['optional character tags'],
      creature_type: ['optional creature tags'],
      utility: ['why future search would want this'],
      notable_objects: ['optional visible objects'],
      search_tags: ['plain Eagle-visible tags'],
      cleanup_suggestions: [
        { tag: 'current tag', action: 'normalize | split | remove | keep', reason: 'short reason' },
      ],
      confidence: 'number from 0 to 1',
      review_needed: 'boolean',
      metadata_source: 'ai:eagle-kit',
    },
    taxonomy: {
      version: taxonomy.version,
      visible_tag_policy: taxonomy.visibleTagPolicy,
      required_fields: taxonomy.requiredFields,
      tag_count_policy: taxonomy.tagCountPolicy,
      safe_broad_tags: taxonomy.safeBroadTags,
      review_sensitive_tags: taxonomy.reviewSensitiveTags,
      facets: compactFacetValues(taxonomy),
    },
    current_item: {
      eagle_id: rowId(row) || audit.eagle_id,
      name: rowName(row) || audit.name,
      ext: row.ext || row.raw?.ext || audit.ext || '',
      dimensions: {
        width: row.width ?? row.raw?.width ?? null,
        height: row.height ?? row.raw?.height ?? null,
      },
      current_tags: rowTags(row),
      folders: rowFolders(row),
      annotation: rowAnnotation(row),
      audit_score: audit.score,
      audit_issues: audit.issues || [],
      missing_facets: audit.missing_facets || [],
      tag_review_hints: normalizationHints(audit),
    },
  };

  return JSON.stringify(payload, null, 2);
}

function mimeForExt(ext) {
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return '';
}

export function resolveLocalImagePath(row, { libraryPath = process.env.EAGLE_LIBRARY_PATH } = {}) {
  const id = rowId(row);
  if (!id || !libraryPath) return '';
  const itemDir = join(libraryPath, 'images', `${id}.info`);
  if (!existsSync(itemDir)) return '';
  const files = readdirSync(itemDir)
    .filter(name => IMAGE_EXTS.has(extname(name).toLowerCase()))
    .sort();
  return files.length ? join(itemDir, files[0]) : '';
}

export function encodeImagePart(imagePath, { maxBytes = 4_000_000 } = {}) {
  if (!imagePath || !existsSync(imagePath)) return null;
  const ext = extname(imagePath).toLowerCase();
  const mime = mimeForExt(ext);
  if (!mime) return null;
  const buf = readFileSync(imagePath);
  if (!buf.length || buf.length > maxBytes) return null;
  return {
    type: 'image_url',
    image_url: {
      url: `data:${mime};base64,${buf.toString('base64')}`,
    },
  };
}

export function encodeGeminiImagePart(imagePath, { maxBytes = 4_000_000 } = {}) {
  if (!imagePath || !existsSync(imagePath)) return null;
  const ext = extname(imagePath).toLowerCase();
  const mime = mimeForExt(ext);
  if (!mime) return null;
  const buf = readFileSync(imagePath);
  if (!buf.length || buf.length > maxBytes) return null;
  return {
    inline_data: {
      mime_type: mime,
      data: buf.toString('base64'),
    },
  };
}

export function buildOpenRouterPayload({ model = DEFAULT_MODEL, prompt, imagePath = '', maxImageBytes = 4_000_000 }) {
  const content = [{ type: 'text', text: prompt }];
  const imagePart = encodeImagePart(imagePath, { maxBytes: maxImageBytes });
  if (imagePart) content.push(imagePart);
  return {
    model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: 'You are a careful metadata librarian for a creative image reference library. Return strict JSON only.',
      },
      { role: 'user', content },
    ],
  };
}

export function buildGeminiPayload({ prompt, imagePath = '', maxImageBytes = 4_000_000 }) {
  const parts = [];
  const imagePart = encodeGeminiImagePart(imagePath, { maxBytes: maxImageBytes });
  if (imagePart) parts.push(imagePart);
  parts.push({
    text: [
      'You are a careful metadata librarian for a creative image reference library.',
      'Return strict JSON only.',
      prompt,
    ].join('\n\n'),
  });

  return {
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseFormat: {
        text: {
          mimeType: 'application/json',
          schema: GEMINI_METADATA_RESPONSE_SCHEMA,
        },
      },
    },
  };
}

export async function callOpenRouter({ apiKey, payload, fetchImpl = fetch }) {
  if (!apiKey) throw new Error('Missing OPENROUTER_API_KEY.');
  const response = await fetchImpl(OPENROUTER_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`OpenRouter request failed (${response.status}): ${text.slice(0, 500)}`);
  }
  return data;
}

function parseLooseJsonText(content) {
  const trimmed = content.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : {};
  }
}

export async function callGemini({
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  payload,
  fetchImpl = fetch,
  baseUrl = GEMINI_GENERATE_CONTENT_BASE_URL,
}) {
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY.');
  const modelId = String(model || DEFAULT_GEMINI_MODEL).replace(/^models\//, '');
  const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(modelId)}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`Gemini request failed (${response.status}): ${text.slice(0, 500)}`);
  }
  return data;
}

export function extractOpenRouterJson(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') return {};
  return parseLooseJsonText(content);
}

export function extractGeminiJson(response) {
  if (typeof response?.text === 'string') return parseLooseJsonText(response.text);
  const parts = response?.candidates?.[0]?.content?.parts || [];
  const content = parts
    .map(part => part?.text || '')
    .filter(Boolean)
    .join('');
  if (!content) return {};
  return parseLooseJsonText(content);
}

export function extractModelJson(response) {
  return extractOpenRouterJson(response);
}

function normalizeArray(value) {
  if (!Array.isArray(value)) return [];
  return unique(value.map(item => normalizeTagText(item)).filter(Boolean));
}

export const RESPONSE_FIELD_TO_FACET = {
  primary_subject: 'subject',
  secondary_subjects: 'subject',
  content_type: 'content_type',
  medium: 'medium',
  domain: 'domain',
  setting: 'setting',
  environment_type: 'setting',
  room_type: 'room_type',
  style: 'style',
  materials: 'material',
  surface_quality: 'surface_quality',
  lighting: 'lighting',
  color: 'color',
  composition: 'composition',
  camera_view: 'composition',
  mood: 'mood',
  era: 'era',
  utility: 'utility',
  notable_objects: 'notable_object',
  character_type: 'character_type',
  creature_type: 'character_type',
};

function mergeFacetValue(facets, facet, value) {
  const values = Array.isArray(value) ? normalizeArray(value) : normalizeArray([value]);
  if (!values.length) return;
  const existing = facets[facet];
  if (existing === undefined) {
    facets[facet] = values.length === 1 ? values[0] : values;
    return;
  }
  const existingValues = Array.isArray(existing) ? existing : [existing];
  facets[facet] = unique([...existingValues, ...values]);
}

function classifyProposedTags(tags, confidence, taxonomy) {
  const index = buildTaxonomyIndex(taxonomy);
  const safeBroad = new Set((taxonomy.safeBroadTags || []).map(normalizeTagText));
  const reviewSensitive = new Set((taxonomy.reviewSensitiveTags || []).map(normalizeTagText));
  const safe = [];
  const review = [];
  const blocked = [];

  for (const tag of tags) {
    const classification = classifyTag(tag, index);
    const normalized = classification.canonical || classification.normalized;
    if (!normalized) continue;
    if (classification.action === 'blocked' || classification.action === 'empty') {
      blocked.push(normalized);
      continue;
    }
    if (classification.action === 'generic') {
      blocked.push(normalized);
      continue;
    }
    const mustReview = reviewSensitive.has(normalizeTagText(normalized)) ||
      classification.action === 'review' ||
      classification.action === 'unmapped' ||
      !classification.facet ||
      confidence < 0.9;
    if (safeBroad.has(normalizeTagText(normalized)) || (!mustReview && confidence >= 0.9)) {
      safe.push(normalized);
    } else {
      review.push(normalized);
    }
  }

  return {
    proposed_tags: unique([...safe, ...review]),
    safe_auto_tags: unique(safe),
    review_tags: unique(review),
    blocked_tags: unique(blocked),
  };
}

export function normalizeProposalResponse({ responseJson, row, audit, taxonomy, rawResponse = {} }) {
  const confidence = Math.max(0, Math.min(1, Number(responseJson.confidence || 0)));
  const searchTags = normalizeArray(responseJson.search_tags);
  const tagBuckets = classifyProposedTags(searchTags, confidence, taxonomy);
  const facets = {};
  for (const [field, facet] of Object.entries(RESPONSE_FIELD_TO_FACET)) {
    const value = responseJson[field];
    if (value === undefined || value === null || value === '') continue;
    mergeFacetValue(facets, facet, value);
  }

  return {
    eagle_id: rowId(row) || audit.eagle_id,
    name: rowName(row) || audit.name,
    current_tags: rowTags(row),
    proposed_tags: tagBuckets.proposed_tags,
    safe_auto_tags: tagBuckets.safe_auto_tags,
    review_tags: tagBuckets.review_tags,
    blocked_tags: tagBuckets.blocked_tags,
    facets,
    description: String(responseJson.description || '').trim(),
    annotation_suggestion: String(responseJson.annotation_suggestion || '').trim(),
    cleanup_suggestions: Array.isArray(responseJson.cleanup_suggestions) ? responseJson.cleanup_suggestions : [],
    confidence,
    review_needed: Boolean(responseJson.review_needed) || tagBuckets.review_tags.length > 0 || confidence < 0.9,
    status: 'pending',
    raw_response: rawResponse,
    normalized_response: responseJson,
  };
}

export function buildProposalRun({
  candidates,
  taxonomy,
  provider = DEFAULT_PROVIDER,
  model = DEFAULT_MODEL,
  includeImages = false,
  maxImageBytes = 4_000_000,
}) {
  return {
    generated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    provider,
    model,
    prompt_version: PROMPT_VERSION,
    taxonomy_slug: taxonomy.slug || null,
    taxonomy_version: taxonomy.version || null,
    status: 'prepared',
    proposals: candidates.map(({ row, audit }) => {
      const imagePath = includeImages ? resolveLocalImagePath(row) : '';
      const prompt = buildProposalPrompt({ row, audit, taxonomy });
      return {
        eagle_id: rowId(row) || audit.eagle_id,
        name: rowName(row) || audit.name,
        audit_score: audit.score,
        audit_issues: audit.issues || [],
        image_path: imagePath,
        has_image: Boolean(imagePath),
        prompt,
        request: {
          provider,
          model,
          prompt_version: PROMPT_VERSION,
          image_mode: includeImages ? 'local-image-path' : 'metadata-only',
          max_image_bytes: maxImageBytes,
        },
        status: 'prepared',
      };
    }),
  };
}

export function buildManualProposalRun({
  observations,
  taxonomy,
  snapshot,
  report,
  provider = 'codex-manual',
  model = 'codex-visual-review',
  source = 'manual',
}) {
  const rowsById = new Map((snapshot.rows || []).map(row => [rowId(row), row]));
  const auditsById = new Map((report.items || []).map(audit => [audit.eagle_id, audit]));
  return {
    generated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    provider,
    model,
    prompt_version: `${PROMPT_VERSION}:manual`,
    taxonomy_slug: taxonomy.slug || null,
    taxonomy_version: taxonomy.version || null,
    status: 'completed',
    source,
    proposals: observations.map(observation => {
      const row = rowsById.get(observation.eagle_id) || { eagle_id: observation.eagle_id };
      const audit = auditsById.get(observation.eagle_id) || {
        eagle_id: observation.eagle_id,
        name: rowName(row),
        score: null,
        issues: [],
        missing_facets: [],
        tag_classifications: [],
      };
      const normalized = normalizeProposalResponse({
        responseJson: observation.response || observation,
        row,
        audit,
        taxonomy,
        rawResponse: {
          source,
          observation,
        },
      });
      return {
        eagle_id: observation.eagle_id,
        name: rowName(row) || audit.name,
        audit_score: audit.score,
        audit_issues: audit.issues || [],
        status: 'pending_review',
        proposal: normalized,
      };
    }),
  };
}

export async function executeProposalRun({
  run,
  taxonomy,
  snapshot,
  report,
  apiKey = undefined,
  openRouterApiKey = process.env.OPENROUTER_API_KEY,
  geminiApiKey = process.env.GEMINI_API_KEY,
  fetchImpl = fetch,
  log = console.log,
}) {
  if (!['openrouter', DEFAULT_GEMINI_PROVIDER].includes(run.provider)) {
    throw new Error(`Unsupported provider: ${run.provider}`);
  }
  const rowsById = new Map((snapshot.rows || []).map(row => [rowId(row), row]));
  const auditsById = new Map((report.items || []).map(audit => [audit.eagle_id, audit]));
  const executed = { ...run, status: 'completed', proposals: [] };

  for (const prepared of run.proposals) {
    log(`Calling ${run.model} for ${prepared.eagle_id}...`);
    let rawResponse;
    let responseJson;
    if (run.provider === DEFAULT_GEMINI_PROVIDER) {
      const payload = buildGeminiPayload({
        prompt: prepared.prompt,
        imagePath: prepared.image_path,
        maxImageBytes: prepared.request?.max_image_bytes,
      });
      rawResponse = await callGemini({
        apiKey: apiKey || geminiApiKey,
        model: run.model || DEFAULT_GEMINI_MODEL,
        payload,
        fetchImpl,
      });
      responseJson = extractGeminiJson(rawResponse);
    } else {
      const payload = buildOpenRouterPayload({
        model: run.model,
        prompt: prepared.prompt,
        imagePath: prepared.image_path,
        maxImageBytes: prepared.request?.max_image_bytes,
      });
      rawResponse = await callOpenRouter({ apiKey: apiKey || openRouterApiKey, payload, fetchImpl });
      responseJson = extractOpenRouterJson(rawResponse);
    }
    const normalized = normalizeProposalResponse({
      responseJson,
      row: rowsById.get(prepared.eagle_id) || {},
      audit: auditsById.get(prepared.eagle_id) || prepared,
      taxonomy,
      rawResponse,
    });
    executed.proposals.push({
      ...prepared,
      prompt: undefined,
      status: 'pending_review',
      proposal: normalized,
    });
  }

  return executed;
}

export function writeProposalRun(path, run) {
  mkdirSync(dirname(path), { recursive: true });
  writeJson(path, run);
}
