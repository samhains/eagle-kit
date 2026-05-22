# First-Pass Goal

Build a conservative but comprehensive base layer for navigating the Eagle library.

## Outcomes

- Supabase mirrors Eagle item metadata without changing Eagle.
- Existing metadata is audited for findability, facet coverage, weak tags, missing descriptions, and duplicate/generic tags.
- A versioned taxonomy turns loose tags into stable facets.
- Gemini 3.5 Flash proposes concise visual descriptions, tags, and facets.
- Enrichment writes proposals/results to Supabase first; Eagle writes remain opt-in.
- Reverse image search is supported through `pgvector` image embeddings and an ai-sandbox compatibility layer.
- Image embeddings can be populated with `tools/embed-eagle-assets.py` on a machine that can read the synced Eagle file paths.
- ai-sandbox remains the preferred local UI shell because it already has tabs and a find-similar route.

## Tabs To Expose In UI

- Audit: metadata health, weak areas, top unmatched tags, review queue.
- Enrich: batch queue, confidence gates, proposal review, apply status.
- Search: text/tag/facet search over `eagle_assets`.
- Similar: reverse image search using selected/uploaded image embeddings.

## Conservative Defaults

- Do not overwrite existing Eagle metadata.
- Do not write AI metadata to Eagle without `--apply`.
- Auto-apply only high-confidence metadata after review gates.
- Keep all proposals and audit reports in Supabase for traceability.
