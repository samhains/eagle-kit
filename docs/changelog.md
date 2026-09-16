Changelog
=========

All notable changes to this project will be documented here. The format follows Keep a Changelog, and we aim to follow Semantic Versioning.

Unreleased
----------
- Add the no-write Eagle metadata workflow entrypoint, status reports, audit/proposal/review/apply gates, and Supabase workflow schema.
- Add `audit-bundle` / `npm run audit:bundle` as a single no-write audit front page over status, safety gates, cleanup risk, search quality, proposal state, artifact provenance warnings, artifact paths, and artifact integrity fingerprints.
- Make core generated proposal/review/apply/status artifacts expose explicit `generated_at`, `dry_run`, `writes_to_eagle`, and `writes_to_supabase` provenance so audit bundles can prove no-write state instead of inferring it.
- Add a requirement-by-requirement trust checklist to `audit-bundle` so baseline preservation, audits, taxonomy, drift, proposal execution, reviewed apply, search, and Supabase blockers can be audited in one place.
- Add machine-readable write guard checks to `audit-bundle`, covering proposal apply, cleanup apply, and Supabase publish write paths with explicit blockers and required gates.
- Add a no-write Supabase schema safety audit to `schema-apply`, doctor, and audit bundle evidence, checking RLS coverage, security-invoker views, and exposed security-definer blocks before workflow publish.
- Add `npm run preflight` for the syntax check, Node tests, schema readiness check, optional proposal execution-plan refresh, refreshed workflow status report, and refreshed audit bundle.
- Add no-write legacy tag cleanup review plans for controlled replacements, blocked/generic tags, and compound/prefixed tags, with low-risk operations separated from manual-review removals.
- Add editable cleanup-plan decisions so legacy tag cleanup can be approved, rejected, or edited and revalidated without Eagle writes.
- Add grouped cleanup review artifacts with suggested decisions/replacements so recurring pending manual cleanup decisions can be handled by group while preserving item-level operation IDs.
- Add cleanup grouped-review decision prompts/effects and make the Markdown reflect copied preview decisions, so the review sheet is faithful to the editable JSON.
- Add image-backed cleanup grouped review samples via `cleanup-review --include-images`, with sample/image counts surfaced in status and audit bundles and the generated next action opening both the impact report and visual cleanup sheet.
- Add in-sheet cleanup review warnings for broad group additions/removals, surfaced in workflow status and audit bundles before any human-approved cleanup apply.
- Add suggested cleanup preview artifacts and guard real cleanup writes from using preview-only suggested decisions as human approval.
- Add cleanup impact reports that summarize cleanup dry-run effects, broad tag additions/removals, and preview-only blockers.
- Add an explicit cleanup impact apply gate and review checklist so suggested cleanup previews cannot be mistaken for human-approved write plans.
- Add `tag-inventory` as a no-write audit of existing Eagle-visible tags, with a preserve-not-wipe recommendation and review buckets for normalizations, low-signal tags, compound tags, and unmapped tags.
- Add `description-audit` as a no-write audit of existing annotations/descriptions, preserving usable notes while turning missing, thin, source-like, and overly long descriptions into reviewable enrichment targets.
- Add `enrichment-plan` and `propose --ids` so current audit evidence becomes ranked, exact-ID, proposal-only batches before any OpenRouter call.
- Add cleanup apply dry-runs and explicit guarded cleanup writes that preserve current Eagle tags and publish removed-tag history.
- Match proposal quality, review packet, manifest, and apply-plan status artifacts to the active proposal run so stale reviewed batches are not mixed into the current audit trail.
- Add `propose --execute --from-prepared` so live model execution can run an audited prepared proposal artifact without rebuilding prompt selection, with matching manifest validation required by default.
- Execute the prepared description-gap OpenRouter/Gemini 3.5 Flash batch into a no-write proposal artifact, then generate the matching proposal quality report and image-backed review packet.
- Add `search-index` to generate durable no-write local search index JSON/Markdown artifacts for CLI, handoff, and UI bridge consumption.
- Add `search-eval` query-suite reports to measure practical search recall and turn weak searches into enrichment targets.
- Align the `ai-sandbox` Eagle Metadata bridge with the CLI search trust model: all reviewed non-fixture proposal artifacts are searched by default, taxonomy-backed baseline facets are passed through, and safe/review tags stay separated in search results.
- Add a first Codex visual metadata pass for the search-eval target batch, with reviewed no-write proposals, a dry-run apply plan, and refreshed search index/evaluation artifacts.
- Make local search/search-index/search-eval read all non-fixture reviewed proposal artifacts by default so older curated batches remain searchable after new reviewed batches are created.
- Add a second small Codex visual search-gap pass for `cyber reality` and warm-lighting examples, keeping review-sensitive tags separate from safe Eagle-visible tags.
- Add `propose --missing-facet` so AI proposal batches can target weak structured facets such as composition and lighting.
- Add `proposal-manifest` so prepared OpenRouter batches can be audited for prompts, images, missing facets, and audit issues before any model call; add image-preview manifests for visual pre-execution review.
- Add `proposal-execution-plan` as a no-call readiness report for prepared OpenRouter batches, sharing manifest validation with `propose --execute --from-prepared`.
- Keep the latest reviewed proposal run and latest prepared proposal run visible as separate status lanes so review/apply artifacts do not hide pending OpenRouter execution batches.
- Keep reviewed proposal/apply evidence visible even when a prepared OpenRouter batch is regenerated more recently, while still matching manifests/execution plans to the prepared batch.
- Stop recommending re-execution of a prepared batch when the matching executed proposal output is already the current review artifact.
- Add a Codex visual description-gap pass that runs through manual proposals, review packets, proposal quality checks, and dry-run apply while OpenRouter remains key-gated.
- Add regression coverage so optional proposal execution-plan refresh prefers prepared batches over newer reviewed proposal artifacts.
- Promote `sword` into the controlled notable-object taxonomy and finalize the Codex visual description-gap review packet with 4 apply-ready dry-run items.
- Make local search use the newest reviewed proposal as the current enrichment for each Eagle item so older reviewed artifacts cannot reintroduce tags that a later review removed.
- Switch live AI enrichment defaults to OpenRouter with `google/gemini-3.5-flash`; direct Gemini remains optional.
- Make Supabase doctor/status table checks report thrown fetch failures instead of aborting the whole workflow status command.
- Add taxonomy-backed baseline facet classification to local search so existing Eagle tags can be filtered before AI enrichment.
- Add per-facet audit coverage and missing-facet summaries, plus paginated Eagle Web API item fetches for trustworthy full-library drift checks.
- Add no-write drift review packets so Eagle/Supabase additions, removals, and field changes get pending decisions before mirror refresh.
- Gate `sync --write`, live `propose --execute`, and real `apply --apply` behind resolved drift-review decisions unless explicitly overridden.
- Allow drift-review decisions to be edited, validated, and summarized again with `drift-review --edits`.
- Add `drift-review --evidence-diff` and safe-suggestion acceptance so active removals can be resolved only when a full local-file diff confirms Eagle marked them `is_deleted=true`.
- Update the laptop handoff to use the current reviewed proposal workflow instead of older helper scripts.

0.1.0 - 2025-09-15
------------------
- Introduce `eagle_kit` core library (reusable Eagle HTTP API client):
  - `EagleClient` with folders, items, item info, thumbnails, and stats
  - Typed models: `EagleFolder`, `EagleItem`, `EagleStats`
  - Env-based config via `EAGLE_BASE_URL` and `EAGLE_TOKEN`
- Refactor MCP server to use the core library (`eagle_mcp.mcp_server` depends on `eagle_kit`)
- Add `mcp_stdio_client.py` example implementing correct MCP stdio framing (Content-Length)
- Add `pyproject.toml` for packaging with optional extras: `[mcp]`, `[env]`
- Update README to emphasize modular usage and optional MCP adapter
- Update MCP client bug report with root-cause (framing mismatch) and guidance
