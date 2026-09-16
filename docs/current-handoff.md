# Eagle Kit Current Handoff

Date: 2026-05-26
Branch: `eagle-metadata-plan`
Workspace: `/Users/samhains/Code/eagle-kit`

## Current State

This repo now has a working metadata workflow on top of the original Eagle MCP/client code. The workflow is designed to preserve current Eagle/Supabase metadata first, generate audits and proposals as local artifacts, and avoid Eagle writes unless an explicit reviewed apply command is used.

No AI metadata has been written to Eagle.

## Live Readiness

Latest local check:

```sh
node bin/eagle-kit.js doctor --timeout-ms 1500
```

Observed state:

- Latest generated status reports Eagle apply readiness as yes, which means a ready Eagle Web API V2 endpoint was detected during the latest `status`/`preflight` refresh. Real Eagle writes are still blocked by review/write guards until proposal or cleanup artifacts are explicitly reviewed and `--apply` is passed.
- Reviewed Eagle apply exists behind explicit gates: reviewed approved proposals, an explicit `--proposals` path, resolved drift decisions, a ready Eagle Web API V2 endpoint, and `--apply`. No Eagle writes have been run.
- Local Eagle library fallback is ready.
- The latest full local file fallback scan read 9,550 metadata files.
- Supabase is configured.
- `public.eagle_items` is ready.
- Workflow tables/views are still missing in Supabase:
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
- The pending migration passes the local Supabase schema safety audit before apply: 9/9 public workflow tables have RLS enabled, 2/2 workflow views use `security_invoker`, and 0 `security definer` blocks are present.
- OpenRouter/Gemini execution is not persistently configured because `OPENROUTER_API_KEY` is not stored in `.env`. A one-off provided key was used for the prepared description-gap batch, then left out of tracked/local config. Direct Gemini remains available as an optional fallback with `AI_PROVIDER=gemini` and `GEMINI_API_KEY`.
- Taxonomy is now `0.3.4`; promotion candidates above the current threshold have been cleared or marked review-only. `sword` is now a controlled `notable_object` term after review evidence showed it was a recurring useful object tag.
- `reports/eagle-taxonomy-candidates-current.md` now distinguishes existing controlled normalizations from actual taxonomy work. The current report has 50 controlled normalizations, 2 blocked/vague cleanup candidates, 1 split/prefixed cleanup candidate, 0 promote/map candidates, and 4 review-only legacy terms.
- `reports/eagle-tag-inventory-current.md` is the dedicated no-write audit of current Eagle-visible tags. It recommends preserving the existing audited baseline rather than wiping tags, and currently reports 9,755 unique normalized tag entries, 93,809 total tag assignments, and 57,764 assignments in the review/normalization queue.
- `reports/eagle-description-audit-current.md` is the dedicated no-write audit of current annotations/descriptions. It recommends preserving usable descriptions, not overwriting by default, and currently reports 6,808 items with descriptions, 1,165 missing descriptions, 1,323 weak/thin/source-like descriptions, and 6,650 usable descriptions.
- `reports/eagle-enrichment-plan-current.md` is the ranked no-write enrichment plan. It currently has 7 batches, 6 proposal batches, and 0 search warnings. The top batch targets exact-ID proposals for missing visual descriptions; later batches target weak composition, subject, domain, and style coverage.
- These audit/search planning surfaces were refreshed on 2026-05-26 against `reports/eagle-metadata-audit-2026-05-25T10-47-09-176Z.json` and `reports/eagle-baseline-snapshot-2026-05-25T10-47-09-176Z.json`, so status no longer asks to regenerate tag inventory or description audit before the next review step.
- `reports/eagle-ai-proposal-run-description-gaps-prepared.json` is the prepared no-model OpenRouter batch from that top plan: 12 items, 12 prompts, 12 local images available, 0 model calls, dry-run yes, and no Eagle/Supabase writes.
- `reports/eagle-ai-proposal-run-description-gaps-executed.json` is the live OpenRouter/Gemini 3.5 Flash result from that prepared batch: 12 executed items, 30 safe tags, 110 review tags, 0 blocked tags, dry-run yes, and no Eagle/Supabase writes.
- `reports/eagle-proposal-quality-description-gaps-executed.md` reports that all 12 executed OpenRouter items need human review before apply: 0 ready for apply dry-run, 12 human review, 0 error items.
- `reports/eagle-review-packet-description-gaps-executed.md` is the image-backed editable review sheet for the executed OpenRouter batch: 12 items, 12 editable entries, and 12 issues, all from review tags needing explicit decisions.
- `reports/eagle-manual-observations-description-gaps-001.json` is a small Codex visual pass over 4 prepared description-gap items while OpenRouter is gated.
- `reports/eagle-ai-proposal-run-codex-visual-description-gaps-001-final-reviewed.json` is the final reviewed output from that pass: 4 proposal items, 4 approved, 4 ready for dry-run apply, 0 needing human review, and 0 Eagle/Supabase writes. The Excalibur item was visually confirmed, `sword` was promoted after taxonomy mapping, and lower-value tags were trimmed to stay within the 25-tag limit.
- `reports/eagle-apply-plan-codex-visual-description-gaps-001-final-reviewed.json` is a dry-run apply plan only: 4 planned items, 0 skipped, 0 Eagle writes.
- `reports/eagle-cleanup-plan-reviewed-low-risk.md` is the current no-write cleanup review artifact. The current slice has 100 items and 303 operations: 169 low-risk canonical replacements are approved in the artifact, and 134 manual-review/destructive operations remain pending.
- `reports/eagle-cleanup-review-groups-current.md` groups those 134 pending manual/destructive operations into 12 recurring decisions, preserving item-level operation IDs under editable `group_decisions`. It now includes `suggested_decision`, `suggested_add_tags`, `suggested_remove_tags`, review questions, approve/reject/edit effects, 59/59 local image-backed sample items, and 5 in-sheet review warnings across 2 broad-change groups; for example, `Creature/Clothing` warns before adding `creature clothing`, `creature`, and `fashion` to 47 items while removing the compound tag.
- `reports/eagle-workflow-status-current.md` and `reports/eagle-audit-bundle-current.md` now surface the cleanup review sample count and broad-change warning count, so the current audit page shows `59/59 sample images` and `5 in-sheet review warnings across 2 broad-change groups` for the grouped cleanup review.
- `reports/eagle-cleanup-apply-plan-reviewed-low-risk.json` is a dry-run apply plan only: 56 items planned, 44 skipped, 165 tags to add, 169 tags to remove, 0 Eagle writes.
- `reports/eagle-cleanup-plan-suggested-preview.md` and `reports/eagle-cleanup-apply-plan-suggested-preview.json` show the full no-write effect of copying the grouped suggestions into decisions: 100 planned items, 317 tags to add, 303 tags to remove. The plan is marked `suggested_review_only`, and real cleanup writes refuse it.
- `reports/eagle-cleanup-impact-suggested-preview.md` summarizes that suggested preview: net +7 tags, 8 warnings, an explicit apply gate, a review checklist, the preview-only blocker, and broad additions/removals such as `creature`, `creature clothing`, `fashion`, `Creature/Clothing`, and `light`.
- `reports/eagle-manual-observations-search-eval-targets.json` is the first Codex visual pass over the 12 `composition`/`lighting` target items. It is proposal input only.
- `reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json` is the normalized and safe-reviewed version of that visual pass: 12 approved proposals, 184 safe tags, 0 review tags, 0 blocked tags.
- `reports/eagle-manual-observations-search-gaps-001.json` is the second small Codex visual/curation pass over remaining search gaps: one review-sensitive `cyber reality` example and two safe warm-lighting examples.
- `reports/eagle-ai-proposal-run-codex-visual-search-gaps-001-reviewed.json` has 3 approved proposals, 56 safe tags, 1 retained review-only tag (`cyber reality`), and 0 blocked tags.
- `reports/eagle-apply-plan-codex-visual-search-gaps-001-reviewed.json` is a dry-run apply plan only: 3 planned items, 0 skipped, 0 Eagle writes.
- `reports/eagle-search-index-current.md` is the current no-write local search index report. It now reads all non-fixture reviewed proposal runs by default, while the newest reviewed proposal supersedes older reviewed metadata for the same item: 7,973 searchable documents, 6,718 with facets, 19 with reviewed safe/enriched tags, and 2 with retained review-only tags. The JSON artifact keeps Eagle tags, safe tags, review tags, and facets separate for UI/search consumption.
- `reports/eagle-search-eval-current.md` is the current no-write query-suite evaluation: 8 checks, 8 pass, 0 warnings. `warm lighting`, review-only `runway`, and `cyber reality` all now have representative reviewed hits.
- `reports/eagle-ai-proposal-run-search-eval-targets-prepared.json` remains as the no-model prepared OpenRouter batch with 12 items selected by `--missing-facet composition,lighting`; live execution is still blocked until `OPENROUTER_API_KEY` is available.
- `reports/eagle-proposal-manifest-current.md` is the no-write audit manifest for the prepared description-gap OpenRouter batch. It shows 12 prompts, 12/12 local images available, missing facet counts, audit issues, prompt sizes/hashes, and an image-preview review sheet without calling OpenRouter or storing base64 image data.
- `reports/eagle-proposal-execution-plan-current.md` is the no-call execution readiness report for the prepared batch. It still validates the prepared run, matching manifest, prompt hashes, image availability, and drift decisions, but status no longer recommends re-executing when the matching executed output already exists.
- Proposal-stage status now has the executed OpenRouter proposal as the active review lane, and the prepared proposal remains visible as source/manifest/execution evidence.
- `reports/eagle-audit-bundle-current.md` was refreshed at `2026-05-26T04:47:22.425Z` and has 0 artifact provenance warnings and 0 artifact provenance blockers. Its integrity table fingerprints each underlying artifact and confirms the proposal, prepared proposal, manifest, quality report, and review packet declare no Eagle/Supabase writes. It also now includes write guard checks with 7 blockers across 3 blocked write paths.
- The latest active drift report is not clean: 0 added, 8 removed, 1 changed, 7,964 unchanged. The same result was verified through the live paginated Eagle Web API path, which returned 7,965 active rows across 8 `/api/v2/item/get` requests.
- The latest full local-file evidence diff is `reports/eagle-sync-diff-current-full.json`: 1,577 added deleted/history rows, 0 removed, 9 changed, 7,964 unchanged. It confirms the 8 active removals are still present in Eagle metadata with `is_deleted=true`.
- `reports/eagle-drift-review-current.md` now has 0 pending decisions. It accepted 8 Eagle removal decisions using full-diff deleted evidence and accepted 1 annotation-only change. It writes nothing to Eagle or Supabase.
- The latest audit now includes core facet coverage. Current weakest facets are composition at 3% coverage, subject at 24%, domain at 30%, style at 31%, and lighting at 51%.

