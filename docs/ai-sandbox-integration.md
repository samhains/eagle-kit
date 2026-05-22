# ai-sandbox Integration

Use `ai-sandbox` as the local UI shell for Eagle browsing instead of creating a second app immediately.

## Why

- It already has a tab configuration system.
- It already has reference/search routes.
- It already has a `find-similar` route and `tools/find-similar.py`.
- `eagle-kit` can stay focused on schema, sync, audit, enrichment, and normalized metadata APIs.

## First Tabs

- Eagle Audit: read `eagle_metadata_audits` and show coverage.
- Eagle Enrich: show `eagle_metadata_proposals`, review status, and batch controls.
- Eagle Search: query `eagle_assets` by tags/facets/full text.
- Similar: reuse ai-sandbox's find-similar flow, backed by image rows in `eagle_asset_embeddings`.

## Compatibility

Run this SQL after the main schema:

```sh
node /Users/owl/Code/eagle-kit/bin/eagle-kit.js schema --print --compat
```

The compatibility file creates:

- `public.eagle_images` view for older ai-sandbox code.
- `public.search_images_by_image_embedding` RPC for the existing reverse-image-search script.

Index embeddings before expecting visual similarity results:

```sh
python /Users/owl/Code/eagle-kit/tools/embed-eagle-assets.py --limit 1000
```

## Boundary

`eagle-kit` owns:

- Eagle local API sync.
- Supabase schema.
- Taxonomy and audit.
- OpenRouter/Gemini enrichment.
- Embedding table/RPC definitions.

`ai-sandbox` owns:

- Tabs and visual review UI.
- Sending selected/uploaded images into similar-image search.
- Human review and curation ergonomics.
