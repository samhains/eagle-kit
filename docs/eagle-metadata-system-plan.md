# Eagle Metadata System Plan

Date: 2026-05-23

## Short Version

Build `eagle-kit` as the boring, reliable metadata brain for the Eagle library:

- Eagle remains the source of truth for files, folders, ratings, and visible tags.
- Supabase becomes the durable search, audit, proposal, and history layer.
- AI enrichment writes proposals first, never directly mutates Eagle by default.
- Eagle-visible tags stay plain and searchable, while Supabase keeps the structured facet mapping.
- `ai-sandbox` becomes the first local review/search UI instead of creating another app immediately.
- Eagle plugin work comes later, mainly as a convenience surface inside Eagle.

## What I Found

The repo already has a working Phase 1 sync path. The current handoff says Supabase has `public.eagle_items` with 9,550 rows, and the local script can fall back to reading Eagle metadata files when the old item API behaves oddly.

The important update is that `https://api.eagle.cool/` is the legacy V1 API. Eagle now has Web API V2 at `https://developer.eagle.cool/web-api`, with endpoints under `/api/v2/...`. V2 adds better pagination, full-text item query, tag/tag-group management, item comments, and AI Search endpoints.

`doctor` detects whether the configured/default local Eagle Web API endpoint returns the documented V2 `{ "status": "success", "data": ... }` response shape. The latest generated status says reviewed Eagle apply readiness is yes, while the local metadata-file fallback is also ready. Because the app/server readiness has changed during this thread, real applies should always trust fresh `doctor`/`status` output and the audit bundle's write guard checks. `doctor` stores only response shape summaries, not raw Eagle app responses, so status artifacts do not retain app preferences or developer tokens.

Eagle write compatibility rule: the API updates item metadata by posting replacement values for editable fields such as tags/annotation. For this workflow, never post an old dry-run tag array. Real apply paths must first fetch the current item, merge only reviewed safe additions or reviewed cleanup removals, and then write the smallest deliberate replacement. That is why the implemented apply and cleanup-apply paths re-read current Eagle tags immediately before writing and stay dry-run unless `--apply` is explicitly passed.

Eagle AI Search is not currently installed/ready locally. That means we should treat Eagle's AI Search plugin as optional acceleration, not as the canonical search/index source.

Gemini 3.5 Flash via OpenRouter is the default route for metadata enrichment. OpenRouter lists `google/gemini-3.5-flash` as a multimodal model with text, image, video, audio, and PDF inputs, a 1M context window, and a May 19, 2026 release date. For this project, the most important bit is structured multimodal extraction at scale through one routing layer.

The Supabase setup instructions in the thread are useful for a future Next.js UI, but they are not the right primitive for the local sync/enrichment worker. Sync and enrichment should use the service-role key only from local/server `.env`; browser UI code should use only the publishable key, RLS-protected tables/views, and server routes/RPCs where needed.

Sources:

- Eagle V1 API: https://api.eagle.cool/
- Eagle Web API V2: https://developer.eagle.cool/web-api
- Eagle Plugin API: https://developer.eagle.cool/plugin-api
- Eagle AI Models blog: https://eagle.cool/blog/post/eagle-plugin-ai-sdk
- OpenRouter Gemini 3.5 Flash: https://openrouter.ai/google/gemini-3.5-flash
- Direct Gemini 3.5 Flash docs: https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash
- Gemini structured outputs: https://ai.google.dev/gemini-api/docs/structured-output
- Gemini image understanding: https://ai.google.dev/gemini-api/docs/image-understanding
- Supabase SSR client setup: https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs

## Architecture

```text
Eagle library
  |
  | local Web API V2, with metadata-file fallback
  v
eagle-kit sync
  |
  v
Supabase
  - mirrored Eagle state
  - taxonomy
  - audit scores
  - AI proposals
  - embeddings/search indexes
  - apply history
  |
  +--> ai-sandbox review/search UI
  |
  +--> optional Eagle plugin surface later
```

## Guiding Rules

1. Do not let AI write to Eagle directly.
2. Preserve existing tags and annotations unless an apply step explicitly changes them.
3. Track provenance for every generated field: model, provider, prompt/schema version, input image checksum, confidence, and date.
4. Keep taxonomy growth evidence-based: audit unmatched tags, promote useful recurring terms, merge noise.
5. Make metadata useful for searching, not just aesthetically descriptive.
6. Prefer reversible changes: proposals, diffs, snapshots, and apply logs.
7. Use natural-language Eagle tags like `neon lighting`, `concrete`, and `sci-fi interior`; keep facet labels internally rather than prefixing tags as `lighting:neon`.

## Supabase Shape

Keep the existing `public.eagle_items` mirror, then add the minimum tables needed for a real metadata workflow.

