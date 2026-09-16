# Eagle Existing Tag Inventory

Generated: 2026-05-26T01:27:49.187Z
Taxonomy: 0.3.4
Writes to Eagle: no
Writes to Supabase: no

## Recommendation

- Preserve existing Eagle tags: yes
- Wipe and start fresh: no
- Approach: Preserve the audited baseline, keep controlled tags, review high-impact normalizations/low-signal tags, and use AI proposals to add missing facets instead of replacing Eagle metadata wholesale.

## Summary

- Active items: 7973
- Tagged items: 6977
- Untagged items: 996
- Missing descriptions: 1165
- Unique normalized tag entries: 9755
- Total tag assignments: 93809
- Review queue: 9565 unique entries, 57693 assignments

## Action Assignment Counts

- blocked: 720
- generic: 115
- keep: 36116
- normalize: 20985
- review: 363
- unmapped: 35510

## Bucket Assignment Counts

- compound_or_prefixed: 363
- controlled: 36116
- low_signal: 835
- normalization: 20985
- unmapped: 35510

## Core Facet Coverage

| Facet | Items with facet | Missing items | Coverage |
| --- | ---: | ---: | ---: |
| subject | 1874 | 6099 | 24% |
| medium | 6551 | 1422 | 82% |
| domain | 2402 | 5571 | 30% |
| style | 2472 | 5501 | 31% |
| lighting | 4057 | 3916 | 51% |
| color | 6214 | 1759 | 78% |
| composition | 257 | 7716 | 3% |

