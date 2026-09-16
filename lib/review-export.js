import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { writeJson, writeText } from './audit.js';
import { resolveLocalImagePath } from './proposals.js';

function cleanArray(values) {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function proposalStatus(entry) {
  return entry?.proposal?.status || entry?.status || 'pending';
}

function proposalId(entry) {
  return entry?.proposal?.eagle_id || entry?.eagle_id || '';
}

function countBy(values, keyFn) {
  const counts = {};
  for (const value of values) {
    const key = keyFn(value) || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function qualityById(qualityReport) {
  const map = new Map();
  for (const item of qualityReport?.items || []) {
    if (item.eagle_id) map.set(item.eagle_id, item);
  }
  return map;
}

function suggestedStatus(status, quality) {
  if (status === 'approved' || status === 'rejected') return status;
  if (quality?.recommended_action === 'ready_for_apply_dry_run') return 'approved';
  if (quality?.recommended_action === 'repair_or_reject') return 'rejected';
  return 'pending';
}

function editTemplate(proposal, status, quality) {
  if (!proposal) return null;
  return {
    eagle_id: proposal.eagle_id,
    status,
    recommended_status: suggestedStatus(status, quality),
    safe_auto_tags: cleanArray(proposal.safe_auto_tags),
    review_tags: cleanArray(proposal.review_tags),
    blocked_tags: cleanArray(proposal.blocked_tags),
    description: proposal.description || '',
    note: '',
  };
}

function imagePathForEntry({
  entry,
  proposal,
  eagleId,
  includeImages = false,
  libraryPath = process.env.EAGLE_LIBRARY_PATH,
  imagePathById = null,
}) {
  const existing = entry?.image_path || proposal?.image_path || '';
  if (existing) return existing;
  if (!includeImages || !eagleId) return '';
  if (typeof imagePathById === 'function') return imagePathById(eagleId, entry, proposal) || '';
  return resolveLocalImagePath({ eagle_id: eagleId }, { libraryPath });
}

export function findMatchingProposalQualityPath(proposalPath) {
  const name = basename(proposalPath || '');
  const match = /^eagle-ai-proposal-run-(.+)\.json$/.exec(name);
  if (!match) return '';
  const candidate = join(dirname(proposalPath), `eagle-proposal-quality-${match[1]}.json`);
  return existsSync(candidate) ? candidate : '';
}

export function buildReviewPacket({
  run,
  qualityReport = null,
  statuses = [],
  limit = 100,
  includeImages = false,
  libraryPath = process.env.EAGLE_LIBRARY_PATH,
  imagePathById = null,
} = {}) {
  const statusFilter = new Set(cleanArray(statuses).map(value => value.toLowerCase()));
  const qualityMap = qualityById(qualityReport);
  const items = [];

  for (const entry of run?.proposals || []) {
    const proposal = entry.proposal || null;
    const eagleId = proposal?.eagle_id || entry.eagle_id || '';
    const status = proposalStatus(entry);
    if (statusFilter.size && !statusFilter.has(status.toLowerCase())) continue;
    const quality = qualityMap.get(eagleId) || null;
    const imagePath = imagePathForEntry({
      entry,
      proposal,
      eagleId,
      includeImages,
      libraryPath,
      imagePathById,
    });
    const item = {
      eagle_id: eagleId,
      name: proposal?.name || entry.name || '',
      status,
      image_path: imagePath,
      has_image: Boolean(imagePath),
      recommended_status: suggestedStatus(status, quality),
      recommended_action: quality?.recommended_action || null,
      confidence: proposal?.confidence ?? quality?.confidence ?? null,
      review_needed: proposal ? proposal.review_needed !== false : null,
      description: proposal?.description || '',
      current_tags: cleanArray(proposal?.current_tags),
      safe_auto_tags: cleanArray(proposal?.safe_auto_tags),
      review_tags: cleanArray(proposal?.review_tags),
      blocked_tags: cleanArray(proposal?.blocked_tags),
      proposed_tags: cleanArray(proposal?.proposed_tags),
      issue_count: quality?.issue_count || quality?.issues?.length || 0,
      issues: quality?.issues || [],
      edit_template: editTemplate(proposal, status, quality),
    };
    items.push(item);
    if (items.length >= Math.max(0, limit)) break;
  }

  const edits = items
    .map(item => item.edit_template)
    .filter(Boolean);

  return {
    kind: 'eagle_review_packet',
    generated_at: new Date().toISOString(),
    dry_run: true,
    writes_to_eagle: false,
    writes_to_supabase: false,
    source_run: {
      provider: run?.provider || null,
      model: run?.model || null,
      status: run?.status || null,
      taxonomy_slug: run?.taxonomy_slug || null,
      taxonomy_version: run?.taxonomy_version || null,
      item_count: run?.proposals?.length || 0,
    },
    quality_summary: qualityReport?.summary || null,
    summary: {
      item_count: items.length,
      edit_count: edits.length,
      status_counts: countBy(items, item => item.status),
      recommended_action_counts: countBy(items, item => item.recommended_action),
      issue_count: items.reduce((sum, item) => sum + item.issue_count, 0),
    },
    instructions: [
      'Edit entries in the edits array, then pass this JSON to review --edits.',
      'Only tags in safe_auto_tags can be planned by apply.',
      'Leave uncertain or named claims in review_tags until a human explicitly promotes them.',
      'This artifact is read-only until passed to review; it does not write to Eagle or Supabase.',
    ],
    items,
    edits,
  };
}

function tagLine(label, tags) {
  const clean = cleanArray(tags);
  return `- ${label}: ${clean.length ? clean.join(', ') : 'none'}`;
}

function markdownAlt(text) {
  return String(text || 'Eagle item')
    .replace(/[\\[\]\n\r]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Eagle item';
}

function markdownImageDestination(path) {
  const clean = String(path || '').replace(/[<>]/g, '');
  if (/[()\s]/.test(clean)) return `<${clean}>`;
  return clean;
}

export function formatReviewPacketMarkdown(packet) {
  const lines = [];
  lines.push('# Eagle Proposal Review Packet');
  lines.push('');
  lines.push(`Generated: ${packet.generated_at}`);
  lines.push(`Run: ${packet.source_run.provider || 'unknown'} / ${packet.source_run.model || 'unknown'} (${packet.source_run.status || 'unknown'})`);
  lines.push(`Taxonomy: ${packet.source_run.taxonomy_version || 'unknown'}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Items in packet: ${packet.summary.item_count}`);
  lines.push(`- Editable entries: ${packet.summary.edit_count}`);
  lines.push(`- Issues: ${packet.summary.issue_count}`);
  lines.push('');
  lines.push('## Instructions');
  lines.push('');
  for (const instruction of packet.instructions) lines.push(`- ${instruction}`);
  lines.push('');
  lines.push('## Items');
  lines.push('');

  for (const item of packet.items) {
    lines.push(`### ${item.eagle_id} ${item.name || ''}`.trim());
    lines.push('');
    if (item.image_path) {
      lines.push(`![${markdownAlt(`${item.eagle_id} ${item.name || ''}`)}](${markdownImageDestination(item.image_path)})`);
      lines.push('');
      lines.push(`- Image path: ${item.image_path}`);
    }
    lines.push(`- Status: ${item.status}`);
    lines.push(`- Recommended status: ${item.recommended_status}`);
    if (item.recommended_action) lines.push(`- Recommended action: ${item.recommended_action}`);
    if (item.confidence != null) lines.push(`- Confidence: ${Number(item.confidence).toFixed(2)}`);
    lines.push(tagLine('Current tags', item.current_tags));
    lines.push(tagLine('Safe tags', item.safe_auto_tags));
    lines.push(tagLine('Review tags', item.review_tags));
    lines.push(tagLine('Blocked tags', item.blocked_tags));
    if (item.description) {
      lines.push('');
      lines.push(item.description);
    }
    if (item.issues.length) {
      lines.push('');
      lines.push('Issues:');
      for (const issue of item.issues) {
        const severity = issue.severity ? ` (${issue.severity})` : '';
        lines.push(`- ${issue.code}${severity}: ${issue.message || ''}`.trim());
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function writeReviewPacket({ packet, out, markdownOut }) {
  if (out) writeJson(out, packet);
  if (markdownOut) writeText(markdownOut, formatReviewPacketMarkdown(packet));
}