Core mirror:

- `eagle_libraries`: current library path/id, app version, last sync.
- `eagle_items`: current item mirror, including raw Eagle payload.
- `eagle_folders`: folder tree from V2 `library/info` or folder endpoints.
- `eagle_tags`: tag inventory and counts from V2 `tag/get`.
- `eagle_tag_groups`: Eagle tag groups from V2 `tagGroup/get`.
- `eagle_item_snapshots`: optional history before/after major applies.

Metadata intelligence:

- `eagle_taxonomies`: versioned taxonomy JSON.
- `eagle_metadata_audits`: run-level summary, score distributions, weak areas.
- `eagle_metadata_audit_items`: per-item issues and recommendations.
- `eagle_ai_proposals`: one row per model proposal per item.
- `eagle_ai_proposal_tags`: normalized proposed tags/facets with confidence.
- `eagle_apply_logs`: exactly what was applied to Eagle and when.

Search:

- `eagle_item_search`: RLS-respecting `security_invoker` view with Eagle tags, folders, reviewed `safe_tags`, retained `review_tags`, union `enriched_tags`, descriptions, and normalized search text.
- `eagle_item_facets`: RLS-respecting `security_invoker` view over approved structured proposal tag/facet rows.
- `eagle_asset_embeddings`: optional pgvector table for image/text similarity.

Security:

- Enable RLS on exposed tables.
- No public write policies.
- Service-role key only in local/server `.env`.
- UI reads from safe views/RPCs using publishable key or server-side routes.

## CLI Workflow

The CLI should become the easy entrypoint:

```sh
node bin/eagle-kit.js doctor
node bin/eagle-kit.js status
node bin/eagle-kit.js audit-bundle
node bin/eagle-kit.js sync --source eagle-v2 --supabase
node bin/eagle-kit.js taxonomy publish --supabase
node bin/eagle-kit.js audit --supabase
node bin/eagle-kit.js propose --model google/gemini-3.5-flash --limit 250
node bin/eagle-kit.js review-export --proposals reports/proposals.json --out reports/review-packet.json
node bin/eagle-kit.js apply --proposal-run RUN_ID --approved-only
node bin/eagle-kit.js search "red industrial hallway"
```

`doctor` should check:

- Eagle V2 availability and port.
- V1 compatibility fallback.
- local metadata-file fallback path.
- Supabase connectivity.
- expected tables and RLS.
- AI provider config.
- whether Eagle AI Search is installed/ready.

The implemented `doctor` command currently reports Eagle V2 readiness, local library fallback readiness, report artifacts, Gemini/OpenRouter provider config, Supabase table/view readiness, and workflow gates such as `can_audit`, `can_prepare_proposals`, `can_execute_ai`, `can_publish_workflow`, and `can_apply_to_eagle`.

The implemented `status` command is the day-to-day entrypoint. It reads local reports plus `doctor` readiness, summarizes the latest baseline, audit, drift, proposal, review packet, and apply-plan artifacts, then prints the next safe actions. It is no-write by default.

The implemented `audit-bundle` command is the audit front page. It reuses the same status/artifact evidence, then writes `reports/eagle-audit-bundle-current.json` and `.md` with safety gates, key metrics, milestone status, review focus, and an artifact map. It is read-only and writes nothing to Eagle or Supabase.

Proposal normalization stores AI response fields under canonical internal facets before publishing or search. For example, model fields like `primary_subject`, `secondary_subjects`, `materials`, and `notable_objects` become `subject`, `material`, and `notable_object` internally while the raw normalized response is still preserved for audit.

## Metadata Model

The system should separate what the image is, how it looks, what world/use case it belongs to, and why future-you would want to find it.

Eagle-visible tags:

```text
interior, sci-fi interior, cyber reality, neon lighting, concrete, glass, wide shot, cool palette
```

Internal structured metadata:

```json
{
  "description": "Short visual description of the image.",
  "primary_subject": "interior",
  "secondary_subjects": ["architecture", "furniture"],
  "content_type": "environment",
  "medium": "render",
  "domain": ["video game", "worldbuilding"],
  "setting": ["residential", "sci-fi interior"],
  "style": ["cyber reality", "minimal", "futuristic"],
  "materials": ["concrete", "glass", "metal"],
  "surface_quality": ["glossy", "smooth"],
  "lighting": ["neon lighting", "low key", "cool lighting"],
  "color": ["blue", "cyan", "black", "cool palette"],
  "composition": ["wide shot", "symmetrical", "centered"],
  "camera_view": ["eye level", "wide angle"],
  "mood": ["sterile", "mysterious", "immersive"],
  "notable_objects": ["sofa", "window", "holographic display"],
  "search_tags": ["interior", "sci-fi interior", "cyber reality", "neon lighting", "concrete", "glass", "wide shot", "cool palette"],
  "confidence": 0.87,
  "review_needed": false,
  "metadata_source": "ai:eagle-kit"
}
```