## Top Review Queue

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| dark | normalize | dark palette | color | 1892 | review_cleanup_replacement | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| even | normalize | even lighting | lighting | 987 | review_cleanup_replacement | LO2401K9C8T7P 16-feqy6awxobih_pc_format_jpg_name_large |
| bright | normalize | bright lighting | lighting | 948 | review_cleanup_replacement | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| gray | normalize | grey | color | 769 | review_cleanup_replacement | LO2401K9D35FK 1-original_64e0de6706fe4596970134b60c5fc361_1__jpg |
| Winamp | normalize | UI design | domain | 487 | review_cleanup_replacement | LO27RKCB3S4TD 5a38e48fc3d95f1bc045f8f9ceb91bdf |
| dim | normalize | low key | lighting | 449 | review_cleanup_replacement | LO244OAF0XOC2 29-eucharist3_jpg |
| Environments | normalize | environment | content_type | 415 | review_cleanup_replacement | LO244OAFBDH9I 337-tumblr_ogs1jmzg781v0jfsto1_1280_jpg |
| figure | normalize | character | subject | 399 | review_cleanup_replacement | LO244OAF1QLY3 25-screen_shot_2020_10_13_at_3_11_55_pm_png |
| Set Design | normalize | production design | domain | 384 | review_cleanup_replacement | LO2470EY1EHW1 124-ma_54243_web_jpg_jr4vmvxg2ewhelzu2b48_teky0vtgpan |
| buildings | normalize | architecture | domain | 382 | review_cleanup_replacement | LO244OAF6Z38O 237-mike_kelley_hauserwirth_08_jpg_itok_yxe_e2mw |
| light | blocked | light | none | 369 | remove_or_replace_vague_tag | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| dramatic | normalize | dramatic lighting | lighting | 358 | review_cleanup_replacement | LO244OAF0XOC2 29-eucharist3_jpg |
| figures | normalize | character | content_type | 356 | review_cleanup_replacement | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| Creature/Clothing | review | creature/clothing | none | 340 | split_or_unprefix | LO244OAF417HC 20-ee0lmchuwaayjbp_png |
| light blue | normalize | blue | color | 328 | review_cleanup_replacement | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| person | normalize | human | character_type | 322 | review_cleanup_replacement | LO244OAF75DSY 34-screen_shot_2020_10_13_at_3_25_33_pm_png |
| trees | normalize | tree | notable_object | 319 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| Fantasy Art | normalize | fantasy | style | 311 | review_cleanup_replacement | LO244OAF5Z8XH 229-e35tkc3xwau2du__format_jpg_name_360x360 |
| gold | normalize | yellow | color | 309 | review_cleanup_replacement | LO244OAF1ALZ0 252-virtual_steampunk_13_2x_jpg |
| building | normalize | architecture | subject | 305 | review_cleanup_replacement | LO244OAF4EZFK 125-1995_u_n_detail_e1536685155614_jpg |
| diffused | normalize | soft lighting | lighting | 286 | review_cleanup_replacement | LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg |
| dark blue | normalize | blue | color | 283 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| flowers | normalize | flower | notable_object | 278 | review_cleanup_replacement | LO244OAFA6Q2Q 279-image0_jpg |
| surface | normalize | texture | medium | 278 | review_cleanup_replacement | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| film_still | normalize | screenshot | medium | 268 | review_cleanup_replacement | LO244OAGNXD1A 38-screen_shot_2020_01_19_at_1_57_03_pm_png |
| windows | normalize | window | notable_object | 266 | review_cleanup_replacement | LO244OAF53YQ4 110-tumblr_oaw8xclvl01rfj6vho1_1280_jpg |
| brightly lit | normalize | bright lighting | lighting | 264 | review_cleanup_replacement | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| water | normalize | liquid | material | 246 | review_cleanup_replacement | LO2401K9CQQSJ 11-tumblr_ofp11jmqmx1qj5o1go1_1280_jpg |
| night | normalize | night lighting | lighting | 244 | review_cleanup_replacement | LO244OAFFZXP0 188-2a8eef2b9a7bf31821819584ba5b3ce0_jpg |
| leaves | normalize | foliage | material | 243 | review_cleanup_replacement | LO244OAFG9GC5 203-d62a4cfb31c65d0487473b0f090d1b0a_jpg |
| CGI Environments | normalize | rendered environment | medium | 239 | review_cleanup_replacement | LO26SEIM8MMRG GamesCityscapes-1683474184016412673-20230724_094817-img1 |
| structures | normalize | architecture | domain | 235 | review_cleanup_replacement | LO244OAF35D50 219-korakrit_arunanondchai_at_c_l_e_a_r_i_n_g_9_jpg |
| structure | normalize | architecture | subject | 232 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| Touhou | unmapped | touhou | none | 227 | review_for_taxonomy | LO26ZEOB07VVM 2023-10-03 14_58_32-C__Users_ADMIN_Desktop_touhou bgs_26593 |
| dimly lit | normalize | low key | lighting | 223 | review_cleanup_replacement | LO244OAF75DSY 34-screen_shot_2020_10_13_at_3_25_33_pm_png |
| shapes | normalize | shape | notable_object | 223 | review_cleanup_replacement | LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg |
| Interiors | normalize | interior | subject | 215 | review_cleanup_replacement | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| Cinema | normalize | film | domain | 213 | review_cleanup_replacement | LO2470EZ2MLH5 322-vlcsnap_2022_03_26_20h33m39s439_png |
| digital | normalize | digital art | medium | 202 | review_cleanup_replacement | LO244OAF1ALZ0 252-virtual_steampunk_13_2x_jpg |
| light-colored | normalize | light palette | color | 201 | review_cleanup_replacement | LO2401K9YQLGH 10-28_tumblr_opo4zuiuah1t54769o1_1280_jpg_jpg |

