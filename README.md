# eagle-kit

Agent skills and CLI workflows for interacting with a local Eagle asset library.

The repo is organized around practical Eagle skills: find assets, inspect the current selection, preserve and improve metadata, and enrich searchability with vision models when useful. The CLI is the reliable execution layer under those skills.

## Included Skills

- [eagle-library](/Users/owl/Code/eagle-kit/skills/eagle-library/SKILL.md): general Eagle interaction through the local API and CLI.
- [eagle-metadata](/Users/owl/Code/eagle-kit/skills/eagle-metadata/SKILL.md): searchability and AI metadata enrichment workflows.

## Requirements

- Eagle running locally
- Eagle's local API available on `http://localhost:41595`
- Node.js 20+
- `OPENROUTER_API_KEY` for AI enrichment

Eagle Web API V2 requires Eagle 4.0 Build 21 or later. Localhost requests do not need an Eagle token.

## Setup

```sh
cd /Users/owl/Code/eagle-kit
cp .env.example .env
# add OPENROUTER_API_KEY to .env
```

## Core Interactions

```sh
node bin/eagle-kit.js check
node bin/eagle-kit.js skills
node bin/eagle-kit.js search --query interior --limit 10
node bin/eagle-kit.js selected
```

## Sync From The Mac Running Eagle

Run this on the MacBook Air where your current Eagle library lives:

```sh
cd /path/to/eagle-kit
cp .env.example .env
# add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
scripts/sync-local-eagle.sh --check-only
scripts/sync-local-eagle.sh --schema
scripts/sync-local-eagle.sh --limit 1000000 --page-size 200
```

Before the first real sync, paste the SQL from `scripts/sync-local-eagle.sh --schema` into the Supabase SQL editor and run it. The sync mirrors Eagle metadata into Supabase; it does not change your Eagle library.

## Enrich Interiors

Dry run against items that already match a rough interiors query:

```sh
node bin/eagle-kit.js enrich --query "interior OR room OR architecture" --limit 25
```

Apply the tags and annotations to Eagle:

```sh
node bin/eagle-kit.js enrich --query "interior OR room OR architecture" --limit 25 --apply
```

Or enrich the items currently selected in Eagle:

```sh
node bin/eagle-kit.js enrich --selected --limit 25 --apply
```

## What Gets Added

- Plain search tags like `interior`, `living room`, `kitchen`, `bedroom`, `office`, `restaurant`, `retail`, `lobby`, `residential`, `commercial`, and material/style terms when visible.
- A marker tag: `ai:eagle-kit`.
- A short annotation block beginning with `AI description:` so Eagle full-text search has richer text to match.

Existing tags are preserved. Existing annotations are preserved, with the AI block appended once.

## Design Notes

- Read and inspect first; write only when explicitly applying a workflow.
- Prefer acting on selected Eagle items for high-confidence curation.
- Keep raw Eagle API access in `src/`, human/agent workflows in `skills/`, and runnable commands in `bin/`.
