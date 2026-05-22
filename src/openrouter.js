import { readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';

const MIME_BY_EXT = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
]);

export class OpenRouterVisionClient {
  constructor({
    apiKey = process.env.OPENROUTER_API_KEY,
    model = process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
    siteUrl = process.env.OPENROUTER_SITE_URL || 'http://localhost',
    appName = process.env.OPENROUTER_APP_NAME || 'eagle-kit',
  } = {}) {
    this.apiKey = apiKey;
    this.model = model;
    this.siteUrl = siteUrl;
    this.appName = appName;
  }

  assertReady() {
    if (!this.apiKey) {
      throw new Error('Missing OPENROUTER_API_KEY. Add it to /Users/owl/Code/eagle-kit/.env or your shell environment.');
    }
  }

  async describeImage({ imagePath, item }) {
    this.assertReady();
    const imageUrl = fileToDataUrl(imagePath);

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': this.siteUrl,
        'X-Title': this.appName,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: 'You create concise metadata for visual asset library search. Return only valid JSON.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: buildPrompt(item),
              },
              {
                type: 'image_url',
                image_url: { url: imageUrl },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`OpenRouter request failed: ${response.status} ${text}`);
    }

    const json = await response.json();
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error('OpenRouter returned no message content.');
    return parseJsonResponse(content);
  }
}

function fileToDataUrl(path) {
  const size = statSync(path).size;
  if (size > 8 * 1024 * 1024) {
    throw new Error(`Thumbnail is too large for inline upload: ${path}`);
  }
  const ext = extname(path).toLowerCase();
  const mime = MIME_BY_EXT.get(ext) || 'image/jpeg';
  const base64 = readFileSync(path).toString('base64');
  return `data:${mime};base64,${base64}`;
}

function buildPrompt(item) {
  const existingTags = (item.tags || []).join(', ') || '(none)';
  const annotation = item.annotation || '(none)';
  return `Analyze this Eagle library image for search metadata.

Asset name: ${item.name || '(untitled)'}
Existing tags: ${existingTags}
Existing annotation: ${annotation}

Return JSON with this exact shape:
{
  "description": "one short visual description under 24 words",
  "tags": ["8 to 18 short lowercase search tags"],
  "facets": {
    "subject": ["interior"],
    "form": ["photo"],
    "domain": ["architecture"],
    "interior": ["living room"],
    "environment": [],
    "character_creature": [],
    "texture_material": ["wood"],
    "style_aesthetic": ["modern"],
    "lighting": ["natural light"],
    "color": ["warm palette"],
    "composition": ["wide shot"]
  },
  "interior": true,
  "confidence": 0.0,
  "review_needed": false
}

Tagging rules:
- If the image shows an indoor space, include "interior" and relevant room/function tags like "living room", "kitchen", "bedroom", "bathroom", "office", "lobby", "restaurant", "retail", "gallery", "studio", "hallway", "staircase".
- Include visible style/material/mood tags when useful: "modern", "minimal", "cozy", "industrial", "wood", "concrete", "marble", "tile", "warm lighting", "natural light".
- Keep every facet value short and search-like. Empty facet arrays are fine.
- If it is not an interior, still describe it accurately and set interior to false.
- Set review_needed to true when the image is abstract, ambiguous, text-heavy, or too unclear to tag confidently.
- Do not invent brand names, locations, artists, or copyrighted character names.
- Prefer search terms a human would type in Eagle.`;
}

function parseJsonResponse(content) {
  const trimmed = content.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`Could not parse model JSON: ${content}`);
    return JSON.parse(match[0]);
  }
}