## Top Normalizations

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| dark | normalize | dark palette | color | 1892 | review_cleanup_replacement | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| even | normalize | even lighting | lighting | 987 | review_cleanup_replacement | LO2401K9C8T7P 16-feqy6awxobih_pc_format_jpg_name_large |
| bright | normalize | bright lighting | lighting | 948 | review_cleanup_replacement | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| gray | normalize | grey | color | 769 | review_cleanup_replacement | LO2401K9D35FK 1-original_64e0de6706fe4596970134b60c5fc361_1__jpg |
| Winamp | normalize | UI design | domain | 487 | review_cleanup_replacement | LO27RKCB3S4TD 5a38e48fc3d95f1bc045f8f9ceb91bdf |
| dim | normalize | low key | lighting | 449 | review_cleanup_replacement | LO244OAF0XOC2 29-eucharist3_jpg |
| Environments | normalize | environment | content_type | 415 | review_cleanup_replacement | LO244OAFBDH9I 337-tumblr_ogs1jmzg781v0jfsto1_1280_jpg |
| figure | normalize | character | subject | 399 | review_cleanup_replacement | LO244OAF1QLY3 25-screen_shot_2020_10_13_at_3_11_55_pm_png |
| Set Design | normalize | production design | domain | 384 | review_cleanup_replacement | LO2470EY1EHW1 124-ma_54243_web_jpg_jr4vmvxg2ewhelzu2b48_teky0vtgpan |
| buildings | normalize | architecture | domain | 382 | review_cleanup_replacement | LO244OAF6Z38O 237-mike_kelley_hauserwirth_08_jpg_itok_yxe_e2mw |
| dramatic | normalize | dramatic lighting | lighting | 358 | review_cleanup_replacement | LO244OAF0XOC2 29-eucharist3_jpg |
| figures | normalize | character | content_type | 356 | review_cleanup_replacement | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| light blue | normalize | blue | color | 328 | review_cleanup_replacement | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| person | normalize | human | character_type | 322 | review_cleanup_replacement | LO244OAF75DSY 34-screen_shot_2020_10_13_at_3_25_33_pm_png |
| trees | normalize | tree | notable_object | 319 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| Fantasy Art | normalize | fantasy | style | 311 | review_cleanup_replacement | LO244OAF5Z8XH 229-e35tkc3xwau2du__format_jpg_name_360x360 |
| gold | normalize | yellow | color | 309 | review_cleanup_replacement | LO244OAF1ALZ0 252-virtual_steampunk_13_2x_jpg |
| building | normalize | architecture | subject | 305 | review_cleanup_replacement | LO244OAF4EZFK 125-1995_u_n_detail_e1536685155614_jpg |
| diffused | normalize | soft lighting | lighting | 286 | review_cleanup_replacement | LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg |
| dark blue | normalize | blue | color | 283 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| flowers | normalize | flower | notable_object | 278 | review_cleanup_replacement | LO244OAFA6Q2Q 279-image0_jpg |
| surface | normalize | texture | medium | 278 | review_cleanup_replacement | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| film_still | normalize | screenshot | medium | 268 | review_cleanup_replacement | LO244OAGNXD1A 38-screen_shot_2020_01_19_at_1_57_03_pm_png |
| windows | normalize | window | notable_object | 266 | review_cleanup_replacement | LO244OAF53YQ4 110-tumblr_oaw8xclvl01rfj6vho1_1280_jpg |
| brightly lit | normalize | bright lighting | lighting | 264 | review_cleanup_replacement | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| water | normalize | liquid | material | 246 | review_cleanup_replacement | LO2401K9CQQSJ 11-tumblr_ofp11jmqmx1qj5o1go1_1280_jpg |
| night | normalize | night lighting | lighting | 244 | review_cleanup_replacement | LO244OAFFZXP0 188-2a8eef2b9a7bf31821819584ba5b3ce0_jpg |
| leaves | normalize | foliage | material | 243 | review_cleanup_replacement | LO244OAFG9GC5 203-d62a4cfb31c65d0487473b0f090d1b0a_jpg |
| CGI Environments | normalize | rendered environment | medium | 239 | review_cleanup_replacement | LO26SEIM8MMRG GamesCityscapes-1683474184016412673-20230724_094817-img1 |
| structures | normalize | architecture | domain | 235 | review_cleanup_replacement | LO244OAF35D50 219-korakrit_arunanondchai_at_c_l_e_a_r_i_n_g_9_jpg |
| structure | normalize | architecture | subject | 232 | review_cleanup_replacement | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| dimly lit | normalize | low key | lighting | 223 | review_cleanup_replacement | LO244OAF75DSY 34-screen_shot_2020_10_13_at_3_25_33_pm_png |
| shapes | normalize | shape | notable_object | 223 | review_cleanup_replacement | LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg |
| Interiors | normalize | interior | subject | 215 | review_cleanup_replacement | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| Cinema | normalize | film | domain | 213 | review_cleanup_replacement | LO2470EZ2MLH5 322-vlcsnap_2022_03_26_20h33m39s439_png |
| digital | normalize | digital art | medium | 202 | review_cleanup_replacement | LO244OAF1ALZ0 252-virtual_steampunk_13_2x_jpg |
| light-colored | normalize | light palette | color | 201 | review_cleanup_replacement | LO2401K9YQLGH 10-28_tumblr_opo4zuiuah1t54769o1_1280_jpg_jpg |
| textures | normalize | texture | medium | 201 | review_cleanup_replacement | LO2401KAA3QO1 6-screen_shot_2020_10_13_at_3_13_04_pm_png |
| Winamp skin | normalize | UI design | domain | 200 | review_cleanup_replacement | LO27RKCBGKB2I 59643b0ac825927491bbfcfea4a21b74 |
| street | normalize | urban | setting | 190 | review_cleanup_replacement | LO244OAG6FJ5K 94-kingzone2_jpg |

