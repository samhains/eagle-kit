# Eagle Kit Project Plan

## Goal

Create a modular Eagle metadata system that makes the image library easy to search, audit, enrich, review, and keep in sync.

Eagle remains the source of truth for local files, folders, ratings, and visible tags. Supabase becomes the durable layer for snapshots, audits, proposals, facets, search views, and apply history. `eagle-kit` owns the local workflow; `ai-sandbox` can remain the first read-only review/search UI.

## Current Direction

Use `npm run status` as the front door. It shows the current baseline, audit, taxonomy candidates, proposal/review/apply artifacts, and readiness gates.
Use `npm run audit:bundle` when you want one read-only review front page with safety gates, a requirement-by-requirement trust checklist, key metrics, search quality, cleanup risk, next actions, artifact provenance warnings, artifact paths, and artifact integrity fingerprints.

Current live gates:

- `EAGLE_LIBRARY_PATH` fallback is ready.
- `public.eagle_items` exists in Supabase.
- The local metadata-file fallback is ready. The latest generated status reports reviewed Eagle apply readiness as yes, but real Eagle writes are still blocked by review/write guards until proposal or cleanup artifacts are explicitly reviewed and `--apply` is passed.
- Reviewed Eagle apply is available only behind explicit reviewed-proposal, drift, ready-Web-API, and `--apply` gates.
- Eagle/Supabase drift review is currently resolved in the no-write artifact: 8 active removals are supported by a full local-file diff showing `is_deleted=true`, and 1 annotation-only change is accepted.
- `OPENROUTER_API_KEY` is not persistently configured in `.env`, so future live OpenRouter/Gemini proposal execution is blocked until a key is provided again. The prepared description-gap batch has been executed once and is now waiting for human review.
- `SUPABASE_DB_URL` or `DATABASE_URL` is missing, so the workflow schema cannot be applied yet.
- The pending Supabase workflow migration passes the local schema safety audit: 9/9 public workflow tables have RLS enabled, 2/2 workflow views use `security_invoker`, and no `security definer` blocks are present.

## Phase 1: Preserve And Diff

Refresh the current Eagle mirror and compare it to the latest baseline without writing to Eagle:

```sh
npm run doctor
npm run status
npm run audit:bundle
node bin/eagle-kit.js sync --source auto --limit 1000000 --include-rows
node bin/eagle-kit.js sync-diff --limit 1000000
```

Use `sync --write` only when Supabase credentials are configured and you intentionally want to refresh `public.eagle_items`.
If `sync-diff` reports added, removed, or changed rows, run `drift-review` and resolve those decisions before enrichment or mirror refresh:

```sh
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md
```

For active removals, refresh the full local-file evidence diff and pass it into drift review before accepting safe suggestions:

```sh
node bin/eagle-kit.js sync-diff --source files --limit 1000000 --include-deleted --out reports/eagle-sync-diff-current-full.json --markdown-out reports/eagle-sync-diff-current-full.md
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --evidence-diff reports/eagle-sync-diff-current-full.json --accept-safe-suggestions --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md
```

`sync --write`, `propose --execute`, and real `apply --apply` refuse to continue while drift review decisions are pending, unless `--allow-pending-drift` is passed deliberately.
Edited drift decisions can be validated without writes:

```sh
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --edits reports/eagle-drift-review-current.json --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md
```

## Phase 2: Audit Existing Metadata

Create a ranked audit of current tags, descriptions, and facet coverage:

```sh
node bin/eagle-kit.js audit --limit 1000000 --page-size 1000
node bin/eagle-kit.js taxonomy-suggest --min-count 100 --out reports/eagle-taxonomy-candidates-current.json --markdown-out reports/eagle-taxonomy-candidates-current.md
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js cleanup-plan --limit 100
```

The audit reports:

- findability score
- untagged items
- missing descriptions
- missing core facets
- per-facet coverage and missing-facet counts
- generic/blocked tags
- unmapped recurring tags
- normalization candidates

## Phase 3: Taxonomy Tuning

Keep `metadata/taxonomy.json` evidence-based.

1. Review `reports/eagle-taxonomy-candidates-current.md`.
2. Promote only recurring, useful, non-sensitive tags.
3. Add synonyms for spelling/format variants.
4. Keep named/source/cultural claims as review-sensitive unless explicitly curated.
5. Re-run `npm test` and `audit`.

The current taxonomy keeps Eagle-visible tags plain while storing structured facets internally.

`cleanup-plan` creates a no-write review artifact for legacy tag hygiene. It separates low-risk canonical replacements from manual-review removals and compound/prefixed tags.

