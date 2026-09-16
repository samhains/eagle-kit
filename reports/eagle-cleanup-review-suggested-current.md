# Eagle Cleanup Grouped Review

Generated: 2026-05-26T01:31:23.852Z
Cleanup plan: 2026-05-25T10:47:32.628Z
Taxonomy: 0.3.4
Dry run: yes
Writes to Eagle: no
Suggested preview only: yes

## Summary

- group_count: 12
- pending_operation_count: 134
- destructive_review_count: 134
- review_warning_count: 5
- broad_change_group_count: 2
- sample_count: 59
- sample_image_count: 59
- review_compound_or_prefixed_tag: 49
- review_remove_blocked_tag: 62
- replace_blocked_with_canonical: 14
- review_remove_generic_tag: 9

## How To Review

- Open the JSON version of this file and edit `group_decisions`.
- Set `decision` to `approve` to use the listed add/remove tags, `reject` to preserve current Eagle tags, or `edit` to change `add_tags`/`remove_tags` deliberately.
- Keep suggested-preview files as preview-only; create a deliberate human-reviewed cleanup plan before any real cleanup write.
- Validate reviewed decisions with `node bin/eagle-kit.js cleanup-plan --approve-low-risk --edits reports/eagle-cleanup-review-groups-current.json --out reports/eagle-cleanup-plan-reviewed.json --markdown-out reports/eagle-cleanup-plan-reviewed.md`.

## Groups

### review_compound_or_prefixed_tag: Creature/Clothing

Operations: 47
Items: 47
Decision: edit
Recommended: review
Suggested: edit (75% confidence)
Allowed: approve, reject, edit
Question: Should "Creature/Clothing" be replaced with creature clothing, creature, fashion across this group?
Add tags: -
Remove tags: Creature/Clothing
Suggested add tags: creature clothing, creature, fashion
Suggested remove tags: Creature/Clothing
Score range: 34-64
Review hint: Prefer an edit that splits this compound tag into controlled plain tags; approve removal only if the tag is genuinely not useful.
Review warnings:
- review: broad_group_addition - This decision would add "creature clothing" to 47 items.
- review: broad_group_addition - This decision would add "creature" to 47 items.
- review: broad_group_addition - This decision would add "fashion" to 47 items.
- review: broad_group_removal - This decision would remove "Creature/Clothing" from 47 items.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 47 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The legacy compound tag can be represented as controlled plain tag(s).
- Use an edit decision to remove the compound tag and add the suggested searchable replacement.