## Top Low-Signal Tags

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| light | blocked | light | none | 369 | remove_or_replace_vague_tag | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| Lighting and Color | blocked | lighting and color | none | 161 | remove_or_replace_vague_tag | LO2401K9EALUS 14-ezxsbvoveaeol5d_format_jpg_name_large |
| artwork | generic | artwork | none | 115 | replace_with_specific_tag | LO2401K946A0L 3-tumblr_pm1k1znbge1sfsm57o4_640_1_jpg |
| Textural | blocked | textural | none | 90 | remove_or_replace_vague_tag | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| cool | blocked | cool | none | 35 | remove_or_replace_vague_tag | LO2470EZ8BZKB 237-photo_apr_19_1_30_30_pm_jpg |
| color | blocked | color | none | 34 | remove_or_replace_vague_tag | LO26ZEOCFIRKE 2023-10-03 15_04_40-C__Users_ADMIN_Desktop_touhou bgs_34545 |
| design | blocked | design | none | 12 | remove_or_replace_vague_tag | LO244OAFPINN5 277-amd036_meditating_neural_energy_center_in_seated_figure_cabinet_small_jpg |
| image | blocked | image | none | 7 | remove_or_replace_vague_tag | LO248RMQ3GQAR 54-the_neverending_story_1984_japan_1_jpg |
| art | blocked | art | none | 6 | remove_or_replace_vague_tag | LO248RMQO8RVR 166-twelve_proverbs_by_bruegel__cropped__jpg |
| lighting | blocked | lighting | none | 6 | remove_or_replace_vague_tag | LO2470F0Z4O78 5-tumblr_percuxoqy31v0jfsto2_1280_jpg |

## Top Compound Or Prefixed Tags

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| Creature/Clothing | review | creature/clothing | none | 340 | split_or_unprefix | LO244OAF417HC 20-ee0lmchuwaayjbp_png |
| bunker:abstract-pack | review | bunker:abstract pack | none | 5 | split_or_unprefix | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| bunker:downloaded:abstract-pack | review | bunker:downloaded:abstract pack | none | 5 | split_or_unprefix | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| dawn/dusk | review | dawn/dusk | none | 3 | split_or_unprefix | LO255REF9L76V 9-rodney_matthews |
| dusk/dawn | review | dusk/dawn | none | 3 | split_or_unprefix | LO24XZ2WWIOY3 288-2022_03_09_22_59_58_20_pink_gear_2_1999_full_walkthrough_youtube_png |
| attenuation/power controls | review | attenuation/power controls | none | 1 | split_or_unprefix | LO3OWVATJZG1I vocu_vte1600.jpg |
| effect/sampler unit | review | effect/sampler unit | none | 1 | split_or_unprefix | LO3P2KV40RH1B 28c84bb79b7bb861f77a3108c80e1653_pc.png |
| headdress/crown | review | headdress/crown | none | 1 | split_or_unprefix | MFI93UH5DZTXU @vechisvech |
| input/output ports | review | input/output ports | none | 1 | split_or_unprefix | LO3OWVATJZG1I vocu_vte1600.jpg |
| on/off switch | review | on/off switch | none | 1 | split_or_unprefix | LO3P11RC781HI tumblr_pvewkydyzt1sn9lg7o1_1280.jpg |
| play/pause button | review | play/pause button | none | 1 | split_or_unprefix | LO3I394QRV2SM Winamp Skin Museum (133) |
| sunrise/sunset | review | sunrise/sunset | none | 1 | split_or_unprefix | LO255REFEFH4G 8-rodney_matthews |