Current low-risk cleanup state: `reports/eagle-cleanup-plan-reviewed-low-risk.json` approves 169 taxonomy-controlled replacements, leaves 134 manual/destructive operations pending, and `reports/eagle-cleanup-apply-plan-reviewed-low-risk.json` dry-runs 56 affected items with 165 tag additions and 169 tag removals. The pending manual operations are grouped into 12 recurring decisions in `reports/eagle-cleanup-review-groups-current.json`, with `suggested_decision`, `suggested_add_tags`, `suggested_remove_tags`, review questions, approve/reject/edit effects, 59/59 local image-backed sample items, and 5 in-sheet review warnings across 2 broad-change groups for faster visual review. A separate suggested preview, `reports/eagle-cleanup-plan-suggested-preview.json`, shows the effect of accepting those suggestions but is marked `suggested_review_only` and refused by real cleanup writes. `reports/eagle-cleanup-impact-suggested-preview.md` summarizes that suggested preview with an apply gate, checklist, and broad-addition/removal warnings before any human-approved cleanup plan is made.

Edited cleanup decisions can be validated without writes:

```sh
node bin/eagle-kit.js cleanup-plan --edits reports/eagle-cleanup-plan-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md
```

Use `--approve-low-risk` only when you intentionally want the no-write review artifact to mark taxonomy-controlled replacements approved. Manual/destructive cleanup operations should stay pending or explicitly edited/rejected until reviewed.

Reviewed cleanup decisions can then be simulated without writes:

```sh
node bin/eagle-kit.js cleanup-plan --approve-low-risk --out reports/eagle-cleanup-plan-reviewed-low-risk.json --markdown-out reports/eagle-cleanup-plan-reviewed-low-risk.md
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images --out reports/eagle-cleanup-review-groups-current.json --markdown-out reports/eagle-cleanup-review-groups-current.md
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images --accept-suggestions --min-confidence 0.55 --out reports/eagle-cleanup-review-suggested-current.json --markdown-out reports/eagle-cleanup-review-suggested-current.md
node bin/eagle-kit.js cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-suggested-current.json --out reports/eagle-cleanup-plan-suggested-preview.json --markdown-out reports/eagle-cleanup-plan-suggested-preview.md
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --out reports/eagle-cleanup-apply-plan-suggested-preview.json
node bin/eagle-kit.js cleanup-impact --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --apply-plan reports/eagle-cleanup-apply-plan-suggested-preview.json --out reports/eagle-cleanup-impact-suggested-preview.json --markdown-out reports/eagle-cleanup-impact-suggested-preview.md
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-reviewed.json
```

Before deciding whether to keep or replace existing metadata, generate the tag and description inventories:

```sh
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
```

These inventories are read-only. The tag inventory summarizes the current Eagle-visible vocabulary into controlled tags, normalizations, low-signal tags, compound/prefixed tags, and unmapped tags, with examples. The description audit separates usable annotations from missing, thin, or source-like descriptions. Their operating stance is to preserve the audited baseline, clean up high-impact legacy tags deliberately, and add missing facets/descriptions through reviewed enrichment rather than wiping Eagle metadata.

`enrichment-plan` turns the latest tag inventory, description audit, metadata audit, and search evaluation into ranked no-write batches. Use it as the bridge between "what is weak?" and "which exact proposal batch should we prepare next?":

```sh
node bin/eagle-kit.js enrichment-plan --out reports/eagle-enrichment-plan-current.json --markdown-out reports/eagle-enrichment-plan-current.md
```

To review the remaining cleanup work, open the image-backed Markdown review sheet, edit `group_decisions` in the grouped review JSON artifact, then validate it against the cleanup plan:

```sh
node bin/eagle-kit.js cleanup-plan --edits reports/eagle-cleanup-review-groups-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md
```

Real cleanup writes require `cleanup-apply --apply --cleanup-plan path`, resolved drift decisions, and no pending cleanup decisions unless `--allow-pending-cleanup` is passed deliberately. Like additive apply, the cleanup writer re-reads current Eagle tags immediately before posting the replacement tag array so human-added tags are preserved.

## Phase 4: Proposal-Only Enrichment

Prepare proposal runs without calling a model:

```sh
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js propose --limit 25 --include-images
node bin/eagle-kit.js proposal-manifest --proposals reports/proposals.json --include-image-previews
node bin/eagle-kit.js proposal-execution-plan --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json
```

`proposal-manifest` is the pre-execution audit surface for OpenRouter batches. It records prompt hashes/sizes, parsed current metadata, missing facets, audit issues, and local image availability without calling the model or storing base64 image data. Use `--include-image-previews` when you want a Markdown review sheet with local image embeds and prompt previews before live execution.

`proposal-execution-plan` is the final dry-run gate before a live OpenRouter call. It validates the prepared run shape, matching manifest, prompt hashes, image availability, drift decisions, target output path, and provider key without calling the model or writing Eagle/Supabase metadata.

Status keeps proposal work in two lanes: executed/reviewed proposal runs feed quality, review, apply, and search artifacts; prepared proposal runs feed manifests and execution plans. This is intentional, because the exact prepared OpenRouter batch should remain auditable after execution without asking to run it again.