## Implemented Workflow

Main CLI:

```sh
npm run status
npm run doctor
npm run preflight
node bin/eagle-kit.js audit-bundle
node bin/eagle-kit.js doctor
node bin/eagle-kit.js status
node bin/eagle-kit.js schema --print
node bin/eagle-kit.js schema --out supabase/migrations/20260523052815_eagle_metadata_workflow.sql
node bin/eagle-kit.js schema-apply
node bin/eagle-kit.js schema-apply --apply
node bin/eagle-kit.js sync --check-only
node bin/eagle-kit.js sync --limit 100
node bin/eagle-kit.js sync-diff --limit 1000000
node bin/eagle-kit.js sync-diff --limit 1000000 --include-deleted
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --evidence-diff reports/eagle-sync-diff-current-full.json --accept-safe-suggestions
node bin/eagle-kit.js sync --limit 1000000 --page-size 500 --write
node bin/eagle-kit.js audit --limit 1000000 --page-size 1000
node bin/eagle-kit.js taxonomy --validate
node bin/eagle-kit.js taxonomy-suggest --min-count 100
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js cleanup-plan --limit 100
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images --accept-suggestions --min-confidence 0.55
node bin/eagle-kit.js cleanup-impact --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --apply-plan reports/eagle-cleanup-apply-plan-suggested-preview.json
node bin/eagle-kit.js propose --limit 25
node bin/eagle-kit.js propose --ids EAGLE_ID_1,EAGLE_ID_2 --include-images --limit 2
node bin/eagle-kit.js propose --execute --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json --out reports/eagle-ai-proposal-run-description-gaps-executed.json
node bin/eagle-kit.js propose --provider openrouter --model google/gemini-3.5-flash --limit 25
node bin/eagle-kit.js proposal-manifest --proposals reports/proposals.json --include-image-previews
node bin/eagle-kit.js proposal-execution-plan --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations-sample.json
node bin/eagle-kit.js proposal-report --proposals reports/proposals.json
node bin/eagle-kit.js review-export --proposals reports/proposals.json --out reports/review-packet.json
node bin/eagle-kit.js review --proposals reports/proposals.json --approve-safe
node bin/eagle-kit.js review --proposals reports/proposals.json --approve EAGLE_ID --promote-review-tags
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-edits.json
node bin/eagle-kit.js proposal-report --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js apply --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js publish --kind audit
node bin/eagle-kit.js publish --kind proposals --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-reviewed.json
node bin/eagle-kit.js search "warm lighting"
node bin/eagle-kit.js search-index
node bin/eagle-kit.js search-eval
```