## Top Unmapped Tags

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| Touhou | unmapped | touhou | none | 227 | review_for_taxonomy | LO26ZEOB07VVM 2023-10-03 14_58_32-C__Users_ADMIN_Desktop_touhou bgs_26593 |
| Digital Beauties | unmapped | digital beauties | none | 169 | review_for_taxonomy | LO25ILXFE2UT0 31- |
| Gerhard Richter | unmapped | gerhard richter | none | 114 | review_for_taxonomy | LX194OB2ZQ4A2 RICHTERgerhard_September2009_DallasMuseumOfArt_001 |
| Pelham Puppet | unmapped | pelham puppet | none | 100 | review_for_taxonomy | MO98RXIT8MHM7 Screenshot 2026-04-22 at 8.51.03 am |
| cartoon | unmapped | cartoon | none | 98 | review_for_taxonomy | LO2401K9J7RBN 21-img_0041_jpg_ex_653fa93a_is_652d343a_hm_47be46c0f8e0dcacf7daf8d873fb1fa6ec066c594ac7450c0d5700548eb0bbb6 |
| illuminated | unmapped | illuminated | none | 96 | review_for_taxonomy | LO244OAF185FC 265-2021_07_29_11_00_06_blossom_tabor_robak_png |
| castle | unmapped | castle | none | 94 | review_for_taxonomy | LO244OAFF15HA 245-pink_castle_bounce_house_jpg |
| highlights | unmapped | highlights | none | 93 | review_for_taxonomy | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| stage | unmapped | stage | none | 92 | review_for_taxonomy | LO2470EZ9T9CZ 215-vf2_jean_louisfernandez37_1024x682_jpg |
| media player skins | unmapped | media player skins | none | 91 | review_for_taxonomy | LO3OZFLPV4BA7 evnh7a_vgaeikvgformat=jpg-name=large |
| daytime | unmapped | daytime | none | 89 | review_for_taxonomy | LO244OAFK0HVU 269-e7gzioxwqakkizm_format_jpg_name_small |
| panels | unmapped | panels | none | 89 | review_for_taxonomy | LO244OAF4S5F3 193-image_png |
| Florist | unmapped | florist | none | 87 | review_for_taxonomy | LO2470EY3MRLY 1-two_illegally_built_penthouse_floors_disguised_as_a_greenhouse_in_guangzhou |
| characters | unmapped | characters | none | 86 | review_for_taxonomy | LO2470EZ88WUX 260-img_20210422_0004_jpg |
| architectural | unmapped | architectural | none | 85 | review_for_taxonomy | LO244OAF2QFL9 115-bodys_isek_kingelez_moma_city_dreams_designboom_9_818x982_1_jpg |
| ground | unmapped | ground | none | 85 | review_for_taxonomy | LO244OAG7V665 81-sterling_ruby___trough__2014 |
| ornate | unmapped | ornate | none | 84 | review_for_taxonomy | LO244OAF2U7KY 200-1600719400_1237_345922_12_jpg |
| natural | unmapped | natural | none | 83 | review_for_taxonomy | LO2401K9YQLGH 10-28_tumblr_opo4zuiuah1t54769o1_1280_jpg_jpg |
| forms | unmapped | forms | none | 82 | review_for_taxonomy | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| head | unmapped | head | none | 82 | review_for_taxonomy | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| Art Nouveau | unmapped | art nouveau | none | 80 | review_for_taxonomy | LO244OAFYA4NS 223-ab0f107a50556fd75d263ff877f80083_jpg |
| hand | unmapped | hand | none | 78 | review_for_taxonomy | LO244OAFOG0CB 332-1000_cb_20180531061410 |
| music player | unmapped | music player | none | 77 | review_for_taxonomy | LO27RKCBQW34A f272c5e74e2fb194b0801900db8299a9 |
| path | unmapped | path | none | 77 | review_for_taxonomy | LO244OAFYA4NS 223-ab0f107a50556fd75d263ff877f80083_jpg |
| branches | unmapped | branches | none | 76 | review_for_taxonomy | LO244OAF2RCFQ 231-e4cyv0gweaeafzc_format_jpg_name_small |
| frame | unmapped | frame | none | 76 | review_for_taxonomy | LO244OAF185FC 265-2021_07_29_11_00_06_blossom_tabor_robak_png |
| pale | unmapped | pale | none | 76 | review_for_taxonomy | LO244OAF0XOC2 29-eucharist3_jpg |
| base | unmapped | base | none | 73 | review_for_taxonomy | LO244OAF1VJAJ 3-zhelong_xu_yechawu05_1680_jpg_1539012892 |
| stems | unmapped | stems | none | 73 | review_for_taxonomy | LO244OAFG9GC5 203-d62a4cfb31c65d0487473b0f090d1b0a_jpg |
| dark red | unmapped | dark red | none | 72 | review_for_taxonomy | LO244OAFHFFGW 261-81d544d2ff484338a11c2bda42813fd2_jpg |
| japanese | unmapped | japanese | none | 71 | review_for_taxonomy | LO248RMQQRY0P 114-takashi_murakami_001_jpg |
| Winamp* | unmapped | winamp* | none | 71 | review_for_taxonomy | LO27RKCBUZN3D a140a3dde9bf768602ac75ffd225a4aa |
| digital interface | unmapped | digital interface | none | 70 | review_for_taxonomy | LO256OPNAPT68 207-81e4aj8mltl_png |
| grass | unmapped | grass | none | 70 | review_for_taxonomy | LO244OAF5KLJ9 1-tumblr_p3jpqiondb1rs4tkio1_1280_jpg |
| vibrant | unmapped | vibrant | none | 70 | review_for_taxonomy | LO2401KAAQ4V3 9-simonet21_jpg |
| ceiling | unmapped | ceiling | none | 69 | review_for_taxonomy | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| columns | unmapped | columns | none | 68 | review_for_taxonomy | LO244OAF6K7J8 184-2014_cks_01506_0124_000_dorothea_tanning_a_mrs_radcliffe_called_today102536__jpg_mode_max |
| detailed | unmapped | detailed | none | 68 | review_for_taxonomy | LO244OAF1VJAJ 3-zhelong_xu_yechawu05_1680_jpg_1539012892 |
| geometric | unmapped | geometric | none | 68 | review_for_taxonomy | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| hands | unmapped | hands | none | 67 | review_for_taxonomy | LO244OAF1GMU0 283-sadakovskayako_jpg_t_20181113155154 |

