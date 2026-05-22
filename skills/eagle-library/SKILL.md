---
name: eagle-library
description: Use this when interacting with a local Eagle image or asset library through eagle-kit or Eagle's Web API: checking connection, searching, inspecting selected items, reading item metadata, organizing results, and making cautious tag or annotation updates while preserving existing metadata.
---

# Eagle Library

Use the local `eagle-kit` CLI as the default execution layer:

```sh
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js check
```

## Workflow

1. Check the Eagle API before assuming the library is reachable.
2. Prefer reading first: search by query or inspect the current Eagle selection.
3. When a user is curating a visible set, prefer `selected` over broad search.
4. Preserve existing tags, annotations, folders, URLs, and names unless the user asks to replace them.
5. For writes, do a dry run first when the operation affects more than a handful of items.

## Common Commands

```sh
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js check
scripts/sync-local-eagle.sh --check-only
scripts/sync-local-eagle.sh --limit 1000000 --page-size 200
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js audit --limit 1000000 --page-size 500
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js search --query "interior" --limit 20
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js selected --limit 50
```

## API Notes

- Eagle local API default: `http://localhost:41595`.
- Eagle Web API V2 is preferred for app, library, item query, item get, and item update calls.
- Localhost requests do not need an Eagle token.
- If Eagle is open but unreachable, ask the user to enable the local API in Eagle's Developer/API settings.

## When Metadata Needs Vision

Use the `eagle-metadata` skill for AI tagging, image descriptions, and searchability improvement.