Important behavior:

- `status` is the easiest local entrypoint. It summarizes readiness gates, latest artifacts, audit/drift/proposal/apply state, and the next safe actions. It writes nothing unless `--out` or `--markdown-out` is passed.
- `audit-bundle` writes `reports/eagle-audit-bundle-current.json` and `.md` as a single no-write front page across status, safety gates, the trust checklist, audit metrics, cleanup risk, search quality, proposal state, next review actions, artifact provenance warnings, artifact paths, and artifact integrity fingerprints.
- `sync` is dry-run by default. It tries Eagle API item endpoints first and falls back to local metadata files under `EAGLE_LIBRARY_PATH`.
- `sync --write` upserts normalized metadata rows into Supabase `eagle_items`; it never writes to Eagle.
- `sync-diff` is no-write. By default it compares active current metadata to the latest active baseline snapshot; `--include-deleted` compares the full local library metadata set. Eagle Web API item fetches are paginated, and the command falls back to local metadata files if the API is unavailable.
- `drift-review` is no-write. It turns a drift report into pending decisions before any Supabase mirror refresh or larger enrichment batch.
- `drift-review --evidence-diff` can use a full include-deleted local-file diff to support safe suggestions. The current run uses this to accept active removals only when the full metadata file says `is_deleted=true`.
- Pending drift-review decisions block `sync --write`, live `propose --execute`, and real `apply --apply` by default. `--allow-pending-drift` exists as an explicit override, not a normal path.
- After editing drift decisions, run `node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --edits reports/eagle-drift-review-current.json --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md` to validate decisions and recompute the pending count.
- `propose` prepares prompt bundles by default; it only calls the configured provider when `--execute` is passed.
- `propose --missing-facet composition,lighting` restricts candidates to items missing one of those audit facets, which is now how the search-eval target batch was prepared.
- `propose --execute --from-prepared path --manifest path` executes an already-audited prepared run verbatim, preserving the prompt text, item IDs, and image paths from the manifest. It validates source path, item count/order, prompt hashes, and missing image status by default. Use this for the active description-gap batch instead of rebuilding from `--ids`.
- `proposal-manifest` reads a proposal run and writes a no-write prompt/image audit manifest. Use `--include-image-previews` before `propose --execute` to inspect model, item IDs, prompt hashes/sizes, missing facets, current tags, audit issues, local image availability, and image previews.
- `proposal-execution-plan` writes a dry-run readiness report for `--from-prepared` execution. It makes no AI calls, writes no Eagle/Supabase metadata, and surfaces manifest/prepared-run/drift/credential blockers before the live command is attempted.
- `enrichment-plan` reads the latest audits and search evaluation and writes a ranked no-write set of proposal/cleanup batches. It now feeds exact item IDs to `propose --ids`, which makes the next prepared batch repeatable and auditable.
- OpenRouter is now the default provider: `AI_PROVIDER=openrouter`, `OPENROUTER_MODEL=google/gemini-3.5-flash`. Direct Gemini is still supported with `AI_PROVIDER=gemini`.
- `manual-propose` lets a human/Codex visual pass enter observations into the same proposal normalization gates.
- The current first visual pass used `manual-propose` to create `reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json`, then `proposal-report`, `review-export`, `search-index`, `search-eval`, and dry-run `apply` to prove the review/apply/search loop without writing to Eagle.
- The second search-gap pass used explicit review to approve `LVGK3FGBYYWCC` while retaining `cyber reality` as a review-only tag. Dry-run apply still plans only the safe tags.
- Proposal normalization now stores model response fields under canonical internal facet names. For example, `primary_subject` and `secondary_subjects` become `subject`, `materials` becomes `material`, and `notable_objects` becomes `notable_object`.
- `proposal-report` audits proposal quality without changing proposal state. It reports missing payloads, required-field gaps, unsafe approvals, low confidence, blocked tags, and recommended next actions.
- `review-export` creates a JSON review packet plus a Markdown review sheet. The JSON includes an editable `edits` array that can be passed back to `review --edits`. Pass `--include-images` to resolve local Eagle image paths and add preview embeds to the Markdown sheet.
- `review --approve-safe` only approves high-confidence safe proposals.
- `proposal-report`, `review-export`, `review`, and dry-run `apply` can use the latest proposal run when `--proposals` is omitted. Real `apply --apply` still requires an explicit `--proposals` path and resolved drift decisions.
- Explicit approval can promote review tags with `--promote-review-tags`.
- Review edit artifacts can curate `safe_auto_tags`, leave risky tags in `review_tags`, adjust descriptions, and approve/reject specific items without touching Eagle.
- Approved proposals may retain `review_tags` as warnings. `apply` still plans only `safe_auto_tags`, so specific terms can stay searchable/reviewable without being written to Eagle.
- `apply` now plans from `safe_auto_tags` only; `proposed_tags` never become applied tags unless a review step explicitly curates/promotes them into the safe set.
- `apply` is dry-run by default and only writes to Eagle when `--apply` is passed.
- `publish` is dry-run by default and refuses `--write` until required Supabase workflow tables/views exist.
- `publish --kind apply-log` turns dry-run apply plans or real apply logs into `eagle_apply_logs` rows. Dry-run plans are marked with `action = dry_run`; real no-op skips are marked with `action = skipped_already_present`.
- `search` works locally from the latest baseline snapshot plus all non-fixture reviewed proposal artifacts, even before Supabase views are applied. Search output labels `safe tags` and retained `review tags` separately, supports `--safe-tag` and `--review-tag` filters, and now classifies existing Eagle tags into baseline facets from `metadata/taxonomy.json`.
- `search-index` writes `reports/eagle-search-index-current.json` and `.md` as durable read-only search artifacts. By default it reads all non-fixture reviewed proposal runs so earlier reviewed batches do not disappear when newer batches are created, but newer reviewed proposals supersede older reviewed metadata for the same Eagle item. This gives the CLI, handoff, and `ai-sandbox` bridge a concrete local index before the Supabase search views are live.
- `search-eval` runs `metadata/search-eval-queries.json` against the current local search index. Low-recall or zero-result checks become no-write enrichment targets rather than workflow failures.
- The generated Supabase `eagle_item_search` view mirrors that trust model with separate `safe_tags`, `review_tags`, and union `enriched_tags` arrays. `eagle_item_facets` already exposes each tag's `tag_role`.
- `schema-apply` is dry-run by default. It checks the migration path, verifies it still matches generated schema, runs the local Supabase schema safety audit, checks for `SUPABASE_DB_URL` or `DATABASE_URL`, and only runs `psql` when `--apply` is passed.
- `ai-sandbox` now has owner-only read routes for this workflow. They read local `eagle-kit` artifacts and do not write to Eagle:
  - `GET /api/studio/eagle/metadata/status`
  - `GET /api/studio/eagle/metadata/review?limit=100`
  - `POST /api/studio/eagle/metadata/search`
