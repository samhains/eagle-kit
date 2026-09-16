# Eagle Metadata Audit Bundle

Generated: 2026-05-26T04:47:22.425Z
Dry run: yes
Writes to Eagle: no
Writes to Supabase: no

## Current Metrics

- Active items: 7973
- Average metadata score: 71/100
- Untagged items: 996
- Missing descriptions: 1165
- Missing core facets: 7972
- Existing tag inventory: 9755 unique entries; 9565 review entries (57693 assignments)
- Description audit: 1165 missing; 1323 weak; 6650 usable
- Enrichment plan: 7 batches; 6 proposal batches
- Proposal execution plan: ready no; 1 blockers
- Search documents: 7973
- Reviewed enriched items: 19
- Review-tagged search items: 2
- Search eval: 8 pass, 0 warnings
- Cleanup impact: 8 warnings, 1 blockers
- Cleanup grouped review: 5 in-sheet warnings across 2 broad-change groups
- Write guards: 7 blockers across 3 blocked paths
- Artifact provenance: 0 warnings, 0 blockers

## Safety Gates

| Gate | Ready | Detail |
| --- | --- | --- |
| Baseline audit | yes | Supabase mirror can be audited. |
| Proposal preparation | yes | Prompt/proposal artifacts can be prepared locally. |
| Live AI execution | no | Blocked by missing OPENROUTER_API_KEY. |
| Reviewed Eagle apply | yes | Available only with reviewed proposals, explicit paths, resolved drift, and --apply. |
| Supabase workflow publish | no | Blocked by missing SUPABASE_DB_URL. Schema safety: ready (9/9 RLS tables, 2/2 security-invoker views). |

## Milestones

- Baseline preserved: done. 7973 rows captured.
- Existing metadata audited: done. Score 71/100; 996 untagged; 1165 missing descriptions.
- Taxonomy candidates reviewed: done. 0 promote/map candidates; 2 blocked/vague; 1 split/prefixed.
- Eagle/Supabase drift reviewed: done. 0 pending drift decisions; 8 high risk.
- Proposal/review/apply dry-run loop: needs work. 12 proposal items; 0 ready; 0 dry-run apply items.
- Search quality checked: done. 8/8 search checks pass; 0 warnings.
- Legacy cleanup reviewed: needs review. 8 impact warnings; 1 blockers; 5 in-sheet review warnings across 2 broad-change groups; 59/59 sample images; suggested preview yes.

## Write Guard Checks

| Write Path | Status | Evidence | Required Gate | Next Step |
| --- | --- | --- | --- | --- |
| proposal apply | missing | No current proposal apply plan proves dry-run/no-write state. | Real writes still require explicit --apply and an explicit reviewed proposal path. | Create a dry-run apply plan from the reviewed proposal run. |
| proposal apply --apply | blocked | Reviewed proposal quality or apply plan is missing; 12 proposal items still need human review; Latest proposal apply plan is not proven dry-run/no-write | Ready Eagle Web API, explicit reviewed proposal path, resolved drift, reviewed safe tags, and --apply. | Resolve blockers before attempting real proposal apply. |
| cleanup apply | verified | 100 planned cleanup item(s); suggested preview yes; dry_run=true; writes_to_eagle=false; writes_to_supabase=false. | Real cleanup writes require a human-reviewed cleanup plan, resolved drift, and --apply. |  |
| cleanup apply --apply | blocked | Cleanup plan/apply/impact artifact is suggested-preview only; 134 grouped cleanup operations still need review; 1 cleanup impact blockers remain | Ready Eagle Web API, non-preview cleanup plan, no pending cleanup/drift decisions, reviewed broad changes, and --apply. | Review cleanup warnings/groups and regenerate a human-reviewed cleanup plan before real cleanup apply. |
| publish --write | blocked | Missing SUPABASE_DB_URL | Workflow migration applied, schema safety passing, service-role/server credentials only, and --write. | Apply the workflow schema after configuring the database URL. |

