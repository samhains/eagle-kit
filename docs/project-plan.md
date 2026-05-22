# Eagle Kit Project Plan

## Goal

Create a modular Eagle library system that makes the image library easy to search, audit, enrich, and browse by visual adjacency.

Eagle remains the source of truth for the local files and user-facing library. Supabase becomes the durable metadata/search layer. `eagle-kit` owns sync, schema, audit, enrichment, and embedding/index utilities. `ai-sandbox` can be reused as the tabbed local UI.

## Current Direction

The best place to run the live workflow is the computer where Eagle is open and the current library exists. The local Eagle API is bound to that machine, usually `http://localhost:41595`, so laptop-side sync is the right first operation.

## Phase 1: Local Sync

Run on the Mac with Eagle open:

```sh
scripts/sync-local-eagle.sh --check-only
scripts/sync-local-eagle.sh --schema
scripts/sync-local-eagle.sh --limit 1000000 --page-size 200
```

This mirrors Eagle metadata into Supabase without changing Eagle.

## Phase 2: Audit Existing Metadata

Publish the taxonomy and audit the synced metadata:

```sh
node bin/eagle-kit.js taxonomy --supabase
node bin/eagle-kit.js audit --limit 1000000 --page-size 500 --supabase
```

The audit should report:

- findability score
- missing/thin tags
- missing/thin descriptions
- missing/thin facet coverage
- generic/duplicate tags
- recurring unmatched tags that should tune the taxonomy

Use this before AI enrichment so the scheme can adjust to the real library instead of guessing.

## Phase 3: Conservative Gemini Metadata Pass

Use Gemini 3.5 Flash through OpenRouter:

```sh
scripts/first-pass-metadata.sh --enrich-limit 250 --concurrency 6
```

Defaults are conservative:

- write proposals and normalized metadata to Supabase
- do not write to Eagle unless `--apply` is passed
- gate Eagle writes by confidence/review flags
- preserve existing Eagle tags and annotations

Scale up only after reviewing the first batch:

```sh
scripts/first-pass-metadata.sh --enrich-limit 1000 --concurrency 6
```

## Phase 4: Taxonomy Tuning

After each audit/enrichment batch:

1. Review top unmatched tags.
2. Add synonyms or new facet values to `metadata/taxonomy.json`.
3. Re-run tests.
4. Publish the taxonomy again.
5. Re-audit.

The taxonomy should grow from the library, not from a giant speculative list.

## Phase 5: Reverse Image Search

Apply the main schema and ai-sandbox compatibility SQL:

```sh
node bin/eagle-kit.js schema --print --compat
```

Then index image embeddings on a machine that can read Eagle file paths:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r tools/requirements-embeddings.txt
python tools/embed-eagle-assets.py --limit 100 --dry-run
python tools/embed-eagle-assets.py --limit 1000
```

This populates `eagle_asset_embeddings` for `pgvector` nearest-neighbor lookup.

## Phase 6: UI

Reuse `ai-sandbox` rather than creating a second UI immediately.

Suggested tabs:

- Audit: health score, issue counts, unmatched tags, weak items
- Enrich: proposal queue, confidence, review status, batch controls
- Search: text/tag/facet search over `eagle_assets`
- Similar: reverse image search using `eagle_asset_embeddings`

`docs/ai-sandbox-integration.md` describes the boundary between `eagle-kit` and `ai-sandbox`.

## Conservative Rules

- Never overwrite existing metadata by default.
- Never write AI output to Eagle unless explicitly applying.
- Store proposals and audit history in Supabase.
- Prefer selected-item workflows for human curation.
- Keep APIs modular: Eagle client, Supabase client, taxonomy, audit, enrichment, embeddings.

## Verification

Run before pushing:

```sh
npm test
node --check bin/eagle-kit.js
python3 -m py_compile tools/embed-eagle-assets.py
```

