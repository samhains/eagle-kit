---
name: eagle-metadata
description: Use this when improving Eagle asset searchability with tags, annotations, AI vision descriptions, OpenRouter/Gemini enrichment, metadata audits, or selected-item curation. This skill is for adding searchable metadata while preserving existing Eagle metadata.
---

# Eagle Metadata

Use this skill when search terms are missing or weak, such as assets that should match `interior`, `living room`, `kitchen`, `office`, `lobby`, style, material, lighting, or mood terms.

## Workflow

1. Check Eagle connectivity.
2. Work from selected items when the user has Eagle open and is looking at a set.
3. Run enrichment as a dry run first.
4. Review the proposed tags and descriptions.
5. Apply only when the user wants the metadata written back to Eagle.

## Commands

```sh
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js check
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js taxonomy --supabase
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js audit --limit 1000000 --page-size 500 --supabase
scripts/first-pass-metadata.sh --enrich-limit 250 --concurrency 6
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js enrich --selected --limit 25
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js enrich --all --limit 500 --concurrency 6 --supabase
```

Search-driven enrichment:

```sh
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js enrich --query "interior OR room OR architecture" --limit 25
```

## Metadata Rules

- Preserve existing tags and annotations.
- Add plain human search tags, not only namespaced tags.
- Add `ai:eagle-kit` as a provenance marker.
- Keep descriptions short enough to help Eagle full-text search without cluttering notes.
- Do not invent brands, locations, artists, or copyrighted character names from image content.

## OpenRouter

The CLI reads `/Users/owl/Code/eagle-kit/.env`. Set:

```sh
OPENROUTER_API_KEY=
OPENROUTER_MODEL=google/gemini-3.5-flash
```

## Audit First

Use `audit` before AI enrichment and after each batch. Review top unmatched tags; those are the best signal that the taxonomy should gain a synonym or new term.
