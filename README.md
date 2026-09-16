# eagle-kit

`eagle-kit` is the local metadata brain for the Eagle reference library.

It preserves the current Eagle/Supabase baseline, audits tag and description quality, proposes structured AI metadata, and keeps Eagle writes behind explicit human review. Eagle remains the source of truth for files and visible tags; Supabase is the durable audit/search/proposal history layer.

The default workflow is no-write. Commands that can write to Eagle or Supabase require explicit flags such as `--apply` or `--write`.

## Quick Start

```sh
npm install
cp .env.example .env
npm run status
```

Use `status` as the main entrypoint. It summarizes readiness, latest artifacts, audit quality, proposal/review/apply state, and the next safe actions.
Use `audit:bundle` when you want the audit trail in one place; it now includes write guard checks, a trust checklist, artifact provenance warnings, and artifact fingerprints so the exact report files behind the bundle can be audited for staleness or accidental swaps.

```sh
npm run doctor        # live readiness gates
npm run status        # current workflow state
npm run audit:bundle  # one read-only audit front page
npm run preflight     # syntax, tests, schema check, execution plan, status, audit bundle
npm test              # node test suite
npm run check         # CLI syntax check
npm run schema:check  # migration/readiness dry run
```

## Current Live Gates

As of the latest local status:

- Local metadata-file fallback is ready through `EAGLE_LIBRARY_PATH`.
- Supabase `public.eagle_items` is ready.
- The new Supabase workflow tables/views still need the migration applied with `SUPABASE_DB_URL` or `DATABASE_URL`.
- The pending Supabase workflow migration passes the local schema safety audit: 9/9 public workflow tables have RLS enabled, 2/2 workflow views use `security_invoker`, and no `security definer` blocks are present.
- `OPENROUTER_API_KEY` is not persistently configured in `.env`, so future live OpenRouter/Gemini proposal execution is blocked until a key is provided again. The prepared description-gap batch has been executed once through OpenRouter/Gemini 3.5 Flash as a no-write proposal artifact.
- The local metadata-file fallback is ready even when Eagle's Web API is not reachable. Real Eagle writes require `doctor` to show a ready Eagle Web API V2 endpoint, an explicit reviewed proposal path, and `--apply`.
- The current Eagle/Supabase drift review has 0 pending decisions. Active drift is backed by a full local-file evidence diff: 8 active removals are confirmed as `is_deleted=true`, and 1 annotation-only change is accepted in the no-write review artifact.
- Low-risk legacy tag cleanup has been pre-approved in a no-write artifact. The dry-run cleanup apply plan currently covers 56 items, with 165 tag additions and 169 tag removals, while 134 manual/destructive cleanup decisions remain pending.
- The remaining 134 manual cleanup decisions are grouped into 12 recurring review groups in `reports/eagle-cleanup-review-groups-current.md`, with suggested decisions, review questions, decision effects, 59 local image-backed sample items, and 5 in-sheet warnings across 2 broad-change groups.
- A suggested cleanup preview has been generated at `reports/eagle-cleanup-plan-suggested-preview.md` and dry-run at `reports/eagle-cleanup-apply-plan-suggested-preview.json`. Real cleanup writes refuse suggested-preview plans.
- `reports/eagle-cleanup-impact-suggested-preview.md` summarizes that suggested preview and flags broad additions/removals before any human-approved cleanup plan is made.
- `reports/eagle-tag-inventory-current.md` audits the existing Eagle-visible tag vocabulary before cleanup or enrichment. It recommends preserving the current baseline rather than wiping tags, with 9,755 unique normalized tag entries and a review/normalization queue for high-impact legacy tags.
- `reports/eagle-description-audit-current.md` audits existing annotations/descriptions. It recommends preserving usable annotations, shows 1,165 missing descriptions, 1,323 weak/thin/source-like descriptions, and 6,650 usable descriptions.
- `reports/eagle-enrichment-plan-current.md` ranks the next no-write enrichment work from the audit evidence. The current plan has 7 batches, including 6 proposal batches; the top batch generates missing visual descriptions before any OpenRouter call.
- The first Codex visual metadata pass over the search-eval target batch is reviewed but still no-write: `reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json` contains 12 approved proposals, and `reports/eagle-apply-plan-codex-visual-search-eval-targets-reviewed.json` is a dry-run apply plan only.
- The current local search index reads all non-fixture reviewed proposal runs by default, with newer reviewed proposals superseding older reviewed metadata for the same item. It has 7,973 documents, 19 reviewed enriched items, 2 retained review-only tag items, and 6,718 faceted items.
- The current search evaluation has 8 checks passing and 0 warnings, including `warm lighting`, review-only `runway`, and `cyber reality`.
- The prepared OpenRouter description-gap batch has a no-write manifest at `reports/eagle-proposal-manifest-current.md`, showing 12 prompts, 12 available local images, prompt hashes, and an image-preview review sheet before model execution.
- `reports/eagle-ai-proposal-run-description-gaps-executed.json` is the executed OpenRouter/Gemini 3.5 Flash proposal run: 12 executed items, 30 safe tags, 110 review tags, 0 blocked tags, and no Eagle/Supabase writes.
- `reports/eagle-proposal-quality-description-gaps-executed.md` and `reports/eagle-review-packet-description-gaps-executed.md` are the current review surfaces for that executed batch: 0 ready for apply dry-run, 12 need human review, 12 editable entries.
- The current audit bundle reports 0 artifact provenance warnings/blockers, plus write guard checks with 7 blockers across 3 blocked write paths.
- `status` keeps executed proposal review evidence and prepared OpenRouter source/manifest/execution evidence visible as separate lanes, so a completed execution does not hide the exact prepared batch it came from or ask to re-run it.

