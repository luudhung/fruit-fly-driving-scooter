# Source daily-life continuation, 19 December

Status: staged. Production world/lease/save and production map are unchanged.
This is not completion or activation of the whole native city.

The resident engine now selects actual source food/retail addresses. A meal can
consume food only at an open, physically reached food site; a shop/clothing site
cannot invent a meal. Source stores transfer finite stock and money once per
shopping interval. Receipts are attached to the physical site. Existing finite
financial contracts remain the recipients, without creating off-ledger wallets.
Arrival after closing is rejected. Actual timetable departures and walking speed
are always recalculated; conservative cached commute estimates do not become
saved train itineraries. Early arrivals wait at the real workplace until shift.

Initial housing assignment now considers every adult household member's required
workplace purpose. It keeps households together, legal home/job IDs, money and
brains unchanged. Established source homes and paid/committed journeys never
move because a job changes. The synthetic fixture's16 unreachable workplace
assignments are resolved without adding fake hotels/clinics.889 financial job
contracts have reachable assignments;887 residents work during the day. The two
remaining job records belong to17-year-olds, who do not enter adult work shifts.

population-day.json advances all1050 synthetic residents for24 game hours,
6048000 resident steps. All1050 remain alive and arrive somewhere;1045 have
sleeping frames. There are897 actual metro boardings and290 transfers. Finite
money error is3.725290298461914e-9 H$, with no unrecorded issuance/trade. Core
resident routines, site sampling and utilities run; all other global systems,
full host restore/lease handover, car/curb transfers and visitors remain gated.
Some generic proposed home/venue groups still need physical-body/use review.
The daily fixture is not a replay of the private production population.

64 focused tests and TypeScript/build pass. The external build directory was
independently checked against the current map inventory and includes no old map.
Mac WebKit with tablet/touch emulation passes main-game bridge driving and real
synthetic checkpoint saves with zero JS warnings/errors. All APIs were intercepted.
It does not establish physical iPad loading/FPS. A subsequent user report says the
physical iPad remains stuck on LOADING CITY ON THIS DEVICE; investigate the real
local host handover separately from these fresh-world tests.

Local workerd routines/checkpoint and process-restarted cold journal replay pass:
1050 brains, positions, finances and pinned walk/metro references are retained.
The delta is6885119 decoded bytes, below the unchanged12MiB limit. Warm steps in
that isolated local run have6ms median and14ms p95. These are not production
worker memory guarantees or iPad timings. Full native engine restore stays gated.

The optional cached-source pedestrian candidate was audited against every one
of100400 retained edges;68719 pass current permanent floor and source body tests.
This is a candidate/subset built from the older227943-triangle walk corpus;
the complete street inventory has631698 source walk faces. Neither this graph
nor failed local corridor/door probes replace production navigation. Two named
proposed destinations stay excluded. Search failure under the recorded local
raster/candidate constraints is not proof that the real GTA venue has no entrance.

Re-run core verification:

    node --test tests-unit/liberty-place-references.test.mjs tests-unit/liberty-building-uses.test.ts tests-unit/liberty-mode-graph.test.mjs tests-unit/liberty-crossing-bands.test.mjs tests-city/liberty-site-hours.test.mjs tests-city/liberty-resident-components.test.mjs tests-city/liberty-place-evidence.test.mjs tests-city/liberty-resident-geography.test.mjs tests-city/liberty-resident-engine.test.mjs tests-city/liberty-resident-routine.test.mjs tests-city/liberty-facility-registry.test.mjs tests-city/liberty-physiology-clock.test.mjs tests-city/liberty-metro-itinerary.test.mjs tests-city/liberty-native-metro.test.mjs
    npm run typecheck
    node tools/check-liberty-native-residents.mjs --metro --whole-day --facilities --named-venues

Large offline source caches, candidate navigation and browser screenshots are on
SSD OUTSIDE under Codex/liberty-pedestrian-finish-2026-12-19. The source .blend
was read only. No source vertices, original buildings or code driving floors moved.
