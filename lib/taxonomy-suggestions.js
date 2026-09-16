import { buildTaxonomyIndex, classifyTag, normalizeTagText, writeJson, writeText } from './audit.js';

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function increment(map, key, amount = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + amount);
}

function sorted(map, limit) {
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

function addExample(entry, audit) {
  if (!audit?.eagle_id) return;
  entry.examples ||= [];
  if (entry.examples.length >= 5) return;
  entry.examples.push({
    eagle_id: audit.eagle_id,
    name: audit.name,
    score: audit.score,
  });
}

function record(map, key, patch, audit) {
  const entry = map.get(key) || { ...patch, count: 0, examples: [] };
  entry.count += 1;
  addExample(entry, audit);
  map.set(key, entry);
}

const FACET_HINTS = [
  {
    facet: 'color',
    confidence: 'high',
    patterns: [
      /\b(red|orange|yellow|green|cyan|blue|purple|pink|black|white|grey|gray|brown|gold|golden|silver|beige)\b/,
      /\b(monochrome|pastel|saturated|muted|contrast|palette)\b/,
      /\b(warm|cool)\b/,
    ],
  },
  {
    facet: 'lighting',
    confidence: 'medium',
    patterns: [
      /\b(light|lighting|lit|shadow|shadows|glow|glowing|neon|sunlight|moonlight|backlit|spotlight)\b/,
      /\b(night|dark|bright|dim)\b/,
    ],
  },
  {
    facet: 'composition',
    confidence: 'medium',
    patterns: [
      /\b(close up|macro|wide|isometric|top down|side view|front view|portrait|full body)\b/,
      /\b(symmetrical|centered|frame|shot|angle|view)\b/,
    ],
  },
  {
    facet: 'character_type',
    confidence: 'medium',
    patterns: [
      /\b(man|woman|person|girl|boy|human|humanoid|figure|portrait|uniform|costume|armor)\b/,
    ],
  },
  {
    facet: 'setting',
    confidence: 'medium',
    patterns: [
      /\b(interior|exterior|room|hallway|corridor|street|city|cityscape|forest|desert|ocean|mountain|ruin)\b/,
      /\b(laboratory|spaceship|castle|temple|garden|nightclub|office|studio)\b/,
    ],
  },
  {
    facet: 'medium',
    confidence: 'medium',
    patterns: [
      /\b(photo|photograph|screenshot|render|painting|illustration|drawing|sketch|poster|scan|collage)\b/,
      /\b(pixel art|digital art|concept art)\b/,
    ],
  },
  {
    facet: 'subject',
    confidence: 'medium',
    patterns: [
      /\b(character|creature|animal|monster|robot|vehicle|object|prop|interface|typography)\b/,
      /\b(face|body|landscape)\b/,
    ],
  },
  {
    facet: 'material',
    confidence: 'high',
    patterns: [
      /\b(wood|metal|concrete|glass|fabric|plastic|stone|ceramic|skin|fur|scales|liquid|smoke|foliage|paper)\b/,
    ],
  },
  {
    facet: 'surface_quality',
    confidence: 'medium',
    patterns: [
      /\b(glossy|matte|rough|smooth|soft|hard|transparent|translucent|reflective|worn|weathered|texture|surface)\b/,
    ],
  },
  {
    facet: 'style',
    confidence: 'low',
    patterns: [
      /\b(cyberpunk|surreal|brutalist|minimal|maximal|organic|industrial|futuristic|retrofuturist|fantasy|horror|cute|luxury|lo fi|high tech)\b/,
      /\b(anime|fantasy art|n64|touhou|glitch|simulation|digital|virtual)\b/,
    ],
  },
  {
    facet: 'domain',
    confidence: 'medium',
    patterns: [
      /\b(video game|game|film|cinema|animation|architecture|fashion|worldbuilding|ui design|production design)\b/,
    ],
  },
  {
    facet: 'utility',
    confidence: 'high',
    patterns: [
      /\breference\b/,
    ],
  },
  {
    facet: 'notable_object',
    confidence: 'low',
    patterns: [
      /\b(floor|wall|walls|window|door|lights|pattern|patterns)\b/,
    ],
  },
];

function inferFacet(tag) {
  const normalized = normalizeTagText(tag);
  for (const hint of FACET_HINTS) {
    if (hint.patterns.some(pattern => pattern.test(normalized))) {
      return {
        facet: hint.facet,
        confidence: hint.confidence,
      };
    }
  }
  return {
    facet: null,
    confidence: 'review',
  };
}

function recommendationForBlocked(tag, taxonomy) {
  const normalized = normalizeTagText(tag);
  const synonymTarget = taxonomy.synonyms?.[normalized] || taxonomy.synonyms?.[tag];
  if (synonymTarget && normalizeTagText(synonymTarget) !== normalized) {
    return {
      action: 'normalize',
      canonical: synonymTarget,
      reason: 'Blocked as a vague visible tag, but a specific synonym exists.',
    };
  }
  if (normalized.includes(' and ') || normalized.includes('/')) {
    return {
      action: 'split',
      canonical: '',
      reason: 'Compound tag should become separate plain searchable tags.',
    };
  }
  return {
    action: 'remove_or_replace',
    canonical: '',
    reason: 'Too vague to keep as an Eagle-visible tag without a specific replacement.',
  };
}

function tagClassifications(report) {
  return (report.items || []).flatMap(audit => (audit.tag_classifications || []).map(classification => ({
    audit,
    classification,
  })));
}

export function buildTaxonomySuggestions({
  report,
  taxonomy,
  minCount = 10,
  limit = 50,
} = {}) {
  const index = buildTaxonomyIndex(taxonomy);
  const normalization = new Map();
  const blocked = new Map();
  const review = new Map();
  const promote = new Map();
  const maybeGeneric = new Map();
  const reviewSensitive = new Set((taxonomy.reviewSensitiveTags || []).map(normalizeTagText));

  for (const { audit, classification } of tagClassifications(report)) {
    const tag = classification.raw || classification.normalized;
    const normalized = classification.normalized || normalizeTagText(tag);
    if (!tag || !normalized) continue;

    if (classification.action === 'normalize') {
      const key = `${normalized}->${classification.canonical}`;
      const resolved = Boolean(classification.facet);
      record(normalization, key, {
        tag,
        normalized,
        canonical: classification.canonical,
        facet: classification.facet,
        action: resolved ? 'already_controlled_normalization' : 'add_synonym_or_alias',
        reason: resolved
          ? 'Existing taxonomy synonym or alias already maps this tag to a controlled facet value.'
          : classification.reason,
        resolved,
      }, audit);
    }

    if (classification.action === 'blocked') {
      const recommendation = recommendationForBlocked(tag, taxonomy);
      record(blocked, normalized, {
        tag: normalized,
        ...recommendation,
      }, audit);
    }

    if (classification.action === 'review') {
      record(review, normalized, {
        tag,
        normalized,
        action: 'split_or_unprefix',
        reason: classification.reason,
      }, audit);
    }

    if (classification.action === 'unmapped') {
      if (reviewSensitive.has(normalized)) {
        record(maybeGeneric, normalized, {
          tag: normalized,
          suggested_facet: null,
          confidence: 'review',
          action: 'keep_review_only',
          reason: 'Known review-sensitive legacy term; keep searchable, but do not promote to automatic taxonomy.',
        }, audit);
        continue;
      }
      const inferred = inferFacet(normalized);
      const targetMap = inferred.confidence === 'review' ? maybeGeneric : promote;
      record(targetMap, normalized, {
        tag: normalized,
        suggested_facet: inferred.facet,
        confidence: inferred.confidence,
        action: inferred.facet ? 'review_for_taxonomy' : 'review_or_ignore',
        reason: inferred.facet
          ? `Looks like a ${inferred.facet} value based on text heuristics.`
          : 'No reliable facet inferred from text alone.',
      }, audit);
    }
  }

  const min = Math.max(1, minCount);
  const keepCount = entry => entry.count >= min;
  const candidates = {
    normalization: sorted(normalization, limit).filter(keepCount),
    blocked_or_vague: sorted(blocked, limit).filter(keepCount),
    split_or_prefixed: sorted(review, limit).filter(keepCount),
    promote_or_map: sorted(promote, limit).filter(keepCount),
    review_or_ignore: sorted(maybeGeneric, limit).filter(keepCount),
  };

  return {
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    taxonomy_slug: taxonomy.slug || null,
    taxonomy_version: taxonomy.version || null,
    source_audit_generated_at: report.summary?.generated_at || null,
    thresholds: { min_count: min, limit },
    summary: Object.fromEntries(Object.entries(candidates).map(([key, values]) => [key, values.length])),
    candidates,
    notes: [
      'This is a review aid, not an automatic taxonomy edit.',
      'Promotion candidates should be checked against real images before being added to taxonomy values.',
      'Blocked or compound tags should not be removed from Eagle automatically; use them as cleanup evidence.',
    ],
  };
}

function formatCandidate(candidate) {
  const bits = [`${candidate.tag} (${candidate.count})`];
  if (candidate.canonical) bits.push(`-> ${candidate.canonical}`);
  if (candidate.facet) bits.push(`[${candidate.facet}]`);
  if (candidate.suggested_facet) bits.push(`[suggested: ${candidate.suggested_facet}, ${candidate.confidence}]`);
  if (candidate.resolved) bits.push('[controlled]');
  bits.push(`- ${candidate.action}`);
  return `- ${bits.join(' ')}`;
}

function summaryLabel(key) {
  const labels = {
    normalization: 'controlled_normalizations',
    blocked_or_vague: 'blocked_or_vague',
    split_or_prefixed: 'split_or_prefixed',
    promote_or_map: 'promote_or_map',
    review_or_ignore: 'review_or_ignore',
  };
  return labels[key] || key;
}

export function formatTaxonomySuggestionsMarkdown(suggestions) {
  const lines = [];
  lines.push('# Eagle Taxonomy Candidate Report');
  lines.push('');
  lines.push(`Generated: ${suggestions.generated_at}`);
  lines.push(`Taxonomy: ${suggestions.taxonomy_version || 'unknown'}`);
  if (suggestions.source_audit_generated_at) lines.push(`Audit: ${suggestions.source_audit_generated_at}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  for (const [key, count] of Object.entries(suggestions.summary)) {
    lines.push(`- ${summaryLabel(key)}: ${count}`);
  }
  lines.push('');

  const sections = [
    ['Existing Normalizations', suggestions.candidates.normalization],
    ['Blocked Or Vague Tags', suggestions.candidates.blocked_or_vague],
    ['Split Or Prefixed Tags', suggestions.candidates.split_or_prefixed],
    ['Promote Or Map Candidates', suggestions.candidates.promote_or_map],
    ['Review Or Ignore Candidates', suggestions.candidates.review_or_ignore],
  ];

  for (const [title, candidates] of sections) {
    lines.push(`## ${title}`);
    lines.push('');
    if (!candidates.length) {
      lines.push('- None above threshold.');
      lines.push('');
      continue;
    }
    for (const candidate of candidates) {
      lines.push(formatCandidate(candidate));
      if (candidate.reason) lines.push(`  Reason: ${candidate.reason}`);
      if (candidate.examples?.length) {
        const examples = candidate.examples.map(example => example.eagle_id).join(', ');
        lines.push(`  Examples: ${examples}`);
      }
    }
    lines.push('');
  }

  lines.push('## Notes');
  lines.push('');
  for (const note of suggestions.notes) lines.push(`- ${note}`);
  return lines.join('\n');
}

export function writeTaxonomySuggestions({ suggestions, out, markdownOut }) {
  if (out) writeJson(out, suggestions);
  if (markdownOut) writeText(markdownOut, formatTaxonomySuggestionsMarkdown(suggestions));
}

export function validateTaxonomy(taxonomy) {
  const index = buildTaxonomyIndex(taxonomy);
  const errors = [];
  const warnings = [];
  const seen = new Map();

  for (const [facet, def] of Object.entries(taxonomy.facets || {})) {
    for (const canonical of Object.keys(def.values || {})) {
      const key = normalizeTagText(canonical);
      const current = seen.get(key);
      if (current && current !== facet) {
        warnings.push({
          type: 'duplicate_canonical',
          tag: canonical,
          first_facet: current,
          second_facet: facet,
        });
      }
      seen.set(key, facet);
    }
  }

  for (const [from, to] of Object.entries(taxonomy.synonyms || {})) {
    const fromDisplay = String(from || '').trim().toLowerCase();
    const toDisplay = String(to || '').trim().toLowerCase();
    const toKey = normalizeTagText(to);
    if (fromDisplay === toDisplay) {
      warnings.push({ type: 'self_synonym', tag: from, canonical: to });
    }
    const classification = classifyTag(to, index);
    if (!classification.facet && !index.canonicalByKey.has(toKey)) {
      errors.push({ type: 'synonym_target_not_controlled', tag: from, canonical: to });
    }
  }

  return {
    ok: errors.length === 0,
    error_count: errors.length,
    warning_count: warnings.length,
    errors,
    warnings,
  };
}
