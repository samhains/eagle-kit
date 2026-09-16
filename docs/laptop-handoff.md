# Laptop Handoff

Use this when moving the workflow to a machine with the current Eagle library.

## Setup

```sh
git clone git@github.com:samhains/eagle-kit.git
cd eagle-kit
npm install
cp .env.example .env
```

Fill in the local values in `.env`:

```sh
EAGLE_LIBRARY_PATH=/path/to/Your.library
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

Add these only when you are ready for live model/schema work:

```sh
OPENROUTER_API_KEY=
SUPABASE_DB_URL=
```

`OPENROUTER_API_KEY` enables live OpenRouter/Gemini proposal execution. `SUPABASE_DB_URL` enables applying the workflow schema with `schema-apply --apply`.

## First Check

Open Eagle, then run the safe readiness checks:

```sh
npm run status
npm run audit:bundle
npm run preflight
```

If `status` says the Eagle Web API response shape is unexpected, keep `apply` dry-run only until Eagle 4.0 Build 21+ Web API V2 is enabled or `EAGLE_BASE_URL` points at the real Web API server, usually `http://localhost:41595`.

## Preserve And Audit

Refresh the no-write baseline and audit:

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

The cleanup plan is a review artifact only. It separates low-risk canonical replacements from manual-review removals or split decisions, and does not write to Eagle.
After editing cleanup decisions, validate the reviewed cleanup artifact without writes:

```sh
node bin/eagle-kit.js cleanup-plan --edits reports/eagle-cleanup-plan-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md
```

Then simulate reviewed cleanup changes without writes:

```sh
node bin/eagle-kit.js cleanup-apply --cleanup-plan reports/eagle-cleanup-plan-reviewed.json
```

If `sync-diff` reports drift, review the drift report before enrichment and refresh the Supabase mirror only after confirming the local Eagle changes are expected.
Use `node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md` to turn drift into pending decisions.
Pending drift decisions block `sync --write`, live `propose --execute`, and real `apply --apply` by default. Use `--allow-pending-drift` only when intentionally overriding that gate.
After editing decisions in the drift review JSON, run `node bin/eagle-kit.js drift-review --diff reports/eagle-sync-diff-api-current.json --edits reports/eagle-drift-review-current.json --out reports/eagle-drift-review-current.json --markdown-out reports/eagle-drift-review-current.md` to validate the decisions and refresh the pending count.

Before cleanup or larger enrichment, keep the existing metadata audit visible:

```sh
node bin/eagle-kit.js tag-inventory
node bin/eagle-kit.js description-audit
node bin/eagle-kit.js enrichment-plan
```

These write `reports/eagle-tag-inventory-current.json/.md`, `reports/eagle-description-audit-current.json/.md`, and `reports/eagle-enrichment-plan-current.json/.md`. They are read-only and answer the preserve-vs-start-fresh question with evidence: keep the audited baseline, then review normalizations, low-signal tags, compound tags, unmapped tags, missing descriptions, weak/source-like descriptions, and ranked proposal batches deliberately.

## Proposal And Review

Prepare prompts without calling a model:

```sh
node bin/eagle-kit.js enrichment-plan
node bin/eagle-kit.js propose --limit 25 --include-images
node bin/eagle-kit.js proposal-manifest --proposals reports/proposals.json --include-image-previews
node bin/eagle-kit.js proposal-execution-plan --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json
```

`proposal-manifest` is the pre-execution audit sheet for prepared AI batches. It shows prompt hashes/sizes, missing facets, audit issues, current tags, and local image availability without calling OpenRouter or writing Eagle/Supabase metadata. `--include-image-previews` adds local image embeds and prompt previews to the Markdown so the batch can be inspected visually first.

`proposal-execution-plan` is the no-call readiness check immediately before live execution. It writes a JSON/Markdown report with prepared-run validation, manifest validation, drift status, intended output path, and credential blockers.

Run a tiny live OpenRouter/Gemini batch only after `OPENROUTER_API_KEY` is configured:

```sh
node bin/eagle-kit.js propose --execute --from-prepared reports/eagle-ai-proposal-run-description-gaps-prepared.json --manifest reports/eagle-proposal-manifest-current.json --out reports/eagle-ai-proposal-run-description-gaps-executed.json
```

Prefer `--from-prepared` once a batch has a manifest, because it executes the audited prompt/image bundle instead of rebuilding the batch from the latest audit. The matching manifest is required by default and checks source path, item count/order, prompt hashes, and missing image status.

Without a provider key, a Codex/human visual pass can still enter the same no-write review loop:

```sh
node bin/eagle-kit.js manual-propose --input reports/eagle-manual-observations-search-eval-targets.json --out reports/eagle-ai-proposal-run-codex-visual-search-eval-targets.json
node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-codex-visual-search-eval-targets.json --approve-safe --out reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json
node bin/eagle-kit.js apply --proposals reports/eagle-ai-proposal-run-codex-visual-search-eval-targets-reviewed.json
```

Use the proposal path shown by `npm run status`:

```sh
node bin/eagle-kit.js proposal-report --proposals reports/proposals.json
node bin/eagle-kit.js review-export --proposals reports/proposals.json --include-images --out reports/review-packet.json --markdown-out reports/review-packet.md
node bin/eagle-kit.js review --proposals reports/proposals.json --edits reports/review-packet.json
node bin/eagle-kit.js apply --proposals reports/proposals-reviewed.json
```

The local report/review/dry-run commands can omit `--proposals` to use the latest proposal run. `apply` is dry-run unless `--apply` is passed. Real Eagle writes require an explicit `--proposals` path, approved proposals, and a ready Eagle Web API. The apply step re-reads current Eagle tags before writing and only adds reviewed safe tags.

## Local Search

Build the read-only local search index before opening the UI bridge or doing handoff review:

```sh
node bin/eagle-kit.js search-index
node bin/eagle-kit.js search-eval
node bin/eagle-kit.js search "warm lighting"
node bin/eagle-kit.js search "runway" --review-tag runway --limit 5
```

`search-index` writes `reports/eagle-search-index-current.json` and `.md`. By default, `search`, `search-index`, and `search-eval` merge all non-fixture reviewed proposal runs so older curated batches remain searchable after a new batch is reviewed. Pass `--proposals path1,path2` to audit an explicit subset, or `--no-proposals` for baseline-only search. `search-eval` writes `reports/eagle-search-eval-current.json` and `.md` from the query suite in `metadata/search-eval-queries.json`. Neither writes to Eagle or Supabase.

For a single review front page, run:

```sh
node bin/eagle-kit.js audit-bundle
```

It writes `reports/eagle-audit-bundle-current.json` and `.md` with the current safety gates, audit metrics, search quality, cleanup risk, proposal state, next review actions, and artifact paths. It is read-only.

## Supabase Workflow

Check the migration:

```sh
npm run schema:check
```

Apply it only after adding `SUPABASE_DB_URL` or `DATABASE_URL`:

```sh
node bin/eagle-kit.js schema-apply --apply
```

Publish remains dry-run unless `--write` is passed:

```sh
node bin/eagle-kit.js publish --kind taxonomy
node bin/eagle-kit.js publish --kind audit --summary-only
node bin/eagle-kit.js publish --kind proposals --proposals reports/proposals-reviewed.json
node bin/eagle-kit.js publish --kind apply-log --apply-log reports/eagle-apply-plan-reviewed.json
```

Use `--write` only after `doctor` shows the workflow tables/views are ready.