## Safe Workflow

Create or refresh the no-write baseline and audit:

```sh
node bin/eagle-kit.js sync --source auto --limit 1000000 --include-rows
node bin/eagle-kit.js sync-diff --limit 1000000
node bin/eagle-kit.js audit --limit 1000000 --page-size 1000
node bin/eagle-kit.js taxonomy-suggest --min-count 100
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js cleanup-plan --limit 100
```

Prepare proposal-only AI enrichment:

```sh
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js propose --limit 25 --include-images
node bin/eagle-kit.js proposal-manifest --proposals reports/proposals.json --include-image-previews
node bin/eagle-kit.js proposal-execution-plan --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json
```

Call OpenRouter only when `OPENROUTER_API_KEY` is configured:

```sh
node bin/eagle-kit.js propose --execute --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json --out reports/eagle-ai-proposal-run-description-gaps-executed.json
```

Use `--from-prepared` for reviewed prepared batches so the live model call uses the already-audited prompts, item IDs, and image paths instead of rebuilding selection from the latest audit. Manifest validation is required by default; bypass it only with the explicit `--allow-unmanifested` override.

Review before any apply:

```sh
node bin/eagle-kit.js proposal-report --proposals reports/proposals.json
node bin/eagle-kit.js review-export --proposals reports/proposals.json --include-images
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-packet.json
node bin/eagle-kit.js apply --proposals reports/proposals-reviewed.json
```

Replace `reports/proposals.json` with the proposal path shown by `npm run status`.

For local report/review/dry-run commands, `--proposals` can be omitted to use the latest proposal run. A real Eagle write still requires an explicit `--proposals` path plus `--apply`, a ready Eagle Web API, and reviewed approved proposals. Real apply re-reads current Eagle tags before writing so human-added tags are preserved.
Live proposal execution, `sync --write`, and real `apply --apply` refuse to run while a drift review has pending decisions unless `--allow-pending-drift` is passed deliberately.
After editing drift decisions, re-run `drift-review --edits` to validate decisions and refresh the pending count.
When active drift has apparent removals, generate a full local-file evidence diff and let `drift-review` use it before accepting safe suggestions:

```sh
node bin/eagle-kit.js sync-diff --source files --limit 1000000 --include-deleted --out reports/eagle-sync-diff-current-full.json --markdown-out reports/eagle-sync-diff-current-full.md
node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --evidence-diff reports/eagle-sync-diff-current-full.json --accept-safe-suggestions --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md
```

Legacy tag cleanup is also review-first. Edit the cleanup plan's `review_decisions`, then validate it without writing:

```sh
node bin/eagle-kit.js cleanup-plan --edits reports/eagle-cleanup-plan-current.json --out reports/eagle-cleanup-plan-reviewed.json
```

`--approve-low-risk` can pre-approve taxonomy-controlled replacements in the no-write artifact while leaving manual/destructive operations pending. After decisions are reviewed, create a cleanup apply dry-run:

