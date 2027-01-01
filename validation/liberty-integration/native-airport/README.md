# Source airport departure lifecycle — staged

The actual global engine now carries existing canonical hotel guests through
Francis Airport, onto their assigned aircraft and out of the city. This work is
on `codex/liberty-named-venues`, not activated on production. No live world was
read, reset, imported or used as a fixture. The city-life goal remains active.

This extends the [source homes, workplaces and visitor daily life](../native-visitors/README.md)
derived from the existing [GTA Today](https://gtatoday.com/maps/gta-4) and
[GTA DB](https://gtadb.io/gta-4/landmarks) catalogue evidence. It does not assign
unsupported real-world uses to airport buildings or claim an original GTA
terminal interior is traversable.

## Actual journey

- A guest must physically reach the confirmed `METRO:airport` public entry.
  A reserved return fare remains protected during meals, shopping and travel.
- An empty positioning flight approaches using an original marked stand's
  taxi path and runway. Both original runway directions are used. A plane must
  park before its passengers begin boarding.
- The same saved guests walk the common terminal ramp, lift and upper concourse,
  a constructed light skybridge and airside lift, original supported apron
  surfaces and a constructed boarding stair. Nine audited stand routes serve
  both runways. This is an explicit new terminal connection, not restored source
  interior geometry. The shared route data is 5.4 kB in the worker module.
- Every flight keeps its booked stand, runway, clock, ordered passenger manifest
  and compact source-pinned foot itineraries across saves. The renderer draws
  that actual plane at its booked stand without independently retiming it.
- At the aircraft door the existing airline account receives one real return
  fare. A previously paid durable receipt or legacy ticket is honored without
  another charge. The passenger then moves with that exact aircraft.
- Only after the aircraft's outside exit does the guest depart, release their
  hotel room and return their remaining finite estate abroad. Their full brain
  document remains in the canonical visitor records, marked pending archival.
  This does not create a resident death, replacement person or new money.

The actual global-tick proof has eight synthetic residents and twelve existing
paid hotel guests. All twelve walk, board and fly on two real manifests (10 + 2)
using both runways. The carrier receives 2,400 H$; all twelve full guest brains
and inbound receipts remain present. Exact whole-world JSON restores pass while
walking and aboard. Reconciled cash error is about 2.6e-12 H$ after recorded
issuance/trade/outflow, with zero simulation faults. A separate actual-engine
case honors a prepaid modern receipt and a paid legacy ticket without charging
either again. See `departure.json` and its implementation fingerprints.

## Source clearance and rendering

`access.json` records offline floor/body-volume checks against unchanged source
GLBs, supported apron floors and runway exclusions. It includes every common
access segment and full-height lift shaft. Source objects can extend outside
their streaming cells: the oracle now checks the union of actual geometry and
streaming bounds. A synthetic spill-floor/wall regression covers this correction.
Earlier city-wide clearance artifacts are historical and must be rechecked where
they relied on the old selection; this airport proof uses the corrected oracle.

Original textured 3D scenery, existing road code, source meshes/navigation,
source release `2fa50faabf75a3d0` and source bundle
`f7555c3279a4f8b798189185b71f7aae93ed5fab76b3e92e225a65dd70b92b34`
are unchanged. Small new access/collision pieces are batched with metro geometry.
No procedural facade scene, source extraction, extra map texture or source-body
BVH is downloaded by the game.

`webkit.json` runs the built full game and real LocalCityHost with 1,050 residents
and twelve canonical boarding guests. Every civilization API call is intercepted
locally. All twelve guests move along their saved route; both canonical planes
are drawn at the exact booked stands/runways. Six checkpoints are acknowledged,
with no JavaScript errors. Original textures load, procedural facade triangles
stay at zero and routing/rendering share one road download. This is Mac WebKit
with a touch/tablet viewport, **not a physical iPad FPS/memory measurement**.
`day-loaded.png` is the constructed concourse over the original airport scene.

## Durable continuity

Old browser hosts lack the new airport capability and cannot own a native-airport
world. Ordinary deltas cannot introduce/remove the airport adapter, erase or
retime aircraft, replace booked seats/itineraries, rewrite a paid fare or replay
departure receipts. The real server handler accepts actual walking, aboard and
completed-departure checkpoints, and cold journal recovery retains the same guest
and flight. Invalid flight/position/capability deltas leave the agreed world and
sequence unchanged.

The new server case exposed a general lazy-delta bug: native array methods saw
the proxy target's holes instead of the viewed elements. Adding the `has` trap
preserves normal `map`, `some`, `every`, `filter` and `in` behavior before commit.
Its regression verifies nested flight arrays without mutating the agreed base.

## Reproduce

Use Node 24 (the engine imports the project's existing pure TypeScript helpers).

```sh
node tools/build-liberty-airport-passenger-access.mjs --out=work/source-airport-access
LIBERTY_AIRPORT_EVIDENCE_DIR=work/source-airport node --test tests-city/liberty-native-airport.test.mjs
node --test tests-city/local-host-session.test.mjs tests-city/local-host-delta.test.mjs tests-city/liberty-source-clearance.test.mjs
node --test tests-unit/liberty-aviation.test.ts tests-unit/liberty-airport-metro-entry.test.ts tests-unit/liberty-online-visitors.test.ts
npm run build
npm run check:cloudflare
# Serve dist on 18787, then:
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18787 work/source-airport-webkit 20000 --native-airport --webkit --tablet --require-source-3d
```

The combined checkpoint/delta/clearance/native lifecycle/routine/hotel/airport
renderer/metro/session selection passes **143 tests**, including the prepaid
ticket and completed-departure journal cases. Build, TypeScript and Cloudflare
dry-run pass. This is not a claim that every historical reference-city/retired-F1
test passes.

Still required: actual source inbound admission, coordinated paid legacy-flight
handover, bounded durable visitor archival, source car/curb/player-taxi adapters,
remaining source address/path surveys, production rollout with existing-world
continuity and physical iPad verification. The production handover flag stays
off and its visitor guard remains. Nothing here silently replaces the live city.