## Trust Checklist

| Requirement | Status | Evidence | Next Step |
| --- | --- | --- | --- |
| Preserve the current Supabase/Eagle metadata baseline before enrichment. | done | 7973 baseline rows and 7973 active audited items. |  |
| Audit existing Eagle-visible tags instead of wiping them. | done | 9755 unique tag entries; 57693 assignments in review/normalization queues; no writes. |  |
| Audit existing descriptions and preserve usable annotations. | done | 6650 usable, 1165 missing, 1323 weak; no writes. |  |
| Keep AI metadata faceted and taxonomy-controlled before Eagle-visible tags are applied. | done | 0 promote/map candidates; 2 blocked/vague; 1 split/prefixed. |  |
| Resolve Eagle/Supabase drift before mirror refresh, model execution, or real apply. | done | 0 pending drift decisions; 8 high risk; no writes. |  |
| Prepare OpenRouter/Gemini enrichment as audited proposals before any model call. | done | 12 prepared items; manifest has 12 prompts and 12/12 images; execution plan is no-call/no-write. |  |
| Use current image-capable OpenRouter model execution only when credentials are present. | blocked | Blocked by missing OPENROUTER_API_KEY. | Set OPENROUTER_API_KEY before running propose --execute. |
| Apply only reviewed safe tags, and keep Eagle writes dry-run by default. | missing | Reviewed proposal quality or dry-run apply plan is missing. | Review/edit the latest packet before any real apply. |
| Keep the library searchable from baseline tags plus reviewed proposal metadata. | done | 7973 search documents; 19 enriched; 8/8 search checks pass. |  |
| Keep the Supabase workflow schema safe before apply/publish. | done | 9/9 public tables have RLS; 2/2 views use security_invoker; 0 security definer blocks; migration matches generated schema yes. |  |
| Store durable workflow history in Supabase only after the workflow schema is ready. | blocked | Blocked by missing SUPABASE_DB_URL. Schema safety passes. | Apply the workflow schema after configuring the database URL. |

## Review Focus

1. Review cleanup impact and image-backed cleanup sheet before any real apply
   open reports/eagle-cleanup-impact-suggested-preview.md reports/eagle-cleanup-review-groups-current.md
   Impact report has 8 warnings, including 1 blocker warnings for preview-only state. Also inspect the image-backed grouped review sheet with 59/59 sample images and 5 in-sheet review warnings across 2 broad-change groups, edit reports/eagle-cleanup-review-groups-current.json, then validate with cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-groups-current.json.
2. Review and feed back curated edits
   node bin/eagle-kit.js review --proposals reports/eagle-ai-proposal-run-description-gaps-executed.json --edits reports/eagle-review-packet-description-gaps-executed.json
   Apply only reads curated safe_auto_tags from reviewed proposals.
3. Apply the Supabase workflow schema [blocked: Missing SUPABASE_DB_URL]
   node bin/eagle-kit.js schema-apply --apply
   Workflow tables/views are required before publish --write can store audits, proposals, and apply logs.

## Artifact Map

- snapshot: reports/eagle-baseline-snapshot-2026-05-25T10-47-09-176Z.json
- audit: reports/eagle-metadata-audit-2026-05-25T10-47-09-176Z.json
- drift: reports/eagle-sync-diff-api-current.json
- drift_review: reports/eagle-drift-review-current.json
- taxonomy_suggestions: reports/eagle-taxonomy-candidates-current.json
- tag_inventory: reports/eagle-tag-inventory-current.json
- description_audit: reports/eagle-description-audit-current.json
- enrichment_plan: reports/eagle-enrichment-plan-current.json
- cleanup_plan: reports/eagle-cleanup-plan-suggested-preview.json
- cleanup_review: reports/eagle-cleanup-review-groups-current.json
- cleanup_impact: reports/eagle-cleanup-impact-suggested-preview.json
- cleanup_apply: reports/eagle-cleanup-apply-plan-suggested-preview.json
- proposal: reports/eagle-ai-proposal-run-description-gaps-executed.json
- prepared_proposal: reports/eagle-ai-proposal-run-description-gaps-prepared.json
- proposal_manifest: reports/eagle-proposal-manifest-current.json
- proposal_execution_plan: reports/eagle-proposal-execution-plan-current.json
- proposal_quality: reports/eagle-proposal-quality-description-gaps-executed.json
- review_packet: reports/eagle-review-packet-description-gaps-executed.json
- search_index: reports/eagle-search-index-current.json
- search_eval: reports/eagle-search-eval-current.json

