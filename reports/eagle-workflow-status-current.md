Eagle Metadata Workflow Status
Generated: 2026-05-26T04:47:21.394Z

Readiness
- audit from Supabase mirror: yes
- local Eagle fallback: yes
- prepare proposals: yes
- execute AI (openrouter/google/gemini-3.5-flash): no
- publish workflow to Supabase: no
- apply to Eagle after review: yes

Artifacts
- Baseline snapshot: reports/eagle-baseline-snapshot-2026-05-25T10-47-09-176Z.json
  7973 rows, 7973 active
- Metadata audit: reports/eagle-metadata-audit-2026-05-25T10-47-09-176Z.json
  7973 active, score 71/100, 996 untagged, 1165 missing descriptions
- Drift report: reports/eagle-sync-diff-api-current.json
  0 added, 8 removed, 1 changed, 7964 unchanged
- Drift review: reports/eagle-drift-review-current.json
  9 items, 0 pending, 8 high risk, 0 safe suggestions, no writes
- Taxonomy candidates: reports/eagle-taxonomy-candidates-current.json
  50 controlled normalizations, 2 blocked/vague, 1 split/prefixed, 0 promote/map
- Tag inventory: reports/eagle-tag-inventory-current.json
  9755 unique tag entries, 93809 assignments, 9565 review entries, no writes
- Description audit: reports/eagle-description-audit-current.json
  6808 with descriptions, 1165 missing, 1323 weak, no writes
- Enrichment plan: reports/eagle-enrichment-plan-current.json
  7 batches, 6 proposal batches, 0 search warnings, no writes
- Cleanup plan: reports/eagle-cleanup-plan-suggested-preview.json
  100 items, 303 operations, 0 pending (169 low-risk, 134 manual review), suggested preview yes, dry-run yes
- Cleanup grouped review: reports/eagle-cleanup-review-groups-current.json
  12 groups, 134 pending operations, 134 destructive review, 5 review warnings across 2 broad-change groups, 59/59 sample images, dry-run yes
- Cleanup impact: reports/eagle-cleanup-impact-suggested-preview.json
  100 planned, net tag change 7, 8 warnings (1 blockers), suggested preview yes
- Cleanup apply plan/log: reports/eagle-cleanup-apply-plan-suggested-preview.json
  100 planned, 0 skipped, suggested preview yes, dry-run yes
- Proposal run: reports/eagle-ai-proposal-run-description-gaps-executed.json
  12 items, 12 executed, 0 prepared, status completed
- Prepared proposal run: reports/eagle-ai-proposal-run-description-gaps-prepared.json
  12 items, 0 executed, 12 prepared, status prepared
- Proposal manifest: reports/eagle-proposal-manifest-current.json
  12 items, 12 prompts, 12/12 images available, source reports/eagle-ai-proposal-run-description-gaps-prepared.json, no writes
- Proposal execution plan: reports/eagle-proposal-execution-plan-current.json
  12 items, ready no, 1 blockers, output reports/eagle-ai-proposal-run-description-gaps-executed.json, no writes/no calls
- Proposal quality: reports/eagle-proposal-quality-description-gaps-executed.json
  0 ready, 12 human review, 0 error items
- Review packet: reports/eagle-review-packet-description-gaps-executed.json
  12 items, 12 editable entries, 12 issues
- Apply plan/log: missing
- Search index: reports/eagle-search-index-current.json
  7973 documents, 19 enriched, 19 safe-tagged, 2 review-tagged, 6718 faceted, no writes
- Search evaluation: reports/eagle-search-eval-current.json
  8 queries, 8 pass, 0 warnings (0 low recall, 0 zero result), no writes

Top Audit Issues
- missing_core_facets: 7972
- unmapped_tags: 6893
- normalization_candidates: 6458
- missing_description: 1165
- untagged: 996

Top Missing Facets
- composition: 7716
- subject: 6099
- domain: 5571
- style: 5501
- lighting: 3916

Next Actions
1. Review cleanup impact and image-backed cleanup sheet before any real apply
   open reports/eagle-cleanup-impact-suggested-preview.md reports/eagle-cleanup-review-groups-current.md
   Impact report has 8 warnings, including 1 blocker warnings for preview-only state. Also inspect the image-backed grouped review sheet with 59/59 sample images and 5 in-sheet review warnings across 2 broad-change groups, edit reports/eagle-cleanup-review-groups-current.json, then validate with cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-groups-current.json.
2. Review and feed back curated edits
   node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-description-gaps-executed.json --edits reports/eagle-review-packet-description-gaps-executed.json
   Apply only reads curated safe_auto_tags from reviewed proposals.
3. Apply the Supabase workflow schema [blocked: Missing SUPABASE_DB_URL]
   node bin/eagle-kit.js schema-apply --apply
   Workflow tables/views are required before publish --write can store audits, proposals, and apply logs.