Required fields for every proposal:

- `description`
- `primary_subject`
- `medium`
- `domain`
- `style`
- `lighting`
- `color`
- `composition`
- `search_tags`
- `confidence`
- `review_needed`

Optional fields, only when relevant:

- `secondary_subjects`
- `content_type`
- `setting`
- `room_type`
- `environment_type`
- `character_type`
- `creature_type`
- `materials`
- `surface_quality`
- `notable_objects`
- `mood`
- `era`
- `camera_view`
- `utility`

Main facets:

- Subject: what is depicted.
- Medium: what kind of image/object it is.
- Domain: what world or use case it belongs to.
- Setting: where it is.
- Style: what aesthetic language it uses.
- Material / Texture: what it is made of or what surface qualities matter.
- Lighting: how it is lit.
- Color: what color relationships matter.
- Composition / Camera: how the image is framed.
- Mood: what feeling it creates.
- Utility: why future-you would want to find it.

## Metadata Quality

A useful item should have:

- stable identity: Eagle id, filename/name, ext, dimensions, source URL when known.
- existing human signal: folders, current tags, rating, annotation.
- descriptive search text: concise caption/annotation.
- facets: medium, subject, use case, style, color, mood, composition, era/reference domain.
- controlled tags: normalized tags from taxonomy.
- free tags: model-discovered useful terms that are not promoted yet.
- confidence and review state.

Audit should score:

- no tags or too few tags.
- generic-only tags such as `photo`, `image`, `reference`.
- missing annotation/description.
- missing facet coverage.
- duplicate/synonym drift.
- high-value folders with weak metadata.
- tags that recur often but are not in taxonomy.
- items where filename/folder suggests useful missing tags.

Tag count targets:

- minimum: 5 tags per image.
- ideal: 8-15 tags per image.
- maximum: 25 tags per image.

Confidence policy:

- `0.90-1.00`: auto-apply safe additive tags.
- `0.75-0.89`: auto-apply safe broad tags; flag specific/subjective tags for review.
- `0.50-0.74`: store proposal for review; do not write specific tags automatically.
- below `0.50`: do not tag automatically; mark `review_needed = true`.

Safe broad tags include `interior`, `character`, `creature`, `environment`, `render`, `photo`, `illustration`, `blue`, `warm lighting`, `portrait`, and `wide shot`.

High-confidence review tags include subjective, cultural, historical, or named references such as `brutalist`, `retrofuturist`, `cyber reality`, `Japanese interior`, `Bauhaus`, `Art Deco`, artist names, game names, locations, species, and specific architectural periods.

## AI Enrichment

Default model:

- `google/gemini-3.5-flash` through OpenRouter.
- Optional fallback: `gemini-3.5-flash` through the direct Gemini API if Google AI Studio routing is preferable.

Prompt contract:

- Require strict JSON.
- Ask for compact, searchable metadata, not poetic captions.
- Include the current Eagle tags/folders/name/source.
- Include taxonomy options and synonym rules.
- Return only additive proposals unless asked to mark cleanup candidates.
- Separate `search_tags`, `facet_values`, `description`, `annotation_suggestion`, `cleanup_suggestions`, `confidence`, and `review_needed`.
- Do not emit facet prefixes in Eagle-visible tags.
- Normalize known variants before storing proposals: `videogame` to `video game`, `scifi` to `sci-fi`, `vr` to `virtual reality`, `ar` to `augmented reality`.
- Do not use vague tags such as `lighting`, `color`, `textural`, `beautiful`, `interesting`, `image`, `art`, or `design` when a more specific tag is possible.

Batching:

- Start with tiny 3-12 item batches from the weakest audit/search buckets, then scale toward 250 only after the review and search-eval reports look trustworthy.
- Use thumbnails or resized originals for cost and speed.
- Store raw model response and normalized parsed response.
- Compare the model output against current tags and taxonomy before accepting.

Use Codex image viewing manually for small curation batches when judgement matters, but use Gemini for repeatable library-scale work because it gives us an auditable pipeline.

`cyber reality` is a custom umbrella aesthetic. Define it as: images that depict synthetic, virtual, augmented, holographic, game-like, simulated, or digitally mediated spaces, objects, interfaces, bodies, or environments. It should not replace more specific related tags such as `virtual reality`, `augmented reality`, `holographic`, `simulation`, `glitch`, `interface`, `synthetic`, `digital environment`, `game environment`, `immersive`, `futuristic`, or `cyberpunk`.

## Review And Apply

Review UI should show:

- image preview.
- current Eagle metadata.
- proposed caption/tags/facets.
- confidence and reasons.
- diff view: added tags, suggested removals, annotation change.
- approve/reject/edit controls.
- batch approve only for high-confidence additive changes.

Apply step:

- Use V2 `/api/v2/item/update` for item metadata.
- Use V2 tag/tag-group endpoints for taxonomy maintenance.
- Preserve existing tags by default.
- Never remove or rename tags without an explicit cleanup run.
- Cleanup review artifacts can be edited and revalidated with `cleanup-plan --edits`; this recomputes approved tag previews but still writes nothing to Eagle.
- Grouped cleanup reviews can be generated with `cleanup-review --include-images` so recurring manual decisions include local Eagle sample previews, sample counts, and editable group decisions before any cleanup apply plan is trusted.
- Reviewed cleanup decisions can be turned into a dry-run cleanup apply plan with `cleanup-apply --cleanup-plan path`. Real cleanup writes are explicit, drift-gated, pending-decision-gated, and re-read current Eagle tags before updating.
- Write `eagle_apply_logs` after every apply.
- Re-sync from Eagle after apply to verify.

## Search Experience

The first good UI can live in `ai-sandbox`.

Tabs:

- Audit: library health, weak items, recurring tag issues.
- Review: AI proposal queue.
- Search: keyword, tag, folder, facet, and source search.
- Similar: pgvector/image similarity plus optional Eagle AI Search if installed.
- Taxonomy: unmatched tags, synonym candidates, tag group suggestions.

Reuse from `ai-sandbox`:

- local Eagle route/client ideas, but upgrade them to V2.
- Supabase client patterns and existing reference tag lookup.
- `tools/find-similar.py` shape for image/text similarity.
- the tabbed local studio shell.

First bridge implemented in `ai-sandbox`:

- `GET /api/studio/eagle/metadata/status`: reads latest taxonomy, audit, proposal, quality, and drift artifacts.
- `GET /api/studio/eagle/metadata/review?limit=100`: exposes a read-only proposal review queue.
- `POST /api/studio/eagle/metadata/search`: searches the latest baseline snapshot plus all non-fixture reviewed proposal metadata through `eagle-kit`'s local search module, with taxonomy-backed baseline facets and separated safe/review tags.
- Browser helpers live in `studio/js/api/eagle-metadata.js`.
- The References tab now includes a compact owner-only Eagle Metadata panel wired through `studio/js/eagle-metadata-panel.js` for status, review queue, and enriched metadata search.

These routes are owner-only and read local artifacts from `EAGLE_KIT_PATH` or sibling `../eagle-kit`. They do not write to Eagle or Supabase.

Avoid reusing:

- automatic `bunker:*` tagging for the metadata pipeline.
- V1-only assumptions.
- direct browser writes to Eagle or Supabase private tables.

## Eagle Plugin Strategy

Do not build a plugin first. The V2 Web API is better for the durable sync/enrichment worker because it can run outside Eagle, use Supabase safely, and keep history.

Build a plugin later if we want:

- a window plugin for reviewing proposals inside Eagle.
- an inspector extension showing Supabase enriched metadata on the selected item.
- a background service plugin that triggers sync/apply checks when Eagle opens.

If using Eagle's AI Models plugin, treat it as an in-Eagle convenience layer. The canonical metadata proposal history should still land in Supabase.

## Supabase/Next UI Note

If we make a Next.js frontend, install:

```sh
npm install @supabase/supabase-js @supabase/ssr
```

Use:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Do not expose:

- `SUPABASE_SERVICE_ROLE_KEY`
- Eagle API token
- local library paths unless the route is owner-only

Current Supabase docs for Next.js server-side auth use browser/server clients plus a `proxy.ts` session refresh helper. The pasted `middleware.ts` shape is close to older examples, but before implementation we should follow the current Supabase/Next version in the app we actually create.

## First Implementation Slice

1. Add a V2 Eagle client in `eagle-kit`.
   - auto-detect port from `EAGLE_BASE_URL`, then try default `41595`;
   - support `/api/v2/app/info`, `/item/countAll`, `/item/get`, `/item/query`, `/tag/get`, `/tagGroup/get`, `/aiSearch/*`;
   - keep metadata-file fallback.

2. Add schema/migration output for audit and proposal tables.
   - keep RLS enabled;
   - no public writes;
   - include indexes for tags, folders, facets, review status, and run ids.

3. Implement `taxonomy` and `audit`.
   - load `metadata/taxonomy.json`;
   - score current `eagle_items`;
   - write audit run and top weak items to Supabase;
   - print a useful summary locally.

4. Implement `propose`.
   - select weak items;
   - resolve thumbnail/original path;
   - call Gemini 3.5 Flash with structured JSON;
   - store proposals only.