```sh
node bin/eagle-kit.js cleanup-plan --approve-low-risk --out reports/eagle-cleanup-plan-reviewed-low-risk.json --markdown-out reports/eagle-cleanup-plan-reviewed-low-risk.md
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images --out reports/eagle-cleanup-review-groups-current.json --markdown-out reports/eagle-cleanup-review-groups-current.md
node bin/eagle-kit.js cleanup-review --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json --include-images --accept-suggestions --min-confidence 0.55 --out reports/eagle-cleanup-review-suggested-current.json --markdown-out reports/eagle-cleanup-review-suggested-current.md
node bin/eagle-kit.js cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-suggested-current.json --out reports/eagle-cleanup-plan-suggested-preview.json --markdown-out reports/eagle-cleanup-plan-suggested-preview.md
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-reviewed-low-risk.json
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --out reports/eagle-cleanup-apply-plan-suggested-preview.json
node bin/eagle-kit.js cleanup-impact --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --apply-plan reports/eagle-cleanup-apply-plan-suggested-preview.json --out reports/eagle-cleanup-impact-suggested-preview.json --markdown-out reports/eagle-cleanup-impact-suggested-preview.md
```

Real cleanup writes require `cleanup-apply --apply --cleanup-plan path`, resolved drift decisions, and no pending cleanup decisions unless you deliberately pass `--allow-pending-cleanup`. Suggested-preview cleanup plans are refused for real writes even when no decisions are pending. Cleanup impact reports include an apply gate and checklist so broad additions/removals are reviewed before any human-approved cleanup plan is made.

## Metadata Model

Eagle-visible tags stay plain and searchable:

```text
interior, sci-fi interior, neon lighting, concrete, wide shot
```

Internally, proposal and Supabase records keep facets:

```text
subject = interior
setting = sci-fi interior
lighting = neon lighting
material = concrete
composition = wide shot
```

The taxonomy lives in `metadata/taxonomy.json`. It controls safe tags, review-sensitive terms, synonyms, blocked vague tags, and facet mappings.

## Important Artifacts

- `reports/eagle-workflow-status-current.md` — current workflow summary.
- `reports/eagle-audit-bundle-current.md` — one read-only front page for audit metrics, safety gates, the trust checklist, review focus, artifact provenance warnings, artifact paths, and artifact integrity fingerprints.
- `reports/eagle-metadata-audit-*.json` — metadata quality audit.
- `reports/eagle-baseline-snapshot-*.json` — preserved baseline metadata snapshot.
- `reports/eagle-drift-review-*.md` — no-write Eagle/Supabase drift review packets with decisions and supporting evidence.
- `reports/eagle-taxonomy-candidates-current.md` — evidence-based taxonomy candidates.
- `reports/eagle-tag-inventory-current.md` — no-write inventory of current Eagle tags by controlled, normalization, low-signal, compound, and unmapped buckets.
- `reports/eagle-description-audit-current.md` — no-write audit of missing, weak, and usable existing descriptions/annotations.
- `reports/eagle-enrichment-plan-current.md` — ranked no-write proposal/cleanup batches from the current audit evidence.
- `reports/eagle-cleanup-plan-*.md` — no-write legacy tag cleanup review plans, split into low-risk replacements and manual-review removals/splits, with editable decisions and recomputed approved previews.
- `reports/eagle-cleanup-review-groups-*.md` — grouped no-write cleanup review sheets for recurring pending manual decisions, including approve/reject/edit guidance, broad-change warnings, optional local image previews, and faithful copied-decision previews.
- `reports/eagle-cleanup-plan-suggested-preview.md` — no-write preview of suggested grouped decisions; not accepted as a real write source.
- `reports/eagle-cleanup-impact-*.md` — no-write impact/risk summaries for cleanup apply plans.
- `reports/eagle-cleanup-apply-plan-*.json` — dry-run cleanup apply plans from reviewed cleanup decisions.
- `reports/eagle-ai-proposal-run-*.json` — proposal-only enrichment runs.
- `reports/eagle-proposal-manifest-*.md` — no-write prompt/image manifests for prepared AI batches before model execution; pass `--include-image-previews` for an image-aware pre-execution review sheet.
- `reports/eagle-review-packet-*.md` — human review sheets, optionally with image previews.
- `reports/eagle-apply-plan-*.json` — dry-run or real apply logs.
- `reports/eagle-search-index-current.*` — read-only local search index from baseline plus reviewed non-fixture proposal artifacts.
- `reports/eagle-search-eval-current.*` — read-only query-suite evaluation for practical search recall.

