# Eagle Cleanup Impact Report

Generated: 2026-05-26T01:31:38.320Z
Dry run: yes
Writes to Eagle: no
Suggested preview only: yes

## Summary

- planned_count: 100
- skipped_count: 0
- before_tag_total: 732
- after_tag_total: 739
- net_tag_change: 7
- average_before_tags: 7.32
- average_after_tags: 7.39
- add_tag_count: 317
- remove_tag_count: 303
- warnings_count: 8
- blocker_count: 1
- review_warning_count: 7

## Apply Gate

- real_apply_ready: no
- suggested_preview_only: yes
- blocker_count: 1
- review_warning_count: 7

Required actions:
- required: replace_suggested_preview - Create a human-reviewed cleanup plan from deliberate edits before any real cleanup write.
- required: resolve_blockers - Resolve 1 blocker warning(s) before cleanup-apply --apply.
- review: review_broad_changes - Review 7 broad tag change warning(s), especially additions/removals affecting 20+ items.

## Review Checklist

- blocker: suggested_preview_only - This is a suggested preview, not a human-reviewed cleanup plan. Real cleanup writes must refuse it.
- review: broad_additions - Confirm broad additions: creature (47), creature clothing (47), fashion (47), dark palette (29).
- review: broad_removals - Confirm broad removals: Creature/Clothing (47), light (30), dark (29).
- review: highest_churn_items - Spot-check highest-churn items before approving a cleanup plan.
- review: human_reviewed_plan - Use a non-suggested, human-reviewed cleanup plan path for any real cleanup write.

## Warnings

- blocker: suggested_preview_only - This is a suggested preview, not a human-reviewed cleanup plan. Real cleanup writes must refuse it.
- review: broad_addition - Suggested cleanup would add "creature" to 47 items.
- review: broad_addition - Suggested cleanup would add "creature clothing" to 47 items.
- review: broad_addition - Suggested cleanup would add "fashion" to 47 items.
- review: broad_addition - Suggested cleanup would add "dark palette" to 29 items.
- review: broad_removal - Suggested cleanup would remove "Creature/Clothing" from 47 items.
- review: broad_removal - Suggested cleanup would remove "light" from 30 items.
- review: broad_removal - Suggested cleanup would remove "dark" from 29 items.

## Top Added Tags

- creature: 47
- creature clothing: 47
- fashion: 47
- dark palette: 29
- texture: 17
- character: 9
- foliage: 7
- brown: 6
- even lighting: 6
- shape: 6
- soft lighting: 6
- bright lighting: 5
- flower: 5
- video game: 5
- dark grey: 4
- dramatic lighting: 4
- green: 4
- grey: 4
- human: 4
- low key: 4
- production design: 4
- film: 3
- pattern: 3
- screenshot: 3
- yellow: 3

## Top Removed Tags

- Creature/Clothing: 47
- light: 30
- dark: 29
- Lighting and Color: 14
- Textural: 14
- artwork: 9
- Color: 9
- figures: 7
- leaves: 7
- surface: 7
- diffused: 6
- even: 6
- shapes: 6
- flowers: 5
- bright: 4
- cool: 4
- dark gray: 4
- dramatic: 4
- gray: 4
- person: 4
- Set Design: 4
- Video game graphic design: 4
- Cinema: 3
- dark green: 3
- dim: 3

## Operation Groups

- review_compound_or_prefixed_tag: Creature/Clothing [edit] - 47 operations
- review_remove_blocked_tag: light [approve] - 30 operations
- replace_with_canonical: dark [approve] - 29 operations
- review_remove_blocked_tag: Lighting and Color [approve] - 14 operations
- replace_blocked_with_canonical: Textural [approve] - 13 operations
- review_remove_generic_tag: artwork [approve] - 9 operations
- review_remove_blocked_tag: Color [approve] - 8 operations
- replace_with_canonical: figures [approve] - 7 operations
- replace_with_canonical: leaves [approve] - 7 operations
- replace_with_canonical: surface [approve] - 7 operations
- replace_with_canonical: even [approve] - 6 operations
- replace_with_canonical: shapes [approve] - 6 operations
- replace_with_canonical: diffused [approve] - 6 operations
- replace_with_canonical: flowers [approve] - 5 operations
- replace_with_canonical: Video game graphic design [approve] - 4 operations
- replace_with_canonical: person [approve] - 4 operations
- replace_with_canonical: dramatic [approve] - 4 operations
- replace_with_canonical: bright [approve] - 4 operations
- replace_with_canonical: gray [approve] - 4 operations
- replace_with_canonical: dark gray [approve] - 4 operations
- replace_with_canonical: Set Design [approve] - 4 operations
- review_remove_blocked_tag: cool [approve] - 4 operations
- replace_with_canonical: Cinema [approve] - 3 operations
- replace_with_canonical: dark green [approve] - 3 operations
- replace_with_canonical: dim [approve] - 3 operations

## Highest Churn Items

- LVGJYUPK6SA9O: +7 -9, net -2
- LO24LIYAKVSZO: +6 -8, net -2
- LXL457SKJB569: +8 -6, net 2
- LO24LIYACFQ79: +5 -8, net -3
- LO2401K9EALUS: +5 -7, net -3
- LO24N1214RF20: +5 -7, net -2
- LYLDGA14KS6EK: +5 -7, net -3
- LO2401K946A0L: +5 -6, net -1
- LVGLDN8Q3N3MJ: +5 -6, net -1
- LYGYGYN8XN9E5: +5 -6, net -1

## Notes

- This report is read-only and writes nothing to Eagle or Supabase.
- Use it to review the impact of cleanup decisions before creating a human-approved cleanup plan.
