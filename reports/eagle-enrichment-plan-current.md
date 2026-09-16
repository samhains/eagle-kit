# Eagle Enrichment Plan

Generated: 2026-05-26T01:27:59.312Z
Writes to Eagle: no
Writes to Supabase: no

## Policy

- Preserve existing metadata: yes
- Proposal-only before review: yes
- Eagle apply requires reviewed safe tags: yes
- Overwrite existing descriptions by default: no

## Summary

- Active items: 7973
- Missing descriptions: 1165
- Weak descriptions: 1323
- Missing core facets: 7972
- Search eval warnings: 0
- Tag review assignments: 57693
- Proposal batches: 6

## Ranked Batches

| Rank | Batch | Kind | Priority | Items | Reason |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | Generate missing visual descriptions | proposal_batch | 100 | 50 | Missing descriptions directly reduce search quality and can be filled through proposal-only AI without overwriting existing annotations. |
| 2 | Fill missing composition facet | proposal_batch | 92 | 7716 | composition coverage is 3% (7716 missing items). |
| 3 | Expand weak or source-like descriptions | proposal_batch | 80 | 50 | Thin/source-like annotations should become reviewable replacement proposals, not automatic overwrites. |
| 4 | Fill missing subject facet | proposal_batch | 71 | 6099 | subject coverage is 24% (6099 missing items). |
| 5 | Review high-impact legacy tag cleanup | cleanup_review | 70 | 57693 | Cleanup remains review-first; suggested cleanup previews are not human approval for Eagle writes. |
| 6 | Fill missing domain facet | proposal_batch | 65 | 5571 | domain coverage is 30% (5571 missing items). |
| 7 | Fill missing style facet | proposal_batch | 64 | 5501 | style coverage is 31% (5501 missing items). |

## Commands

### 1. Generate missing visual descriptions

```sh
node bin/eagle-kit.js propose --ids MPGJ1R1KTQXC0,MMAJI5HSB6X10,MMAJI5HQ3ELJG,MI30PG4J83F8P,MI30PHQ9RW6NB,MLH8DCEHEAID4,MI30PI2566OKC,MM7OQH878DOLO,MLH8DBQM2UVHC,MI30PMM2PAJOX,MI30PGG5BM7PV,MI30PLM35LI7P --include-images --limit 12 --out reports/eagle-ai-proposal-run-description-gaps-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-description-gaps-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MPGJ1R1KTQXC0 | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_____t28 代々木公園の工事中の壁めちゃくちゃかっこよかったけど何？ |
| MMAJI5HSB6X10 | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 |
| MMAJI5HQ3ELJG | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 (2) |
| MI30PG4J83F8P | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_GVNTHER_ Excalibur (1981) |
| MI30PHQ9RW6NB | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MLH8DCEHEAID4 | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MI30PI2566OKC | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_narwhal____ (2) |
| MM7OQH878DOLO | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_narwhal____ 清潔な水槽みたいな空間、好き |
| MLH8DBQM2UVHC | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_pix3lpixi3 Illuminated gravestones at a cemetery in Hafnarfjörour, Iceland |
| MI30PMM2PAJOX | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @_Strange_House |
| MI30PGG5BM7PV | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @03459k |
| MI30PLM35LI7P | 33 | 0 | generate_description | subject, medium, domain, style, lighting, color, composition | @0Bolzak0 Experimenting with textures and new custom brushes |

### 2. Fill missing composition facet

```sh
node bin/eagle-kit.js propose --missing-facet composition --include-images --limit 12 --out reports/eagle-ai-proposal-run-missing-composition-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-missing-composition-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MPGJ1R1KTQXC0 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_____t28 代々木公園の工事中の壁めちゃくちゃかっこよかったけど何？ |
| MMAJI5HSB6X10 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 |
| MMAJI5HQ3ELJG | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 (2) |
| MI30PG4J83F8P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_GVNTHER_ Excalibur (1981) |
| MI30PHQ9RW6NB | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MLH8DCEHEAID4 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MI30PI2566OKC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ (2) |
| MM7OQH878DOLO | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ 清潔な水槽みたいな空間、好き |
| MLH8DBQM2UVHC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_pix3lpixi3 Illuminated gravestones at a cemetery in Hafnarfjörour, Iceland |
| MI30PMM2PAJOX | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_Strange_House |
| MI30PGG5BM7PV | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @03459k |
| MI30PLM35LI7P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @0Bolzak0 Experimenting with textures and new custom brushes |

### 3. Expand weak or source-like descriptions