- The `ai-sandbox` search bridge now matches the CLI trust model: it loads all reviewed non-fixture proposal artifacts by default, passes `metadata/taxonomy.json` into `buildSearchIndex` for baseline facet classification, exposes the proposal list used, and returns separate `eagleTags`, `safeTags`, and `reviewTags` for the panel.

## Key Artifacts

Plan and taxonomy:

- `docs/eagle-metadata-system-plan.md`
- `metadata/taxonomy.json`

Supabase migration:

- `supabase/migrations/20260523052815_eagle_metadata_workflow.sql`

Current reports:

- `reports/eagle-baseline-snapshot-2026-05-23T05-07-00-562Z.json`
- `reports/eagle-metadata-audit-2026-05-23T05-07-00-562Z.json`
- `reports/eagle-metadata-audit-2026-05-23T05-07-00-562Z.md`
- `reports/eagle-baseline-snapshot-2026-05-23T05-44-54-455Z.json`
- `reports/eagle-metadata-audit-2026-05-23T05-44-54-455Z.json`
- `reports/eagle-metadata-audit-2026-05-23T05-44-54-455Z.md`
- `reports/eagle-baseline-snapshot-2026-05-23T06-35-21-662Z.json`
- `reports/eagle-metadata-audit-2026-05-23T06-35-21-662Z.json`
- `reports/eagle-metadata-audit-2026-05-23T06-35-21-662Z.md`
- `reports/eagle-baseline-snapshot-2026-05-23T13-17-36-534Z.json`
- `reports/eagle-metadata-audit-2026-05-23T13-17-36-534Z.json`
- `reports/eagle-metadata-audit-2026-05-23T13-17-36-534Z.md`
- `reports/eagle-taxonomy-candidates-current.json`
- `reports/eagle-taxonomy-candidates-current.md`
- `reports/eagle-tag-inventory-current.json`
- `reports/eagle-tag-inventory-current.md`
- `reports/eagle-description-audit-current.json`
- `reports/eagle-description-audit-current.md`
- `reports/eagle-sync-check-current.json`
- `reports/eagle-sync-plan-current.json`
- `reports/eagle-sync-diff-api-current.json`
- `reports/eagle-sync-diff-api-current.md`
- `reports/eagle-drift-review-current.json`
- `reports/eagle-drift-review-current.md`
- `reports/eagle-sync-diff-current.json`
- `reports/eagle-sync-diff-current.md`
- `reports/eagle-sync-diff-current-full.json`
- `reports/eagle-sync-diff-current-full.md`
- `reports/eagle-sync-diff-2026-05-23T06-55-53-626Z.json`
- `reports/eagle-sync-diff-2026-05-23T06-55-53-626Z.md`
- `reports/eagle-sync-diff-2026-05-23T07-08-50-401Z.json`
- `reports/eagle-sync-diff-2026-05-23T07-08-50-401Z.md`
- `reports/eagle-audit-bundle-current.json`
- `reports/eagle-audit-bundle-current.md`
- `reports/eagle-ai-proposal-run-manual-codex-visual-sample-reviewed.json`
- `reports/eagle-proposal-quality-manual-codex-visual-sample-reviewed.json`
- `reports/eagle-proposal-quality-manual-codex-visual-sample-reviewed.md`
- `reports/eagle-review-packet-manual-codex-visual-sample-reviewed.json`
- `reports/eagle-review-packet-manual-codex-visual-sample-reviewed.md`
- `reports/eagle-ai-proposal-run-codex-visual-batch-001-prepared.json`
- `reports/eagle-ai-proposal-run-search-eval-targets-prepared.json`
- `reports/eagle-ai-proposal-run-description-gaps-prepared.json`
- `reports/eagle-enrichment-plan-current.json`
- `reports/eagle-enrichment-plan-current.md`
- `reports/eagle-proposal-manifest-current.json`
- `reports/eagle-proposal-manifest-current.md`
- `reports/eagle-proposal-execution-plan-current.json`
- `reports/eagle-proposal-execution-plan-current.md`
- `reports/eagle-proposal-manifest-search-eval-targets-prepared.json`
- `reports/eagle-proposal-manifest-search-eval-targets-prepared.md`
- `reports/eagle-proposal-quality-search-eval-targets-prepared.json`
- `reports/eagle-proposal-quality-search-eval-targets-prepared.md`
- `reports/eagle-manual-observations-search-eval-targets.json`
- `reports/eagle-ai-proposal-run-codex-visual-search-eval-targets.json`
- `reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-search-eval-targets.json`
- `reports/eagle-proposal-quality-codex-visual-search-eval-targets.md`
- `reports/eagle-proposal-quality-codex-visual-search-eval-targets-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-search-eval-targets-reviewed.md`
- `reports/eagle-review-packet-codex-visual-search-eval-targets.json`
- `reports/eagle-review-packet-codex-visual-search-eval-targets.md`
- `reports/eagle-review-packet-codex-visual-search-eval-targets-reviewed.json`
- `reports/eagle-review-packet-codex-visual-search-eval-targets-reviewed.md`
- `reports/eagle-apply-plan-codex-visual-search-eval-targets-reviewed.json`
- `reports/eagle-manual-observations-search-gaps-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-search-gaps-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-search-gaps-001-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-search-gaps-001.json`
- `reports/eagle-proposal-quality-codex-visual-search-gaps-001.md`
- `reports/eagle-proposal-quality-codex-visual-search-gaps-001-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-search-gaps-001-reviewed.md`
- `reports/eagle-review-packet-codex-visual-search-gaps-001.json`
- `reports/eagle-review-packet-codex-visual-search-gaps-001.md`
- `reports/eagle-review-packet-codex-visual-search-gaps-001-reviewed.json`
- `reports/eagle-review-packet-codex-visual-search-gaps-001-reviewed.md`
- `reports/eagle-apply-plan-codex-visual-search-gaps-001-reviewed.json`
- `reports/eagle-manual-observations-description-gaps-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-description-gaps-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-description-gaps-001-reviewed.json`
- `reports/eagle-review-edits-codex-visual-description-gaps-001-approve-excalibur.json`
- `reports/eagle-ai-proposal-run-codex-visual-description-gaps-001-final-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001.json`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001.md`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001-reviewed.md`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001-final-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-description-gaps-001-final-reviewed.md`
- `reports/eagle-review-packet-codex-visual-description-gaps-001-reviewed.json`
- `reports/eagle-review-packet-codex-visual-description-gaps-001-reviewed.md`
- `reports/eagle-review-packet-codex-visual-description-gaps-001-final-reviewed.json`
- `reports/eagle-review-packet-codex-visual-description-gaps-001-final-reviewed.md`
- `reports/eagle-apply-plan-codex-visual-description-gaps-001-reviewed.json`
- `reports/eagle-apply-plan-codex-visual-description-gaps-001-final-reviewed.json`
- `reports/eagle-manual-observations-codex-visual-batch-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-batch-001.json`
- `reports/eagle-review-edits-codex-visual-batch-001.json`
- `reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.json`
- `reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.md`
- `reports/eagle-review-packet-codex-visual-batch-001-reviewed.json`
- `reports/eagle-review-packet-codex-visual-batch-001-reviewed.md`
- `reports/eagle-apply-plan-codex-visual-batch-001-reviewed.json`
- `reports/eagle-publish-proposals-codex-visual-batch-001-dry.json`
- `reports/eagle-publish-apply-log-codex-visual-batch-001-dry.json`
- `reports/eagle-proposal-quality-dry-with-image.json`
- `reports/eagle-proposal-quality-dry-with-image.md`
- `reports/eagle-apply-plan-manual-codex-visual-sample-reviewed.json`
- `reports/eagle-publish-proposals-manual-codex-visual-sample-dry.json`
- `reports/eagle-publish-taxonomy-current-dry.json`
- `reports/eagle-publish-audit-current-summary-dry.json`
- `reports/eagle-publish-apply-log-manual-codex-visual-sample-dry.json`
- `reports/eagle-workflow-status-current.json`
- `reports/eagle-workflow-status-current.md`
- `reports/eagle-search-index-current.json`
- `reports/eagle-search-index-current.md`
- `reports/eagle-search-eval-current.json`
- `reports/eagle-search-eval-current.md`

## Audit Summary

Latest audit is based on 7,973 active Supabase `eagle_items` rows and taxonomy `0.3.4`.

Latest drift checks:

- Active drift: 7,965 compared rows from live Eagle Web API V2, 0 added, 8 removed, 1 changed, 7,964 unchanged.
- Full include-deleted local-file drift: 9,550 compared rows, 1,577 added deleted/history rows, 0 removed, 9 changed, 7,964 unchanged.
- The full diff confirms the 8 active removals are `is_deleted=false -> true`; the current no-write drift review accepts those removals and the annotation-only change, leaving 0 pending drift decisions.

Highlights:

- Average score: 71/100
- Tagged items: 6,977
- Untagged items: 996
- Missing descriptions: 1,165
- Every current item is missing at least one core structured facet, because the legacy tag pile has not yet been enriched into the new faceted schema.
- Core facet coverage: composition 3%, subject 24%, domain 30%, style 31%, lighting 51%, color 78%, medium 82%.

Important recurring cleanup groups:

- Normalize variants like `Environments` to `environment`, `Winamp` to `UI design`, `dim` to `low key`, and `bright` to `bright lighting`.
- Split or replace vague tags like `Lighting and Color`, `textural`, `lighting`, `color`, `image`, `art`, and `design`.
- Keep unmapped recurring terms as taxonomy candidates, not automatic trash.

The current taxonomy validates with zero errors and eight duplicate-facet warnings. The warnings are for visible terms that intentionally appear in more than one internal facet, such as `environment`, `character`, `architecture`, `futuristic`, and `retrofuturist`.

Taxonomy `0.3.2` promoted high-signal recurring candidates from the previous report:

- style/medium/domain terms such as `fantasy art`, `anime`, `n64`, `collage`, `digital art`, `pixelated`, and `video game art`.
- setting/lighting/color terms such as `cityscape`, `enchanted forest`, `night lighting`, `shadowed lighting`, `dark grey`, `light grey`, and `black and white`.
- character/object/material terms such as `woman`, `man`, `uniform`, `screen`, `slider`, `wing`, `eye`, `table`, `metallic`, `floor`, `wall`, and `light fixture`.
- `woman`, `man`, `n64`, `touhou`, `digital beauties`, `gerhard richter`, and `pelham puppet` are review-sensitive so AI can suggest them but not quietly auto-apply them.

The current taxonomy candidate report above threshold now includes:

- 50 normalization candidates.
- 2 blocked/vague candidates.
- 1 split/prefixed candidate.
- 0 promote/map candidates.

The previous promote/map candidates have been handled: `warm` maps to `warm palette`, `digital` maps to `digital art`, and source/name terms such as `touhou`, `digital beauties`, `gerhard richter`, and `pelham puppet` are kept review-only.

Proposal normalization now requires unmapped AI tags to go to review instead of `safe_auto_tags`, even when model confidence is high. Generic proposal tags are blocked. Apply planning also ignores `proposed_tags` unless a review step curated them into `safe_auto_tags`.

## Visual Calibration Sample

Sample item:

```text
LYZBSNBV9GRP3
```

The local image was visually inspected and proposed as an amber-lit industrial corridor/interior.

The reviewed dry-run apply plan would add tags such as:

```text
interior, environment, render, warm lighting, wide shot, industrial interior, hallway, architecture, glass, metal, stone, rough, low key, orange, symmetrical, mysterious, environment reference
```

This was only a dry-run apply plan. Eagle was not changed.

Proposal quality report for this reviewed sample:

- 1 item ready for apply dry-run.
- 0 items with errors.
- 1 warning for confidence below the auto-apply threshold; it is acceptable here because the item was explicitly reviewed.

## Codex Visual Batch 001

Because the live model key was missing, a small Codex-visual calibration batch was run through the same proposal-only workflow:

```sh
node bin/eagle-kit.js propose --limit 3 --issue untagged --include-images --out reports/eagle-ai-proposal-run-codex-visual-batch-001-prepared.json
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations-codex-visual-batch-001.json --out reports/eagle-ai-proposal-run-codex-visual-batch-001.json
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001.json --edits reports/eagle-review-edits-codex-visual-batch-001.json --out reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --out reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.json --markdown-out reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.md
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --out reports/eagle-apply-plan-codex-visual-batch-001-reviewed.json
```

Batch result:

- 3 untagged items were visually inspected.
- 3 reviewed proposals are ready for apply dry-run.
- 0 proposal quality errors.
- 33 additive safe tags were planned.
- Review-only specifics such as `mural`, `duck`, `railing`, `gate`, and `ornamental` were retained but skipped by apply.
- No Eagle metadata was changed.

## Codex Visual Batch 002

A second no-key visual calibration batch was run against weak audited items that had local image files and missing core facets:

```sh
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations-codex-visual-batch-002.json --out reports/eagle-ai-proposal-run-codex-visual-batch-002.json
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002.json --out reports/eagle-proposal-quality-codex-visual-batch-002.json --markdown-out reports/eagle-proposal-quality-codex-visual-batch-002.md
node bin/eagle-kit.js review-export --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002.json --quality reports/eagle-proposal-quality-codex-visual-batch-002.json --include-images --out reports/eagle-review-packet-codex-visual-batch-002.json --markdown-out reports/eagle-review-packet-codex-visual-batch-002.md
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002.json --edits reports/eagle-review-edits-codex-visual-batch-002.json --out reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json --out reports/eagle-proposal-quality-codex-visual-batch-002-reviewed.json --markdown-out reports/eagle-proposal-quality-codex-visual-batch-002-reviewed.md
node bin/eagle-kit.js review-export --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json --quality reports/eagle-proposal-quality-codex-visual-batch-002-reviewed.json --include-images --out reports/eagle-review-packet-codex-visual-batch-002-reviewed.json --markdown-out reports/eagle-review-packet-codex-visual-batch-002-reviewed.md
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json --out reports/eagle-apply-plan-codex-visual-batch-002-reviewed.json
```

Batch result:

- 3 weak, already-tagged items were visually inspected: one abstract render/material reference, one fashion runway/interior, and one transparent robot/object reference.
- 3 reviewed proposals are ready for apply dry-run.
- 0 proposal quality errors.
- 39 additive safe tags were planned.
- `runway` was retained as a review-only/internal tag and skipped by apply.
- No Eagle metadata was changed.

## Supabase Notes

The project is:

```text
idyoveanwiuwcvgxijtz
```

The existing `public.eagle_items` mirror has RLS enabled and no public policies. Local sync/publish uses the service-role key from `.env`.

The new migration adds:

- RLS-enabled workflow tables.
- `eagle_ai_proposal_tags` for structured tag/facet rows.
- `eagle_item_facets` and `eagle_item_search` as `security_invoker` views. `eagle_item_search` exposes `safe_tags`, retained `review_tags`, union `enriched_tags`, descriptions, and search text.

The migration still needs to be applied to the live Supabase project before `publish --write` can succeed. `psql` is installed locally, but `.env` currently has no `SUPABASE_DB_URL` or `DATABASE_URL`, so `schema-apply` can only readiness-check until a Postgres connection string is added.

The Supabase CLI is not installed globally, but `npx supabase migration new ...` worked and created the migration using Supabase's expected `supabase/migrations` layout.

## Verification

Latest verification:

```sh
npm run preflight
npm test
node --check bin/eagle-kit.js
node -e "JSON.parse(require('fs').readFileSync('metadata/taxonomy.json','utf8'))"
node bin/eagle-kit.js schema --out supabase/migrations/20260523052815_eagle_metadata_workflow.sql
node bin/eagle-kit.js review-export --proposals reports/eagle-ai-proposal-run-manual-codex-visual-sample-reviewed.json --out reports/eagle-review-packet-manual-codex-visual-sample-reviewed.json --markdown-out reports/eagle-review-packet-manual-codex-visual-sample-reviewed.md
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --out reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.json --markdown-out reports/eagle-proposal-quality-codex-visual-batch-001-reviewed.md
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --out reports/eagle-apply-plan-codex-visual-batch-001-reviewed.json
node bin/eagle-kit.js proposal-report --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json --out reports/eagle-proposal-quality-codex-visual-batch-002-reviewed.json --markdown-out reports/eagle-proposal-quality-codex-visual-batch-002-reviewed.md
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-batch-002-reviewed.json --out reports/eagle-apply-plan-codex-visual-batch-002-reviewed.json
node bin/eagle-kit.js search "railing" --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --review-tag railing --limit 5
node bin/eagle-kit.js search "material reference" --proposals reports/eagle-ai-proposal-run-codex-visual-batch-001-reviewed.json --safe-tag "material reference" --limit 5
node bin/eagle-kit.js audit --limit 1000000 --page-size 1000
node bin/eagle-kit.js taxonomy-suggest --min-count 100 --out reports/eagle-taxonomy-candidates-current.json --markdown-out reports/eagle-taxonomy-candidates-current.md
node bin/eagle-kit.js status --out reports/eagle-workflow-status-current.json --markdown-out reports/eagle-workflow-status-current.md --timeout-ms 1500
node bin/eagle-kit.js schema-apply
node bin/eagle-kit.js doctor --timeout-ms 1500
node bin/eagle-kit.js sync-diff --limit 1000000
node bin/eagle-kit.js sync-diff --source files --limit 1000000 --include-deleted --out reports/eagle-sync-diff-current-full.json --markdown-out reports/eagle-sync-diff-current-full.md
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --evidence-diff reports/eagle-sync-diff-current-full.json --accept-safe-suggestions --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md
```

Result:

- `npm run preflight` passes; it runs the CLI syntax check, Node tests, schema readiness check, optional prepared-batch execution-plan refresh, refreshed workflow status report, and refreshed audit bundle.
- Latest `npm run preflight` passed on 2026-05-26 after the OpenRouter execution and write-guard/status updates: 162 Node tests pass, schema safety dry-run passes, the proposal execution plan remains no-call/no-write, and status/audit bundle were regenerated.
- CLI syntax check passes.
- Taxonomy JSON parses.
- Generated schema and migration match, including role-aware `safe_tags`/`review_tags` in `eagle_item_search`.
- Supabase schema safety passes locally: 9/9 public workflow tables have RLS, 2/2 workflow views use `security_invoker`, and 0 `security definer` blocks are present.
- `review-export` regenerates the editable JSON review packet and Markdown review sheet. The current Codex visual batch packet is image-aware:
  - `reports/eagle-review-packet-codex-visual-batch-002-reviewed.json`
  - `reports/eagle-review-packet-codex-visual-batch-002-reviewed.md`
- Codex visual batch 002 has 3 reviewed proposals ready for apply dry-run and 0 proposal quality errors.
- Local search can find retained review-only tags such as `railing` while labeling them separately from reviewed safe tags.
- Real `apply --apply` now re-reads current Eagle tags before writing and merges reviewed safe additions into the live tag set. It also refuses to run while drift review decisions are pending by default. This prevents stale dry-run plans from overwriting human tags added after review or acting on unresolved Eagle/Supabase drift.
- `status` regenerates a no-write workflow status report. Current next actions are: review cleanup impact/image sheet, review and feed back curated edits for `reports/eagle-ai-proposal-run-description-gaps-executed.json`, and apply the Supabase workflow schema when `SUPABASE_DB_URL` exists.
- `status` and `audit-bundle` keep the executed proposal review lane separate from the prepared OpenRouter source/manifest/execution-plan lane, so the prepared batch remains auditable without asking to re-run it.
- `audit-bundle` now includes machine-readable write guard checks. Current proposal apply is blocked because 12 proposal items need human review and no current apply plan exists; cleanup apply is dry-run verified but real cleanup is blocked because the current plan is suggested-preview only with 134 grouped operations still needing review; Supabase publish is blocked by missing `SUPABASE_DB_URL`.
- `taxonomy-suggest` regenerates a clearer candidate report: high-count variants such as `dark`, `Winamp`, `Interiors`, and `film_still` are shown as controlled normalizations, not unresolved promotion work.
- `tag-inventory` writes the existing metadata audit surface. It groups current Eagle tags into controlled, normalization, low-signal, compound/prefixed, and unmapped buckets with examples, and keeps the operating recommendation explicit: preserve the baseline, clean/enrich deliberately, do not wipe and start fresh.
- `description-audit` writes the annotation audit surface. It separates usable descriptions from missing, thin, source-like, and overly long descriptions, and keeps the operating recommendation explicit: preserve existing descriptions and only generate/replace through proposal/review artifacts.
- `enrichment-plan` writes the ranked no-write enrichment surface. It currently points at the prepared exact-ID description-gap batch, then composition, weak descriptions, subject, domain, and style.
- `cleanup-plan` creates a no-write review artifact for legacy tag cleanup. The current plan covers the 100 lowest-scoring cleanup candidates, with 303 proposed operations, zero Eagle writes, and per-operation pending decisions. It separates 169 low-risk canonical replacements from 134 manual-review/destructive operations.
- `cleanup-plan --approve-low-risk` has been run into `reports/eagle-cleanup-plan-reviewed-low-risk.json`, approving only taxonomy-controlled replacements and leaving 134 manual/destructive operations pending.
- `cleanup-review --include-images` has been run into `reports/eagle-cleanup-review-groups-current.json`, grouping the 134 remaining manual operations into 12 recurring decisions with taxonomy-backed suggested edits, review questions, approve/reject/edit effects, and 59/59 local image-backed sample items. It now surfaces 5 in-sheet review warnings across 2 broad-change groups, including the `Creature/Clothing` edit affecting 47 items and the `light` removal affecting 30 items. The Markdown now reflects copied preview decisions instead of always showing `pending`. Edit `group_decisions` there, then pass it to `cleanup-plan --edits`.
- `cleanup-review --include-images --accept-suggestions` has also produced `reports/eagle-cleanup-review-suggested-current.json`. Passing that into `cleanup-plan --approve-low-risk --edits` creates `reports/eagle-cleanup-plan-suggested-preview.json`; this is preview-only and refused by real cleanup writes.
- `cleanup-impact` has been run into `reports/eagle-cleanup-impact-suggested-preview.json/.md`; status now points there as the safer review surface before any human-approved cleanup plan is made. It includes `real_apply_ready`, required actions, and a checklist for broad tag changes.
- `cleanup-plan --edits` now validates edited cleanup decisions without writes, recomputes approved add/remove previews, and reports approved, rejected, edited, and pending operation counts. `--approve-low-risk` can intentionally pre-approve taxonomy-controlled replacements in the no-write artifact while leaving manual/destructive work pending.
- `cleanup-apply` now creates dry-run apply plans from reviewed cleanup decisions. The current low-risk dry-run plans 56 items, 165 tag additions, and 169 tag removals, with 134 pending manual decisions still unapplied. Real cleanup writes require `--apply --cleanup-plan path`, refuse pending drift decisions, refuse pending cleanup decisions by default, re-read current Eagle tags before updating, and record removed tags in apply logs for Supabase history.
- `schema-apply` confirms the migration matches generated schema but cannot apply without `SUPABASE_DB_URL`.
- The latest generated `status` report says reviewed Eagle apply readiness is yes, but write guard checks still block real proposal and cleanup writes until review is complete. Doctor/status JSON stores only response shape summaries and redacts sensitive Eagle app response keys.
- Latest active drift report is `reports/eagle-sync-diff-api-current.json`: 0 added, 8 removed, 1 changed, 7,964 unchanged. It was produced from live paginated Eagle Web API V2 after fixing API item pagination.
- Latest full evidence drift report is `reports/eagle-sync-diff-current-full.json`: 1,577 added deleted/history rows, 0 removed, 9 changed, 7,964 unchanged. It supports the no-write drift review decisions in `reports/eagle-drift-review-current.json`, which now has 0 pending decisions.
- `ai-sandbox` targeted bridge tests pass:
  - `tests/eagle-metadata-panel.test.js`
  - `tests/route-modules.test.js`
  - `tests/studio-api-clients.test.js`
  - `tests/studio-app.test.js`
  - `tests/studio-route-registry.test.js`
- `ai-sandbox` typecheck passes.
- `ai-sandbox` production build passes.
- Full `ai-sandbox` suite currently has one unrelated existing path-normalization failure in `tests/tenant-policy.test.js` on macOS `/private/var` vs `/var`.

## Next Best Steps

1. Run `npm run status` whenever re-entering the project; it shows the latest safe next actions.
2. Review `reports/eagle-cleanup-impact-suggested-preview.md` and the image-backed `reports/eagle-cleanup-review-groups-current.md` as previews, then make deliberate edits in `reports/eagle-cleanup-review-groups-current.json` and run `node bin/eagle-kit.js cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-groups-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md`.
3. Run `node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-reviewed.json` to simulate the fully reviewed cleanup changes without writing to Eagle.
4. Review `reports/eagle-proposal-execution-plan-current.md`; if `OPENROUTER_API_KEY` is available, run the exact `--from-prepared` description-gap command shown there or by `npm run status`. If using direct Gemini instead, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`.
5. Without OpenRouter, repeat the Codex/manual visual batch pattern on another small weak-item group and keep apply dry-run.
6. Export an image-aware review packet for each tiny batch, edit the packet's `edits` array, then feed it back through `review --edits`.
7. Add `SUPABASE_DB_URL` to `.env` using the Supabase Postgres/session-pooler connection string, then run `node bin/eagle-kit.js schema-apply --apply`.
8. Re-run `node bin/eagle-kit.js doctor` and confirm all workflow tables/views are ready.
9. Run `node bin/eagle-kit.js sync --source files --limit 1000000 --page-size 500 --write` when ready to refresh the Supabase mirror from the current local Eagle library, including deleted-state rows.
10. Run dry-run publish payloads for taxonomy, audit, the reviewed proposal sample, and the apply-log sample.
11. Use the References tab Eagle Metadata panel for a first read-only review/search loop.
   - The API bridge reads `EAGLE_KIT_PATH` or sibling `../eagle-kit`.
   - The panel lives in `ai-sandbox/studio/js/eagle-metadata-panel.js`.
   - It can refresh workflow status, show review candidates, and search enriched metadata.
   - It still does not write to Eagle or Supabase.

## Cautions

- Do not commit `.env` or `.venv`.
- Keep service-role keys local/server-only.
- Do not expose local Eagle paths or Eagle token in browser code.
- Do not run `apply --apply` until reviewed proposals are trusted.
- Do not remove or rename existing Eagle tags in the first cleanup pass; keep the first real apply additive.