Current OpenRouter execution state: `reports/eagle-ai-proposal-run-description-gaps-executed.json` completed 12/12 prepared items with 30 safe tags, 110 review tags, 0 blocked tags, and no Eagle/Supabase writes. Its quality report marks all 12 items as human-review required, and the image-backed review sheet is `reports/eagle-review-packet-description-gaps-executed.md`.

Execute a tiny OpenRouter/Gemini batch only after `OPENROUTER_API_KEY` is configured:

```sh
node bin/eagle-kit.js propose --execute --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json --out reports/eagle-ai-proposal-run-description-gaps-executed.json
```

Use `--from-prepared` for already-reviewed prepared batches so execution preserves the exact prompts, item IDs, and image paths inspected in `proposal-manifest`. The manifest must match the prepared run unless `--allow-unmanifested` is passed deliberately. Use `--missing-facet` or `--ids` only for preparing a new no-write batch.

When live Gemini is unavailable, use the manual/Codex visual path:

```sh
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations.json
```

All proposal paths write local artifacts only. They do not change Eagle.

## Phase 5: Review Gates

Audit and review proposal output before apply:

```sh
node bin/eagle-kit.js proposal-report --proposals reports/proposals.json
node bin/eagle-kit.js review-export --proposals reports/proposals.json --include-images --out reports/review-packet.json --markdown-out reports/review-packet.md
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-packet.json
```

Only `safe_auto_tags` on approved proposals can be planned for Eagle. Review-only tags remain searchable internally but are not written to Eagle.

For local report/review/dry-run commands, `--proposals` can be omitted to use the latest proposal run. Real Eagle writes still require an explicit reviewed proposal path.

## Phase 6: Apply And Verify

Create a dry-run apply plan:

```sh
node bin/eagle-kit.js apply --proposals reports/proposals-reviewed.json
```

Real apply requires all of the following:

- reviewed approved proposals
- `--apply`
- explicit `--proposals` path
- a ready Eagle Web API V2 endpoint
- explicit operator intent

Real apply re-reads current Eagle tags immediately before writing, then merges reviewed safe additions into the live tag set. This prevents stale dry-run plans from overwriting human-added tags.

Real no-op skips are logged as `skipped_already_present`.

## Phase 7: Supabase Workflow Schema

Check the migration:

```sh
npm run schema:check
```

Apply it only after adding `SUPABASE_DB_URL` or `DATABASE_URL`:

```sh
node bin/eagle-kit.js schema-apply --apply
```

`schema-apply` is no-write unless `--apply` is passed. Its dry-run plan checks that the migration matches generated schema and also runs the local Supabase safety audit: RLS must be enabled on all public workflow tables, workflow views must use `security_invoker`, and exposed `security definer` blocks are flagged before credentials are used.

The schema includes RLS-enabled tables and security-invoker views for:

- metadata snapshots
- audits and audit items
- taxonomies
- AI proposal runs, proposals, and proposal tags
- apply logs
- item facets
- item search

## Phase 8: Publish History

Publish is dry-run by default:

```sh
node bin/eagle-kit.js publish --kind taxonomy
node bin/eagle-kit.js publish --kind audit --summary-only
node bin/eagle-kit.js publish --kind proposals --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-reviewed.json
```

Use `--write` only after `doctor` confirms the workflow tables/views exist.

## Phase 9: UI

Reuse `ai-sandbox` first. The current owner-only bridge is read-only and can show workflow status, review candidates, and enriched search.

Future UI work should prioritize:

- review queue ergonomics
- image-aware review cards
- safe/review tag separation
- search over baseline tags/facets plus reviewed proposal metadata
- explicit dry-run/apply affordances

`search-index` now gives this bridge a durable local artifact before Supabase search views are applied:

```sh
node bin/eagle-kit.js search-index
node bin/eagle-kit.js search-eval
```

The generated `reports/eagle-search-index-current.json` contains the searchable document set, source artifact paths, safe/review tag separation, facet summaries, and explicit no-write markers. Search, search-index, and search-eval read all non-fixture reviewed proposal artifacts by default so older curated batches remain searchable after new batches are reviewed, while the newest reviewed proposal supersedes older reviewed metadata for the same Eagle item. The Markdown report is the quick human check.

`search-eval` runs `metadata/search-eval-queries.json` against that index. It turns representative searches such as warm lighting, wide shot, material reference, video game, and cyber reality into measurable recall checks. Warnings are not failures; they are concrete enrichment targets for the next OpenRouter/Codex tagging batches.

## Conservative Rules

- Never overwrite existing Eagle metadata by default.
- Never write AI output to Eagle unless explicitly reviewed and applied.
- Preserve existing metadata before enrichment.
- Treat model novelty as review-only unless the taxonomy allows it.
- Keep service-role keys local/server-only.
- Prefer reversible artifacts: snapshots, diffs, proposals, review packets, dry-run apply plans, and apply logs.

## Verification

Run before trusting changes:

```sh
npm run preflight
```

`preflight` runs the CLI syntax check, Node test suite, schema readiness check, optional prepared-batch execution-plan refresh, refreshed workflow status report, and refreshed audit bundle.