Sample items:
- LXL457SKZMY25 @ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co (score 34)
  ![LXL457SKZMY25 @ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LXL457SKZMY25.info/@ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co.jpg>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LXL457SKZMY25.info/@ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co.jpg
- LO24RLS7EY59G 221-screenshot_2020_12_10_152937_png (score 34)
  ![LO24RLS7EY59G 221-screenshot_2020_12_10_152937_png](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7EY59G.info/221-screenshot_2020_12_10_152937_png.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7EY59G.info/221-screenshot_2020_12_10_152937_png.png
- LO24RLS7YRYBG 4-tumblr_p0jaykeuzu1u8vq52o1_1280_jpg (score 42)
  ![LO24RLS7YRYBG 4-tumblr_p0jaykeuzu1u8vq52o1_1280_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7YRYBG.info/4-tumblr_p0jaykeuzu1u8vq52o1_1280_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7YRYBG.info/4-tumblr_p0jaykeuzu1u8vq52o1_1280_jpg.jpg
- LO24RLS7PJ4AY 10-demuqdpxoaayemn_jpg (score 42)
  ![LO24RLS7PJ4AY 10-demuqdpxoaayemn_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7PJ4AY.info/10-demuqdpxoaayemn_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7PJ4AY.info/10-demuqdpxoaayemn_jpg.jpg
- LO24RLS7HRF50 11-4d998aa1402fa5c2d4688b02d89aefc595cf4809_jpg (score 42)
  ![LO24RLS7HRF50 11-4d998aa1402fa5c2d4688b02d89aefc595cf4809_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7HRF50.info/11-4d998aa1402fa5c2d4688b02d89aefc595cf4809_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7HRF50.info/11-4d998aa1402fa5c2d4688b02d89aefc595cf4809_jpg.jpg
- LO24RLS74SU9M 119-glaucus_atlanticus_ (score 42)
  ![LO24RLS74SU9M 119-glaucus_atlanticus_](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS74SU9M.info/119-glaucus_atlanticus_.gif)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS74SU9M.info/119-glaucus_atlanticus_.gif
- LO24RLS7T4YWP 12-black_maria_jpg (score 42)
  ![LO24RLS7T4YWP 12-black_maria_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7T4YWP.info/12-black_maria_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7T4YWP.info/12-black_maria_jpg.jpg
- LO24RLS7ILAS0 120-two_animated_shining_fairies_gif (score 42)
  ![LO24RLS7ILAS0 120-two_animated_shining_fairies_gif](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7ILAS0.info/120-two_animated_shining_fairies_gif.gif)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7ILAS0.info/120-two_animated_shining_fairies_gif.gif

### review_remove_blocked_tag: light

Operations: 30
Items: 30
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "light" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: light
Suggested add tags: -
Suggested remove tags: light
Score range: 56-64
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Review warnings:
- review: broad_group_removal - This decision would remove "light" from 30 items.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 30 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- MFJ52UXLORJCP @playerfellers (score 56)
  ![MFJ52UXLORJCP @playerfellers](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg
- LYQYN4ZVO35PV 07182024_066 (score 56)
  ![LYQYN4ZVO35PV 07182024_066](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVO35PV.info/07182024_066.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVO35PV.info/07182024_066.jpg
- LYLDGA14X0U9U elegance_japanese76 (score 59)
  ![LYLDGA14X0U9U elegance_japanese76](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14X0U9U.info/elegance_japanese76.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14X0U9U.info/elegance_japanese76.jpg
- LVGJYUPK6SA9O @xe0_xeo Art by English artist John Martin of John Miltons poem P (4) (score 60)
  ![LVGJYUPK6SA9O @xe0_xeo Art by English artist John Martin of John Miltons poem P (4)](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGJYUPK6SA9O.info/@xe0_xeo Art by English artist John Martin of John Miltons poem P (4).jpg>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGJYUPK6SA9O.info/@xe0_xeo Art by English artist John Martin of John Miltons poem P (4).jpg
- LYQY00DFCVE7E 07182024_002 (score 60)
  ![LYQY00DFCVE7E 07182024_002](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFCVE7E.info/07182024_002.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFCVE7E.info/07182024_002.jpg
- LYQY00DFW3WQ1 07182024_008 (score 60)
  ![LYQY00DFW3WQ1 07182024_008](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW3WQ1.info/07182024_008.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW3WQ1.info/07182024_008.jpg
- LO26QEE4PXJEO jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859 (score 60)
  ![LO26QEE4PXJEO jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE4PXJEO.info/jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE4PXJEO.info/jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859.png
- LO26QEE55E78U jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f (score 60)
  ![LO26QEE55E78U jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE55E78U.info/jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE55E78U.info/jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f.png

### replace_blocked_with_canonical: Textural

Operations: 14
Items: 14
Decision: approve
Recommended: review
Suggested: approve (80% confidence)
Allowed: approve, reject, edit
Question: Does replacing Textural with texture preserve useful search meaning?
Add tags: texture
Remove tags: Textural
Suggested add tags: texture
Suggested remove tags: Textural
Score range: 34-64
Review hint: Approve when the replacement preserves the useful meaning; edit if the canonical replacement is too broad or misses the image-specific intent.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 14 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The replacement is backed by the taxonomy synonym map.
- Approve if the canonical tag preserves the useful search meaning.

Sample items:
- LXL457SKZMY25 @ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co (score 34)
  ![LXL457SKZMY25 @ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LXL457SKZMY25.info/@ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co.jpg>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LXL457SKZMY25.info/@ddoniolvalcroze Draculas Armor from Bram Stokers Dracula 1992 Co.jpg
- LO26QEE4PXJEO jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859 (score 60)
  ![LO26QEE4PXJEO jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE4PXJEO.info/jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE4PXJEO.info/jumoke_moire_effect_a48eeba5-862c-436c-939c-1c936ad78859.png
- LO26QEE55E78U jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f (score 60)
  ![LO26QEE55E78U jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE55E78U.info/jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26QEE55E78U.info/jumoke_None_6ff2f7e3-60e9-4079-a1fc-878abcae459f.png
- LVGLDN8Q3N3MJ @mira__joyce (score 61)
  ![LVGLDN8Q3N3MJ @mira__joyce](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGLDN8Q3N3MJ.info/@mira__joyce.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGLDN8Q3N3MJ.info/@mira__joyce.jpg
- LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg (score 61)
  ![LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K946A0L.info/3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K946A0L.info/3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg.jpg
- LO2401K9TV0GS 20-f8brokkxcaagpjh_format_jpg_name_large (score 61)
  ![LO2401K9TV0GS 20-f8brokkxcaagpjh_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9TV0GS.info/20-f8brokkxcaagpjh_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9TV0GS.info/20-f8brokkxcaagpjh_format_jpg_name_large.jpg
- LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large (score 62)
  ![LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg
- LO26RS2J5CFFY jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb (score 62)
  ![LO26RS2J5CFFY jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26RS2J5CFFY.info/jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26RS2J5CFFY.info/jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb.png

### review_remove_blocked_tag: Lighting and Color

Operations: 14
Items: 14
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "Lighting and Color" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: Lighting and Color
Suggested add tags: -
Suggested remove tags: Lighting and Color
Score range: 34-64
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 14 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- LO24RLS7EY59G 221-screenshot_2020_12_10_152937_png (score 34)
  ![LO24RLS7EY59G 221-screenshot_2020_12_10_152937_png](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7EY59G.info/221-screenshot_2020_12_10_152937_png.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24RLS7EY59G.info/221-screenshot_2020_12_10_152937_png.png
- LYZBSNBV9GRP3 image1-1.jpg 1920×1080 (score 34)
  ![LYZBSNBV9GRP3 image1-1.jpg 1920×1080](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYZBSNBV9GRP3.info/image1-1.jpg 1920×1080_thumbnail.png>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYZBSNBV9GRP3.info/image1-1.jpg 1920×1080_thumbnail.png
- LVGLDN8Q3N3MJ @mira__joyce (score 61)
  ![LVGLDN8Q3N3MJ @mira__joyce](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGLDN8Q3N3MJ.info/@mira__joyce.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGLDN8Q3N3MJ.info/@mira__joyce.jpg
- LO24N121UH86I 333-b7d40a77222409_5c96c54709042_jpg (score 61)
  ![LO24N121UH86I 333-b7d40a77222409_5c96c54709042_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24N121UH86I.info/333-b7d40a77222409_5c96c54709042_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24N121UH86I.info/333-b7d40a77222409_5c96c54709042_jpg.jpg
- LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large (score 62)
  ![LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg
- LX2N7E00FGGEU 21606.jpg (score 62)
  ![LX2N7E00FGGEU 21606.jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LX2N7E00FGGEU.info/21606.jpg.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LX2N7E00FGGEU.info/21606.jpg.png
- LO257X8RDT6JL 46-h77_blanche5b_jpg (score 63)
  ![LO257X8RDT6JL 46-h77_blanche5b_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO257X8RDT6JL.info/46-h77_blanche5b_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO257X8RDT6JL.info/46-h77_blanche5b_jpg.jpg
- LO257X8QYCZ6B 130-2022_03_12_19_31_53_33_png_photos_png (score 63)
  ![LO257X8QYCZ6B 130-2022_03_12_19_31_53_33_png_photos_png](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO257X8QYCZ6B.info/130-2022_03_12_19_31_53_33_png_photos_png.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO257X8QYCZ6B.info/130-2022_03_12_19_31_53_33_png_photos_png.png

### review_remove_blocked_tag: Color

Operations: 9
Items: 9
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "Color" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: Color
Suggested add tags: -
Suggested remove tags: Color
Score range: 56-64
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 9 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- LYQYN4ZVO35PV 07182024_066 (score 56)
  ![LYQYN4ZVO35PV 07182024_066](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVO35PV.info/07182024_066.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVO35PV.info/07182024_066.jpg
- LYQY00DFCVE7E 07182024_002 (score 60)
  ![LYQY00DFCVE7E 07182024_002](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFCVE7E.info/07182024_002.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFCVE7E.info/07182024_002.jpg
- LYQY00DFW3WQ1 07182024_008 (score 60)
  ![LYQY00DFW3WQ1 07182024_008](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW3WQ1.info/07182024_008.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW3WQ1.info/07182024_008.jpg
- LYQY00DFERXXY 07182024_014 (score 61)
  ![LYQY00DFERXXY 07182024_014](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFERXXY.info/07182024_014.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFERXXY.info/07182024_014.jpg
- LYQY00DFW7K1B 07182024_036 (score 61)
  ![LYQY00DFW7K1B 07182024_036](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW7K1B.info/07182024_036.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFW7K1B.info/07182024_036.jpg
- LYQYN4ZVKI6ET 07182024_091 (score 62)
  ![LYQYN4ZVKI6ET 07182024_091](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVKI6ET.info/07182024_091.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQYN4ZVKI6ET.info/07182024_091.jpg
- LYQY00DFS8P0H 07182024_043 (score 63)
  ![LYQY00DFS8P0H 07182024_043](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFS8P0H.info/07182024_043.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFS8P0H.info/07182024_043.jpg
- LYQY00DFHHGSK 07182024_035 (score 63)
  ![LYQY00DFHHGSK 07182024_035](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFHHGSK.info/07182024_035.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYQY00DFHHGSK.info/07182024_035.jpg

### review_remove_generic_tag: artwork

Operations: 9
Items: 9
Decision: approve
Recommended: review
Suggested: approve (60% confidence)
Allowed: approve, reject, edit
Question: Is "artwork" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: artwork
Suggested add tags: -
Suggested remove tags: artwork
Score range: 56-64
Review hint: Approve removal when the tag is purely generic; reject if this library uses the term as a deliberate collection signal.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 9 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is listed as generic low-signal metadata.
- Reject if this library uses the tag as a deliberate collection signal.

Sample items:
- MFJ52UXLORJCP @playerfellers (score 56)
  ![MFJ52UXLORJCP @playerfellers](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg
- LYLDGA14X0U9U elegance_japanese76 (score 59)
  ![LYLDGA14X0U9U elegance_japanese76](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14X0U9U.info/elegance_japanese76.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14X0U9U.info/elegance_japanese76.jpg
- LYLDY24SSPLLI elegance_japanese53 (score 60)
  ![LYLDY24SSPLLI elegance_japanese53](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDY24SSPLLI.info/elegance_japanese53.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDY24SSPLLI.info/elegance_japanese53.png
- LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg (score 61)
  ![LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K946A0L.info/3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K946A0L.info/3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg.jpg
- LO2401K9TV0GS 20-f8brokkxcaagpjh_format_jpg_name_large (score 61)
  ![LO2401K9TV0GS 20-f8brokkxcaagpjh_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9TV0GS.info/20-f8brokkxcaagpjh_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9TV0GS.info/20-f8brokkxcaagpjh_format_jpg_name_large.jpg
- LYLDGA14KS6EK elegance_japanese86 (score 62)
  ![LYLDGA14KS6EK elegance_japanese86](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14KS6EK.info/elegance_japanese86.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14KS6EK.info/elegance_japanese86.jpg
- LYLDGA14A8AME elegance_japanese54 (score 62)
  ![LYLDGA14A8AME elegance_japanese54](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14A8AME.info/elegance_japanese54.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDGA14A8AME.info/elegance_japanese54.jpg
- LO273IB3YWWU7 Screenshot 2023-08-27 at 5.16.46 PM (score 63)
  ![LO273IB3YWWU7 Screenshot 2023-08-27 at 5.16.46 PM](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3YWWU7.info/Screenshot 2023-08-27 at 5.16.46 PM.png>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3YWWU7.info/Screenshot 2023-08-27 at 5.16.46 PM.png

### review_remove_blocked_tag: cool

Operations: 4
Items: 4
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "cool" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: cool
Suggested add tags: -
Suggested remove tags: cool
Score range: 61-63
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 4 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- LO24N121UH86I 333-b7d40a77222409_5c96c54709042_jpg (score 61)
  ![LO24N121UH86I 333-b7d40a77222409_5c96c54709042_jpg](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24N121UH86I.info/333-b7d40a77222409_5c96c54709042_jpg.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24N121UH86I.info/333-b7d40a77222409_5c96c54709042_jpg.jpg
- LO24LIYACFQ79 54-vlcsnap_2021_10_17_20h10m55s974_png (score 62)
  ![LO24LIYACFQ79 54-vlcsnap_2021_10_17_20h10m55s974_png](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24LIYACFQ79.info/54-vlcsnap_2021_10_17_20h10m55s974_png.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO24LIYACFQ79.info/54-vlcsnap_2021_10_17_20h10m55s974_png.png
- LO273IB3VKDZN original_f471dfd73e33165c3a34f3b405586058 (score 62)
  ![LO273IB3VKDZN original_f471dfd73e33165c3a34f3b405586058](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3VKDZN.info/original_f471dfd73e33165c3a34f3b405586058.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3VKDZN.info/original_f471dfd73e33165c3a34f3b405586058.jpg
- LO273IB3WT1AP original_3ed39e3be3214e3eb71b5845cf0b7271 (score 63)
  ![LO273IB3WT1AP original_3ed39e3be3214e3eb71b5845cf0b7271](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3WT1AP.info/original_3ed39e3be3214e3eb71b5845cf0b7271.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO273IB3WT1AP.info/original_3ed39e3be3214e3eb71b5845cf0b7271.jpg

### review_remove_blocked_tag: art

Operations: 2
Items: 2
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "art" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: art
Suggested add tags: -
Suggested remove tags: art
Score range: 60-60
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 2 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- LVGJYUPK6SA9O @xe0_xeo Art by English artist John Martin of John Miltons poem P (4) (score 60)
  ![LVGJYUPK6SA9O @xe0_xeo Art by English artist John Martin of John Miltons poem P (4)](</Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGJYUPK6SA9O.info/@xe0_xeo Art by English artist John Martin of John Miltons poem P (4).jpg>)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LVGJYUPK6SA9O.info/@xe0_xeo Art by English artist John Martin of John Miltons poem P (4).jpg
- LYLDY24SSPLLI elegance_japanese53 (score 60)
  ![LYLDY24SSPLLI elegance_japanese53](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDY24SSPLLI.info/elegance_japanese53.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LYLDY24SSPLLI.info/elegance_japanese53.png

### review_remove_blocked_tag: image

Operations: 2
Items: 2
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "image" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: image
Suggested add tags: -
Suggested remove tags: image
Score range: 56-64
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 2 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- MFJ52UXLORJCP @playerfellers (score 56)
  ![MFJ52UXLORJCP @playerfellers](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/MFJ52UXLORJCP.info/@playerfellers.jpg
- LWONN91C5B4H0 0697 (score 64)
  ![LWONN91C5B4H0 0697](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LWONN91C5B4H0.info/0697.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LWONN91C5B4H0.info/0697.jpg

### review_compound_or_prefixed_tag: bunker:abstract-pack

Operations: 1
Items: 1
Decision: edit
Recommended: review
Suggested: edit (75% confidence)
Allowed: approve, reject, edit
Question: Should "bunker:abstract-pack" be replaced with abstract across this group?
Add tags: -
Remove tags: bunker:abstract-pack
Suggested add tags: abstract
Suggested remove tags: bunker:abstract-pack
Score range: 62-62
Review hint: Prefer an edit that splits this compound tag into controlled plain tags; approve removal only if the tag is genuinely not useful.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 1 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The legacy compound tag can be represented as controlled plain tag(s).
- Use an edit decision to remove the compound tag and add the suggested searchable replacement.

Sample items:
- LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large (score 62)
  ![LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg

### review_compound_or_prefixed_tag: bunker:downloaded:abstract-pack

Operations: 1
Items: 1
Decision: edit
Recommended: review
Suggested: edit (75% confidence)
Allowed: approve, reject, edit
Question: Should "bunker:downloaded:abstract-pack" be replaced with abstract across this group?
Add tags: -
Remove tags: bunker:downloaded:abstract-pack
Suggested add tags: abstract
Suggested remove tags: bunker:downloaded:abstract-pack
Score range: 62-62
Review hint: Prefer an edit that splits this compound tag into controlled plain tags; approve removal only if the tag is genuinely not useful.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 1 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The legacy compound tag can be represented as controlled plain tag(s).
- Use an edit decision to remove the compound tag and add the suggested searchable replacement.

Sample items:
- LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large (score 62)
  ![LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO2401K9EALUS.info/14-ezxsbvoveaeol5d_format_jpg_name_large.jpg

### review_remove_blocked_tag: design

Operations: 1
Items: 1
Decision: approve
Recommended: review
Suggested: approve (55% confidence)
Allowed: approve, reject, edit
Question: Is "design" too vague or low-signal to keep as an Eagle-visible tag for this group?
Add tags: -
Remove tags: design
Suggested add tags: -
Suggested remove tags: design
Score range: 62-62
Review hint: Approve removal only when the tag is vague or redundant; reject if the legacy tag still carries useful search meaning.
Decision effects:
- approve: Apply add/remove tags exactly as shown for 1 operation(s).
- reject: Preserve the current Eagle tags for this group.
- edit: Use the edited add_tags/remove_tags from group_decisions for each operation in this group.
Reviewer note: Suggested cleanup preview only; requires human review before any real apply.
Suggestion notes:
- The tag is blocked because it is vague or too broad for useful search.
- Edit instead of approving if a more specific controlled replacement is obvious for this group.

Sample items:
- LO26RS2J5CFFY jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb (score 62)
  ![LO26RS2J5CFFY jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb](/Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26RS2J5CFFY.info/jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb.png)
  Image path: /Users/samhains/Library/CloudStorage/OneDrive-RMITUniversity/References/References.library/images/LO26RS2J5CFFY.info/jumoke_None_229aa58e-4ca5-46e8-873f-76efb3da40eb.png

## Notes

- This is a no-write grouped review artifact for pending cleanup operations.
- Edit group_decisions to approve, reject, or edit recurring cleanup patterns, then pass this file to cleanup-plan --edits.
- Item-level operation_ids are preserved so grouped decisions still resolve individual cleanup operations.
- Suggested decisions were copied into group_decisions for preview only. Do not treat this as human approval.