## Supabase

Print or refresh the workflow schema:

```sh
node bin/eagle-kit.js schema --print
node bin/eagle-kit.js schema --out supabase/migrations/20260523052815_eagle_metadata_workflow.sql
```

Check/apply the migration:

```sh
node bin/eagle-kit.js schema-apply
node bin/eagle-kit.js schema-apply --apply
```

`schema-apply --apply` requires `SUPABASE_DB_URL` or `DATABASE_URL`. The schema enables RLS and uses security-invoker views for the search/facet surfaces.
The dry-run schema check also audits the migration safety before any database connection is used: all public workflow tables must have RLS enabled, workflow views must be `security_invoker`, and exposed `security definer` blocks are reported.

Publish is dry-run by default:

```sh
node bin/eagle-kit.js publish --kind taxonomy
node bin/eagle-kit.js publish --kind audit --summary-only
node bin/eagle-kit.js publish --kind proposals --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-reviewed.json
```

Use `--write` only after `doctor` shows the workflow tables/views are ready.

## Search

Search locally from the latest baseline plus all non-fixture reviewed proposal metadata:

```sh
node bin/eagle-kit.js search "warm lighting"
node bin/eagle-kit.js search "railing" --review-tag railing --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js search "material reference" --safe-tag "material reference" --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js search-index
node bin/eagle-kit.js search-eval
```

Safe tags and retained review-only tags are displayed separately.
When `metadata/taxonomy.json` is available, search also classifies existing Eagle tags into baseline facets, so filters like `--facet medium:film` work before AI enrichment has covered the item.

`search-index` writes `reports/eagle-search-index-current.json` and `.md` as read-only search artifacts. They include the full local search document set, source artifact paths, top Eagle/safe/review tags, facet counts, and explicit `writes_to_eagle = false` / `writes_to_supabase = false` markers for handoff and UI consumption.
By default, `search` and `search-index` read all non-fixture reviewed proposal runs so older curated batches remain searchable after new batches are created. For the same Eagle item, the newest reviewed proposal supersedes older reviewed proposal metadata so removed review tags do not leak back into search. Pass `--proposals path1,path2` to use explicit runs, or `--no-proposals` for baseline-only search.

`search-eval` runs `metadata/search-eval-queries.json` against the current local index and writes `reports/eagle-search-eval-current.json` plus `.md`. The checks are advisory: low-recall or zero-result queries become enrichment targets instead of failing the workflow.

For review sessions, generate the single audit front page:

```sh
node bin/eagle-kit.js audit-bundle
```

It writes `reports/eagle-audit-bundle-current.json` and `.md`, collecting safety gates, current metadata metrics, search quality, cleanup risk, proposal status, next review actions, artifact provenance warnings, artifact paths, and artifact integrity fingerprints without writing to Eagle or Supabase.

The audit report also includes core facet coverage, so enrichment can target the weakest facets first instead of treating all missing metadata as one flat issue.

Proposal preparation can also target those gaps directly:

```sh
node bin/eagle-kit.js propose --limit 12 --missing-facet composition,lighting --include-images
```

The current reviewed first pass was produced without a provider key by importing Codex visual observations through the same gates:

```sh
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations-search-eval-targets.json
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-codex-visual-search-eval-targets.json --approve-safe
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json
```

## Legacy MCP Adapter

This repo still includes the original Python Eagle client and MCP stdio adapter:

- `eagle_kit` — reusable Python client library for Eagle's HTTP API.
- `eagle-mcp` — MCP server exposing Eagle tools over stdio.

Install the Python adapter if needed:

```sh
pip install -e .[mcp,env]
python -m eagle_mcp.mcp_server
```

The metadata workflow above is currently the primary path for library audit, enrichment, review, and search.

## Documentation

- `docs/current-handoff.md` — latest working state and next steps.
- `docs/eagle-metadata-system-plan.md` — full architecture and metadata plan.
- `docs/project-plan.md` — phase plan for the current workflow.
- `docs/laptop-handoff.md` — safe setup/runbook for moving the workflow to another machine.
- `docs/changelog.md` — notable changes.