5. Add a minimal review surface in `ai-sandbox`.
   - Supabase-backed proposal list;
   - image preview;
   - approve/reject/edit;
   - no apply button until logging and verification exist.

6. Implement `apply`.
   - approved-only;
   - additive tags first;
   - V2 item update;
   - re-sync and verify.

## Existing Metadata First Pass

Before enrichment, preserve and audit the current Eagle metadata:

```sh
node bin/eagle-kit.js schema --print
node bin/eagle-kit.js doctor
node bin/eagle-kit.js status
node bin/eagle-kit.js sync --check-only
node bin/eagle-kit.js sync --limit 100
node bin/eagle-kit.js sync-diff --limit 1000000
node bin/eagle-kit.js audit --supabase
node bin/eagle-kit.js taxonomy-suggest --min-count 100
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js propose --limit 25
node bin/eagle-kit.js propose --limit 12 --missing-facet composition,lighting --include-images
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-...json
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations.json
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-...json
node bin/eagle-kit.js review-export --proposals reports/eagle-ai-proposal-run-...json --out reports/eagle-review-packet.json
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-...json --approve-safe
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-...json --approve EAGLE_ID --promote-review-tags
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-...-reviewed.json
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-...-reviewed.json
node bin/eagle-kit.js publish --kind audit --summary-only
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-...json
node bin/eagle-kit.js search "industrial hallway" --proposals reports/eagle-ai-proposal-run-...-reviewed.json
```

This creates:

- a no-write sync plan from Eagle API or local metadata-file fallback;
- a no-write drift report comparing current Eagle metadata with the latest baseline snapshot;
- a baseline snapshot of the current `eagle_items` mirror;
- a machine-readable audit JSON;
- a markdown summary for quick review.
- a taxonomy candidate report for evidence-based curation.

The schema command prints the Supabase tables needed to store the same baseline/audit/proposal/apply history durably:

- `eagle_items`
- `eagle_taxonomies`
- `eagle_metadata_snapshots`
- `eagle_metadata_audits`
- `eagle_metadata_audit_items`
- `eagle_ai_proposal_runs`
- `eagle_ai_proposals`
- `eagle_ai_proposal_tags`
- `eagle_apply_logs`
- `eagle_item_facets`
- `eagle_item_search`

All tables have RLS enabled and no public write policy by default. The views use `security_invoker = true` so they respect base-table RLS. Local worker writes should use the service-role key only from `.env`.

The first checked-in migration is:

```text
supabase/migrations/20260523052815_eagle_metadata_workflow.sql
```

It is generated from `node bin/eagle-kit.js schema --out ...` and covered by a test so the migration and command output stay identical.

To apply it from the local worker, use:

```sh
node bin/eagle-kit.js schema-apply
node bin/eagle-kit.js schema-apply --apply
```

`schema-apply` is a readiness dry run unless `--apply` is passed. It expects `SUPABASE_DB_URL` or `DATABASE_URL`, verifies the migration still matches the generated schema, and runs `psql` with connection details supplied through environment variables instead of command arguments. Supabase's current database docs recommend using a Postgres connection string for Postgres-native clients and SSL wherever possible; the session pooler URL is the practical choice when direct IPv6 is unavailable.

`doctor` checks the Eagle API, local library fallback, report artifacts, AI provider config, and whether the current Supabase project has the mirror table and metadata workflow tables/views. `status` layers on top of that by reading the local artifacts and recommending the next safe workflow action. As of the first implementation pass, `public.eagle_items` exists, while the new workflow tables/views still need `supabase/migrations/20260523052815_eagle_metadata_workflow.sql` applied.

The first pass classifies current tags as:

- `keep`: already a controlled tag;
- `normalize`: a synonym or spelling variant, such as `videogame` to `video game`;
- `generic`: low-signal but not always invalid, such as `reference`;
- `blocked`: too vague or noisy, such as `image`, `lighting`, `color`, or `textural`;
- `review`: prefixed or suspicious tags that need a human decision;
- `unmapped`: terms that are not in the taxonomy yet and may be useful custom language.

Use this audit before AI proposal generation. Existing tags should become context and evidence, not something we discard.

`sync` is the first-class Supabase mirror entrypoint. By default it is a dry run that writes a local sync plan. It tries the Eagle item API first and falls back to `EAGLE_LIBRARY_PATH/images/*.info/metadata.json` when the item API is unavailable or unhelpful. It only upserts into Supabase when `--write` is passed:

```sh
node bin/eagle-kit.js sync --check-only
node bin/eagle-kit.js sync --limit 100
node bin/eagle-kit.js sync-diff --limit 1000000
node bin/eagle-kit.js sync-diff --limit 1000000 --include-deleted
node bin/eagle-kit.js sync --limit 1000000 --page-size 500 --write
```