## Top Controlled Tags

| Tag | Action | Canonical | Facet | Count | Recommendation | Example |
| --- | --- | --- | --- | ---: | --- | --- |
| white | keep | white | color | 2738 | keep_as_is | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| blue | keep | blue | color | 2177 | keep_as_is | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| red | keep | red | color | 2048 | keep_as_is | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| green | keep | green | color | 1998 | keep_as_is | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| photo | keep | photo | medium | 1754 | keep_as_is | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| illustration | keep | illustration | medium | 1645 | keep_as_is | LO2401K9C8T7P 16-feqy6awxobih_pc_format_jpg_name_large |
| render | keep | render | medium | 1574 | keep_as_is | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| indoor | keep | indoor | setting | 1508 | keep_as_is | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| black | keep | black | color | 1461 | keep_as_is | LO2401K9LSYS6 13-h77_mirror1b_jpg |
| yellow | keep | yellow | color | 1298 | keep_as_is | LO2401K9CQQSJ 11-tumblr_ofp11jmqmx1qj5o1go1_1280_jpg |
| orange | keep | orange | color | 906 | keep_as_is | LO2401K91TM2F 12-7_defiles_dont_les_decors_ont_marque_fashion_week_paris_exact1900x908_l_png |
| purple | keep | purple | color | 884 | keep_as_is | LO2401K98MPJ4 2-tumblr_n1d75mbhip1qbfptfo1_500_jpg |
| outdoor | keep | outdoor | setting | 866 | keep_as_is | LO2401K9CQQSJ 11-tumblr_ofp11jmqmx1qj5o1go1_1280_jpg |
| brown | keep | brown | color | 857 | keep_as_is | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| pink | keep | pink | color | 812 | keep_as_is | LO2401K9C8T7P 16-feqy6awxobih_pc_format_jpg_name_large |
| screenshot | keep | screenshot | medium | 798 | keep_as_is | LO244OAFZ45X3 28-screen_shot_2020_10_13_at_3_14_55_pm_png |
| painting | keep | painting | medium | 613 | keep_as_is | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| abstract | keep | abstract | style | 555 | keep_as_is | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| Architecture | keep | architecture | domain | 536 | keep_as_is | LO244OAF4EZFK 125-1995_u_n_detail_e1536685155614_jpg |
| sky | keep | sky | notable_object | 402 | keep_as_is | LO2401K9D35FK 1-original_64e0de6706fe4596970134b60c5fc361_1__jpg |
| Sculptural | keep | sculptural | style | 373 | keep_as_is | LO2401K90EJ0U 18-tumblr_p1dx8mm16e1v0jfsto8_1280_jpg |
| soft | keep | soft | surface_quality | 368 | keep_as_is | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| playlist | keep | playlist | notable_object | 344 | keep_as_is | LO27RKCB3S4TD 5a38e48fc3d95f1bc045f8f9ceb91bdf |
| equalizer | keep | equalizer | notable_object | 322 | keep_as_is | LO26VHZ46ZXX1 wipeout64_image2 |
| landscape | keep | landscape | subject | 306 | keep_as_is | LO244OAF1RWZ8 108-49017307733_ab59226bc7_c_jpg_fit_max_w_2400 |
| stylized | keep | stylized | style | 305 | keep_as_is | LO2401KAMHI57 5-screen_shot_2020_10_13_at_2_43_46_pm_png |
| Graphic | keep | graphic | subject | 295 | keep_as_is | LO2401K99SMRC 23-img_4752_jpg_ex_653fa93a_is_652d343a_hm_cef912ed46c84e3832bc43a3cfba5aa12dbd9c5cb1bb7607248e331c9422297f___width_1223_height___ |
| slot machine | keep | slot machine | notable_object | 262 | keep_as_is | LO244OAF1GMU0 283-sadakovskayako_jpg_t_20181113155154 |
| interface | keep | interface | content_type | 255 | keep_as_is | LO24XZ2XNHISX 373-2001_thiel_beyondmanzanar3_jpg |
| woman | keep | woman | character_type | 243 | keep_as_is | LO2401K9LSYS6 13-h77_mirror1b_jpg |
| grey | keep | grey | color | 242 | keep_as_is | LO2401K93QSVF 4-screen_shot_2020_10_13_at_1_36_16_pm_png |
| foliage | keep | foliage | material | 239 | keep_as_is | LO244OAF4EZFK 125-1995_u_n_detail_e1536685155614_jpg |
| fantasy | keep | fantasy | style | 225 | keep_as_is | LO244OAF1GMU0 283-sadakovskayako_jpg_t_20181113155154 |
| silver | keep | silver | material | 211 | keep_as_is | LO244OAF1ALZ0 252-virtual_steampunk_13_2x_jpg |
| cityscape | keep | cityscape | setting | 205 | keep_as_is | LO244OAF53YQ4 110-tumblr_oaw8xclvl01rfj6vho1_1280_jpg |
| anime | keep | anime | style | 201 | keep_as_is | LO244OAF6XMAN 282-pgi_au_jpg |
| N64 | keep | n64 | style | 201 | keep_as_is | LO26VHZ303WO9 quake2_image3 |
| man | keep | man | character_type | 200 | keep_as_is | LO244OAF2U7KY 200-1600719400_1237_345922_12_jpg |
| character | keep | character | content_type | 197 | keep_as_is | LO2401K9J7RBN 21-img_0041_jpg_ex_653fa93a_is_652d343a_hm_47be46c0f8e0dcacf7daf8d873fb1fa6ec066c594ac7450c0d5700548eb0bbb6 |
| uniform | keep | uniform | character_type | 184 | keep_as_is | LO2401K9VPBPJ 15-ezxsfqsveaeighb_format_jpg_name_large |

## Notes

- This report is read-only and writes nothing to Eagle or Supabase.
- It audits current Eagle-visible tags only; proposed AI tags stay in proposal/review artifacts.
- Use the review queue to decide taxonomy/cleanup work before any real cleanup apply.
