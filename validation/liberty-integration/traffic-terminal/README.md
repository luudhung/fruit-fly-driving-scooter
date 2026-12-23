# Traffic queues and direct Francis terminal metro entry — 23 December 2026

The new online cohort exposed two problems: follower IDs could stop their own leader, and nearest-door tourism concentrated too many visitors at the same storefronts. Completed driver footprints could also remain in the moving-traffic index. Online visitors still have a city-wide cap of 2,000; Times Square and central Manhattan retain their weighted audience.

- Following traffic now yields only to the car ahead. Crossing approaches arbitrate before entering, then check actual oriented car bodies along the curved path. Departures wait on the pavement until the shared curb is vacant. Completed/indoor/walking actors leave no phantom moving-car footprint. Congestion can still occur; these fixes do not promise an always-empty road.
- Opening guests distribute across the public sidewalk points and stagger their first departures over 8–60 real seconds. Venue selection accounts for customers already present or en route. Food/shopping customers enter the venue after physical arrival; their parked-car overlay is hidden while indoors. No private resident identity, brain, balance or save is reseeded.
- The airport's original metro street entry was on a parking-garage roof and was not approved for source walking. Its source-graph street access now starts at an audited public sidewalk point, with a constructed short ramp, compact lift and guarded concourse. All 20 street stations pass the pinned source-access proof.
- A second, direct exterior entry sits beside the original `am_ap_termwing.model.001` facade. A small constructed curb apron, lift and overhead connector connect the terminal area directly to the metro concourse. Actual player walks and lift rides pass in the full game. This exterior construction does not invent an edge in the resident source graph: original native resident/terminal routing migration remains a separate staged task.
- Metro collision floors are tagged as pavement, so the player remains supported on the new entry decks. Fleet and platform positions remain unchanged: 5 trains per direction on each of 5 lines, speed 21.

Original textured 3D scenery, roads, source navigation graph and immutable map release `2fa50faabf75a3d0` stay intact. The additional metro apron/bridge/lift are code geometry; no new map asset release or old map reintroduction is involved.

## Evidence

`local-verification.json`: 144 focused tests, plus the full game in Mac WebKit with touch/tablet emulation. The fresh synthetic 1,050-resident world receives a bounded session cohort; every civilization request is intercepted, including saves. No live private world is read or written. Matched car samples in the Times Square run move 18–55 world units between observations; actual airport player tests walk to both entries and ride to the concourse. Physical iPad FPS is not measured.

`airport-clearance.json` and `direct-terminal-clearance.json`: original detailed source triangle body/shaft/concourse checks. The direct terminal entry is derived from the original facade geometry, outside its overhang. Its apron is explicitly new construction, not a claim that a GTA-authored terminal doorway or indoor corridor exists there.

Reproduce offline geometry/access:

```sh
node tools/build-liberty-airport-metro-access.mjs --write-runtime
node tools/build-liberty-terminal-metro-connector.mjs --write-runtime
node tools/build-liberty-metro-access.mjs --write-runtime
```

Full game tests, with all civilization APIs intercepted:

```sh
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18790 work/qa-hub 1000 --webkit --tablet --require-source-3d --visitor-hub
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18790 work/qa-street-metro 1000 --webkit --tablet --require-source-3d --airport-metro-entry
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18790 work/qa-terminal-metro 1000 --webkit --tablet --require-source-3d --airport-terminal-direct
```