`sync` writes to Supabase `eagle_items` only. It never writes back to Eagle.

`sync-diff` is also no-write. By default it compares active local Eagle items against the latest active baseline snapshot, so deleted/local archived library records do not look like fresh additions. Pass `--include-deleted` when you intentionally want a full mirror comparison.

`taxonomy-suggest` turns the audit evidence into a reviewable taxonomy report. It groups recurring tags into:

- normalization candidates, such as `dark -> dark palette`;
- blocked/vague tags, such as `light` or `lighting and color`;
- split or prefixed tags, such as `Creature/Clothing`;
- promote/map candidates, such as `fantasy art`, `cityscape`, `anime`, or `woman`;
- review/ignore candidates where text-only heuristics cannot safely infer a facet.

It never edits the taxonomy automatically. It writes JSON and markdown artifacts for curation.

`tag-inventory` is the companion audit for current Eagle-visible tags. It does not suggest wiping the library. Instead, it preserves the audited baseline and groups existing tags into controlled, normalization, low-signal, compound/prefixed, and unmapped buckets with examples:

```sh
node bin/eagle-kit.js tag-inventory --out reports/eagle-tag-inventory-current.json --markdown-out reports/eagle-tag-inventory-current.md
```

`description-audit` is the companion audit for current Eagle annotations/descriptions. It preserves usable annotations, flags missing, thin, source-like, and very long descriptions, and turns missing/weak description rows into no-write enrichment targets:

```sh
node bin/eagle-kit.js description-audit --out reports/eagle-description-audit-current.json --markdown-out reports/eagle-description-audit-current.md
```

`enrichment-plan` is the no-write bridge from audit evidence to action. It reads the metadata audit, tag inventory, description audit, and search evaluation, then ranks concrete proposal/cleanup batches with exact commands and sample item IDs:

```sh
node bin/eagle-kit.js enrichment-plan --out reports/eagle-enrichment-plan-current.json --markdown-out reports/eagle-enrichment-plan-current.md
```

The current plan preserves existing metadata, refuses default description overwrites, and ranks missing visual descriptions first, followed by weakest structured facets such as composition, subject, domain, and style.

The first evidence-based taxonomy pass is now `metadata/taxonomy.json` version `0.3.3`. It promoted high-signal recurring terms for style, medium, setting, lighting, color, material, character type, and notable objects, then regenerated the audit. The audit average moved from 70 to 71, and high-count promote/map candidates dropped from 34 to 0. Remaining source/name terms such as `touhou`, `digital beauties`, `gerhard richter`, and `pelham puppet` are explicitly review-only because they are specific, subjective, or identity/source claims.

