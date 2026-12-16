# Independent downward/source floor review — 2026-12-16

No candidate assets, runtime, navigation, or production data were changed.
These reports use native source metres and exact candidate floor BVH.

## Findings

1. **Current candidate car network:** 110,116 car nodes and 210,141 edges,
   3,974,303 total samples including node centres and edge spans every <=0.5 m.
   **Zero missing floor samples** at the existing +/-0.45 m tolerance.
   `downward-car-gaps-review.json` records the independent result.
2. **Original unfiltered graph:** 148,548 car nodes and 269,994 car edges,
   5,201,569 samples. 775,606 occurrences lack accepted same-level floor;
   only 5,916 occurrences (0.76%) hit an excluded downward surface.
   Largest groups are NJ01_Sidewalk5 and freeway corrugate/side/underside
   materials, consistent with structural underside or boundary sampling.
   These matches do not establish genuine road-deck holes.
   `downward-car-original-gaps-review.json` contains exact source groups,
   graph links and native positions for further inspection.
3. **Targeted inverted pavement-hole check:** among 337 downward road/tarmac
   triangles larger than 1 m², none had both an absent floor at the centroid
   and accepted same-height floor immediately beyond at least two edges.
   `inverted-road-hole-review.json` records zero strong adjacency candidates.
   This is a narrow geometric heuristic, not an exhaustive visual certificate.
4. **Broad downward classification:** of 236,260 source downward triangles,
   171,837 have horizontal projected area >0.001 m². 45,943 share same-level
   floor; 56,440 have another floor above; 69,454 do not. The final category
   includes roof, tunnel ceiling, pier underside and stair-back geometry.
   It must not be automatically added as driveable floor.
5. **Accepted underside-named source materials:** material names alone are
   insufficient to exclude them. `sw16_alley|1` and `sw16blockbaly|1` include
   surface patches with almost no floor above. NJ01 freeway groups mostly
   comprise small edge caps. The additional `road_bkn_06|3` group has 12
   triangles / 518.68 m² wholly beneath an accepted deck within 3 m at sampled
   centroids. Example [2353.3792, 29.2660, 1553.7602] has another floor +1.3319 m.
   It is a narrow future sourceObject/material exclusion candidate, but no
   harmful player-floor capture was demonstrated here. Do not blanket-prune
   all underside-named groups before rollout.

## Recommendation

Retain the candidate exact source floors and filtered car permissions for this
rollout. No demonstrated inverted-road blocker justifies adding all downward
faces or delaying solely for that speculation. Subsequent checks should drive
actual cars at full lane widths, turns and bridge approaches: centre/grade
coverage does not establish those behaviours or certify every player path.

The three isolated `review-*.mjs` scripts in `work/` reproduce the comparisons.
`street-orientation-review.json` and `accepted-under-materials-review.json`
contain the material/area classification details. All changes are read-only
review tools/reports; no commit or deployment was performed.