```sh
node bin/eagle-kit.js propose --ids MJ2T1QUENAGN6,MJ2T1QY79QNBU,MJ2T1QY78S2X1,MJ2T1QYVN8MMS,MJ2T1R0AHJZ54,MJ2T1QZQBMLEL,MJ2T1R043M77A,MJ2T1QZYUZPHL,MJ2T1QZW5ZNZT,MJ2T1R0NU6FEL,MJ2T1QTS7T5XE,MJ2T1QY2DHTRZ --include-images --limit 12 --out reports/eagle-ai-proposal-run-weak-descriptions-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-weak-descriptions-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MJ2T1QUENAGN6 | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo |
| MJ2T1QY79QNBU | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (10) |
| MJ2T1QY78S2X1 | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (11) |
| MJ2T1QYVN8MMS | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (12) |
| MJ2T1R0AHJZ54 | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (13) |
| MJ2T1QZQBMLEL | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (14) |
| MJ2T1R043M77A | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (15) |
| MJ2T1QZYUZPHL | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (16) |
| MJ2T1QZW5ZNZT | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (17) |
| MJ2T1R0NU6FEL | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (18) |
| MJ2T1QTS7T5XE | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (2) |
| MJ2T1QY2DHTRZ | 52 | 0 | replace_source_note_with_visual_description | subject, medium, domain, style, lighting, color, composition | Survival Condo (3) |

### 4. Fill missing subject facet

```sh
node bin/eagle-kit.js propose --missing-facet subject --include-images --limit 12 --out reports/eagle-ai-proposal-run-missing-subject-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-missing-subject-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MPGJ1R1KTQXC0 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_____t28 代々木公園の工事中の壁めちゃくちゃかっこよかったけど何？ |
| MMAJI5HSB6X10 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 |
| MMAJI5HQ3ELJG | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 (2) |
| MI30PG4J83F8P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_GVNTHER_ Excalibur (1981) |
| MI30PHQ9RW6NB | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MLH8DCEHEAID4 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MI30PI2566OKC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ (2) |
| MM7OQH878DOLO | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ 清潔な水槽みたいな空間、好き |
| MLH8DBQM2UVHC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_pix3lpixi3 Illuminated gravestones at a cemetery in Hafnarfjörour, Iceland |
| MI30PMM2PAJOX | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_Strange_House |
| MI30PGG5BM7PV | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @03459k |
| MI30PLM35LI7P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @0Bolzak0 Experimenting with textures and new custom brushes |

### 5. Review high-impact legacy tag cleanup

```sh
node bin/eagle-kit.js cleanup-impact --cleanup-plan reports/eagle-cleanup-plan-suggested-preview.json --apply-plan reports/eagle-cleanup-apply-plan-suggested-preview.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| dark | none | none | review_cleanup_replacement | color | dark -> dark palette |
| even | none | none | review_cleanup_replacement | lighting | even -> even lighting |
| bright | none | none | review_cleanup_replacement | lighting | bright -> bright lighting |
| gray | none | none | review_cleanup_replacement | color | gray -> grey |
| winamp | none | none | review_cleanup_replacement | domain | Winamp -> UI design |
| dim | none | none | review_cleanup_replacement | lighting | dim -> low key |
| environments | none | none | review_cleanup_replacement | content_type | Environments -> environment |
| figure | none | none | review_cleanup_replacement | subject | figure -> character |
| set design | none | none | review_cleanup_replacement | domain | Set Design -> production design |
| buildings | none | none | review_cleanup_replacement | domain | buildings -> architecture |
| light | none | none | remove_or_replace_vague_tag | none | light -> light |
| dramatic | none | none | review_cleanup_replacement | lighting | dramatic -> dramatic lighting |

### 6. Fill missing domain facet

```sh
node bin/eagle-kit.js propose --missing-facet domain --include-images --limit 12 --out reports/eagle-ai-proposal-run-missing-domain-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-missing-domain-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MPGJ1R1KTQXC0 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_____t28 代々木公園の工事中の壁めちゃくちゃかっこよかったけど何？ |
| MMAJI5HSB6X10 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 |
| MMAJI5HQ3ELJG | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 (2) |
| MI30PG4J83F8P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_GVNTHER_ Excalibur (1981) |
| MI30PHQ9RW6NB | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MLH8DCEHEAID4 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MI30PI2566OKC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ (2) |
| MM7OQH878DOLO | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ 清潔な水槽みたいな空間、好き |
| MLH8DBQM2UVHC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_pix3lpixi3 Illuminated gravestones at a cemetery in Hafnarfjörour, Iceland |
| MI30PMM2PAJOX | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_Strange_House |
| MI30PGG5BM7PV | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @03459k |
| MI30PLM35LI7P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @0Bolzak0 Experimenting with textures and new custom brushes |

### 7. Fill missing style facet

```sh
node bin/eagle-kit.js propose --missing-facet style --include-images --limit 12 --out reports/eagle-ai-proposal-run-missing-style-prepared.json
node bin/eagle-kit.js proposal-manifest --proposals reports/eagle-ai-proposal-run-missing-style-prepared.json
```

| ID | Audit | Quality | Recommendation | Missing facets | Name |
| --- | ---: | ---: | --- | --- | --- |
| MPGJ1R1KTQXC0 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_____t28 代々木公園の工事中の壁めちゃくちゃかっこよかったけど何？ |
| MMAJI5HSB6X10 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 |
| MMAJI5HQ3ELJG | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_deeef3 연희동 돌아다니면서 수집한 장식 패턴들 (2) |
| MI30PG4J83F8P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_GVNTHER_ Excalibur (1981) |
| MI30PHQ9RW6NB | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MLH8DCEHEAID4 | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ |
| MI30PI2566OKC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ (2) |
| MM7OQH878DOLO | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_narwhal____ 清潔な水槽みたいな空間、好き |
| MLH8DBQM2UVHC | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_pix3lpixi3 Illuminated gravestones at a cemetery in Hafnarfjörour, Iceland |
| MI30PMM2PAJOX | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @_Strange_House |
| MI30PGG5BM7PV | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @03459k |
| MI30PLM35LI7P | 33 | none | none | subject, medium, domain, style, lighting, color, composition | @0Bolzak0 Experimenting with textures and new custom brushes |

## Notes

- This plan is read-only and writes nothing to Eagle or Supabase.
- Prepared proposal commands still make no model calls unless `--execute` is added deliberately.
- Run `proposal-manifest` after preparing any batch to audit prompts and image availability before live model execution.