`propose` is proposal-only by default. It prepares model prompts from the latest audit and baseline snapshot, but makes no AI calls unless `--execute` is passed. The default runtime is OpenRouter with `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and `OPENROUTER_MODEL=google/gemini-3.5-flash`. `--include-images` can attach local Eagle image files as OpenRouter multimodal image parts when `EAGLE_LIBRARY_PATH` is available; otherwise proposals are metadata-first. For a batch that has already been audited with `proposal-manifest`, execute with `--from-prepared path --manifest path` so the live model call uses the exact prepared prompts, item IDs, and image paths. Manifest validation is required by default and can only be bypassed with `--allow-unmanifested`.

`proposal-manifest` audits a prepared proposal run before execution. It writes a no-write JSON/Markdown manifest with provider/model, item IDs, prompt sizes and hashes, current tags/folders parsed from the prompt, missing facets, audit issues, and local image availability. With `--include-image-previews`, the Markdown report also becomes an image-aware review sheet with local image embeds and prompt previews. It does not include base64 image payloads, call OpenRouter, write Eagle, or write Supabase.

```sh
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-...json --out reports/eagle-proposal-manifest-current.json --markdown-out reports/eagle-proposal-manifest-current.md --include-image-previews
```

`proposal-execution-plan` is the final no-call audit before live execution. It validates the prepared run, manifest source, prompt hashes, item order, image availability, pending drift decisions, credential state, and intended output command without writing Eagle/Supabase metadata.

```sh
node bin/eagle-kit.js proposal-execution-plan --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json --out reports/eagle-proposal-execution-plan-current.json --markdown-out reports/eagle-proposal-execution-plan-current.md
```

Proposal normalization now treats unmapped model tags as review tags rather than safe auto-apply tags, even when confidence is high. Generic model tags are blocked. This keeps the proposal workflow controlled by the taxonomy instead of letting model novelty silently become Eagle metadata.

Direct Gemini remains supported for comparison or routing preferences:

```sh
AI_PROVIDER=gemini node bin/eagle-kit.js propose --provider gemini --model gemini-3.5-flash --limit 25
```

`manual-propose` lets a human or Codex visual inspection enter observations into the same proposal pipeline. This is useful for small calibration batches before spending model calls. The input shape is:

```json
{
  "source": "codex-visual-review",
  "observations": [
    {
      "eagle_id": "EAGLE_ITEM_ID",
      "response": {
        "description": "Short visual description.",
        "primary_subject": "interior",
        "medium": "render",
        "search_tags": ["interior", "warm lighting", "wide shot"],
        "confidence": 0.88,
        "review_needed": true
      }
    }
  ]
}
```

Manual proposals are normalized, split into safe/review tags, and reviewed/applied exactly like model proposals.

`proposal-report` audits a proposal run without changing it. It reports missing payloads, missing required fields, tag-count problems, blocked tags, review tags, low confidence, unsafe approved states, and recommended next actions such as `execute_or_import_proposal`, `human_review`, `safe_review_candidate`, `repair_or_reject`, or `ready_for_apply_dry_run`.

`review-export` turns a proposal run plus its matching proposal quality report into two local review artifacts: a JSON packet and a Markdown review sheet. The JSON packet includes an editable `edits` array, so a reviewer can curate status, safe tags, review tags, blocked tags, description, and notes before passing the same file back through `review --edits`. Add `--include-images` when reviewing visual batches; it resolves local Eagle image paths from `EAGLE_LIBRARY_PATH` and embeds previews in the Markdown sheet without writing to Eagle.

```sh
node bin/eagle-kit.js review-export --proposals reports/proposals.json --out reports/review-packet.json
node bin/eagle-kit.js review-export --proposals reports/proposals.json --include-images --out reports/review-packet.json --markdown-out reports/review-packet.md
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-packet.json
```

`review` is an explicit gate. `--approve-safe` only approves proposals where the model says no review is needed, there are safe additive tags, and no review-sensitive tags remain.

For human curation, `review` also supports explicit decisions:

```sh
node bin/eagle-kit.js review --proposals reports/proposals.json --approve EAGLE_ID --note "looks right"
node bin/eagle-kit.js review --proposals reports/proposals.json --reject EAGLE_ID --note "too speculative"
node bin/eagle-kit.js review --proposals reports/proposals.json --approve EAGLE_ID --promote-review-tags
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-edits.json
```

`--promote-review-tags` is intentionally explicit. It moves review-sensitive proposed tags into the approved additive set for that item.

Review edit artifacts are the safer path for human curation because they can adjust one item without changing the whole run:

```json
{
  "edits": [
    {
      "eagle_id": "EAGLE_ITEM_ID",
      "status": "approved",
      "safe_auto_tags": ["interior", "render", "wide shot"],
      "review_tags": ["specific game name"],
      "blocked_tags": [],
      "description": "Reviewer-approved short description.",
      "note": "Keep the specific game claim out of safe tags."
    }
  ]
}
```

`apply` is a dry-run by default. It only plans additive tag changes from reviewed `safe_auto_tags` on approved proposals. `proposed_tags` are never applied unless a review step curated or promoted them into `safe_auto_tags`. It writes to Eagle only when `--apply` is passed, and it refuses non-reviewed bulk applies.

For real writes, `apply --apply` re-reads the current Eagle tags for each item immediately before calling `item/update`, then merges the reviewed additive tags into that current tag set. This matters because Eagle's Web API update endpoint replaces the whole `tags` array; the worker must preserve any human tags added after the dry-run plan was created. If all planned additive tags are already present, the item is skipped during apply instead of being rewritten.

Real `apply --apply` also refuses to run while drift review decisions are pending, unless `--allow-pending-drift` is passed deliberately. Dry-run apply remains available so review work can continue before the drift is resolved.

Approved proposals may retain review-only tags. Proposal quality treats retained `review_tags` as warnings, not blockers, when an approved safe subset exists. This lets the internal metadata layer preserve useful specific terms for later curation while `apply` still writes only reviewed `safe_auto_tags`.

When a real apply is run and `EAGLE_LIBRARY_PATH` is available, the apply log attempts to verify the resulting tags against Eagle's local `metadata.json` file for that item.

Apply plans and real apply logs can be published to Supabase `eagle_apply_logs`:

```sh
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-reviewed.json
```

Dry-run apply plans are stored with `action = dry_run`, while real apply logs retain the actual action such as `add_tags`, Eagle response, and verification data. Real apply no-ops are also publishable as `skipped_already_present`, so the audit trail shows when a reviewed item was skipped because the approved tags already existed in Eagle.

`search` reads the latest baseline snapshot plus all non-fixture reviewed proposal runs by default, then searches across current Eagle tags, folders, annotations, approved enriched tags, descriptions, and structured facets. It works locally before the Supabase views exist:

```sh
node bin/eagle-kit.js search "warm lighting" --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js search "industrial hallway" --facet setting:hallway --all
node bin/eagle-kit.js search "railing" --review-tag railing --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js search "material reference" --safe-tag "material reference" --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js search-index
node bin/eagle-kit.js search-eval
```

Search output distinguishes Eagle tags, reviewed safe tags, and retained review-only tags. This keeps specific but not-yet-applied terms useful for discovery without pretending they are safe Eagle-visible writes. The Supabase `eagle_item_search` view follows the same shape with `safe_tags`, `review_tags`, and compatible union `enriched_tags` arrays.

`search-index` persists the same read-only search surface as `reports/eagle-search-index-current.json` plus a Markdown summary. By default it also merges all non-fixture reviewed proposal artifacts so older curated batches do not disappear when a newer reviewed batch is created. It includes source artifact paths, top Eagle/safe/review tags, facet counts, and explicit no-write markers so the CLI, handoff docs, and `ai-sandbox` bridge can consume a concrete local index before Supabase views are applied.

`search-eval` runs representative queries from `metadata/search-eval-queries.json` against the local index. The report is intentionally advisory: low-recall and zero-result searches become evidence-backed enrichment targets for the next AI/Codex tagging pass.

`publish` is also dry-run by default. It builds Supabase insert payloads for:

- taxonomy rows;
- compact baseline snapshot rows with artifact checksum and local artifact path;
- audit run rows and optional per-item audit rows;
- AI proposal run/proposal rows;
- normalized proposal tag/facet rows for structured review and search.
- apply log rows for dry-run plans or real applies.

Pass `--write` only after `doctor` shows the workflow tables are present. Baseline and audit JSON artifacts can be large, so the publish payload stores checksums and summaries rather than stuffing the full baseline file into one database row.

### First Visual Calibration Sample

The first no-write visual sample used Eagle item `LYZBSNBV9GRP3`, a warm industrial corridor/interior image. The manual/Codex proposal produced safe broad tags:

```text
interior, environment, render, warm lighting, wide shot
```

It also held more specific tags for explicit review:

```text
industrial interior, hallway, architecture, glass, metal, stone, rough, low key, orange, symmetrical, mysterious, environment reference
```

`review --approve-safe` correctly left the item pending because confidence was `0.88` and `review_needed` was true. An explicit review with `--promote-review-tags` approved the sample, and `apply` produced a dry-run additive plan only. No Eagle metadata was changed.

### Codex Visual Calibration Batch 001

When Gemini was unavailable, three weak untagged items were selected with:

```sh
node bin/eagle-kit.js propose --limit 3 --issue untagged --include-images --out reports/eagle-ai-proposal-run-codex-visual-batch-001-prepared.json
```

Codex visually inspected the local images, wrote `reports/eagle-manual-observations-codex-visual-batch-001.json`, reviewed them through `reports/eagle-review-edits-codex-visual-batch-001.json`, and produced:

- 3 reviewed proposals ready for apply dry-run.
- 0 proposal quality errors.
- 33 planned additive safe tags.
- retained review-only tags for specific terms such as `mural`, `duck`, `railing`, `gate`, and `ornamental`.

This batch demonstrates the same proposal/review/apply-dry-run workflow without using live Gemini and without writing to Eagle.

The current reviewed packet with image previews is:

- `reports/eagle-review-packet-codex-visual-batch-001-reviewed.json`
- `reports/eagle-review-packet-codex-visual-batch-001-reviewed.md`

## Acceptance Criteria

- One command can verify Eagle, Supabase, and AI provider readiness.
- One command can sync the full library into Supabase using V2 or fallback.
- Audit produces a ranked list of weak metadata, not just raw counts.
- AI pass creates reviewable proposals and writes nothing to Eagle.
- Review UI makes the library meaningfully easier to browse and fix.
- Apply is explicit, logged, and reversible enough to trust.
- Search supports plain language, tags, folders, facets, and visual similarity.

Current local preflight:

```sh
npm run preflight
```

This verifies CLI syntax, the Node test suite, schema readiness, the optional prepared-batch execution-plan refresh, the refreshed workflow status report, and the refreshed audit bundle without writing to Eagle.

## Risks

- V2 docs are newer than the current repo code, so client behavior should be verified with live Eagle responses as we implement.
- Eagle AI Search depends on an optional plugin and is currently unavailable locally.
- Tag pollution is easy; keep the first apply pass additive and conservative.
- Model naming and availability changes; keep model id configurable and store it on every proposal.
- Service-role key must stay local/server-only.