## Artifact Provenance Warnings

- No artifact provenance warnings.

## Artifact Integrity

| Artifact | Generated | Bytes | Writes | SHA-256 |
| --- | --- | ---: | --- | --- |
| snapshot | 2026-05-25T10:47:15.942Z | 29107337 | Eagle no / Supabase no | `ac59c1db74a6` |
| audit | 2026-05-25T10:47:16.029Z | 26844645 | Eagle no / Supabase no | `d92a4455e803` |
| drift | 2026-05-25T10:47:20.272Z | 5879 | Eagle no / Supabase no | `f4818e9462b8` |
| drift_review | 2026-05-25T01:15:31.830Z | 16428 | Eagle no / Supabase no | `f1928771b0c4` |
| taxonomy_suggestions | 2026-05-25T10:47:25.555Z | 66308 | Eagle no / Supabase no | `59f3ed040196` |
| tag_inventory | 2026-05-26T01:27:49.187Z | 18305788 | Eagle no / Supabase no | `ee4e51f5ac40` |
| description_audit | 2026-05-26T01:27:49.339Z | 9589991 | Eagle no / Supabase no | `59ef1b89ff4f` |
| enrichment_plan | 2026-05-26T01:27:59.312Z | 57772 | Eagle no / Supabase no | `dcb61b8da164` |
| cleanup_plan | 2026-05-26T01:31:28.414Z | 599382 | Eagle no / Supabase no | `ca3e09b668eb` |
| cleanup_review | 2026-05-26T01:31:15.287Z | 97042 | Eagle no / Supabase no | `15166e66d336` |
| cleanup_impact | 2026-05-26T01:31:38.320Z | 46519 | Eagle no / Supabase no | `62e2c72bd1d7` |
| cleanup_apply | 2026-05-26T01:31:34.424Z | 110178 | Eagle no / Supabase no | `d164dea047ed` |
| proposal | 2026-05-26T01:21:14.629Z | 233966 | Eagle no / Supabase no | `a72307d1d1cf` |
| prepared_proposal | 2026-05-26T01:21:14.629Z | 155865 | Eagle no / Supabase no | `65e0947fcd6b` |
| proposal_manifest | 2026-05-26T01:21:20.406Z | 23705 | Eagle no / Supabase no | `e8e0f4bd83a5` |
| proposal_execution_plan | 2026-05-26T04:47:20.073Z | 3732 | Eagle no / Supabase no | `5ac3f4bf11e3` |
| proposal_quality | 2026-05-26T03:45:20.583Z | 9621 | Eagle no / Supabase no | `38fd5db0b3ef` |
| review_packet | 2026-05-26T04:15:00.741Z | 40339 | Eagle no / Supabase no | `506514ad17cd` |
| search_index | 2026-05-26T01:27:54.197Z | 20365770 | Eagle no / Supabase no | `a5741c2b14e5` |
| search_eval | 2026-05-26T01:27:59.170Z | 79240 | Eagle no / Supabase no | `5169a6bc9597` |

## Notes

- This bundle is read-only and writes nothing to Eagle or Supabase.
- Use it as the first audit page before reviewing cleanup, proposals, search quality, or publish blockers.
