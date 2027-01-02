# Coordinated existing visitor handover — staged

This removes the remaining blanket active-visitor rejection from the explicit
resident handover, when its caller requests `includeVisitors: true`. It is on
`codex/liberty-named-venues`; native lifecycle activation remains off on the live
world. No private production world was read, imported, reset or used as a fixture.
The complete city-life goal remains active.

The source hotel, restaurant and shop addresses use the already verified source
catalogue and its references to [GTA Today](https://gtatoday.com/maps/gta-4) and
[GTA DB](https://gtadb.io/gta-4/landmarks). Existing legal hotel IDs and paid room
books are preserved; native geography resolves them to real source bodies and
finite, separately identified guest units. This change does not resurvey buildings
or claim every source address has been finished.

## Transition and continuity

A server-issued request holds idle residents and visitors independently. Already
accepted rail, taxi, service, airport-walk and aircraft commitments continue in
their old coordinate system. The exact booked inbound manifest is honored; new
unbooked visitors, replacement manifests, inbound services and taxi recruitment
are suspended during the bounded drain. Existing airport shifts and paid jobs
are not cancelled. If they cannot finish by the deadline, holds are released
and the old world continues. A missing source hotel/workplace fails detached
preflight without partially moving people or changing their brains/accounts.

Only after the real legacy aircraft and passenger legs finish is a detached
candidate migrated. It receives source resident homes/workplaces, source hotel
units and the confirmed Francis Airport adapter. Arrival admission is installed
with target **zero**, so this migration cannot silently mint an extra cohort.
Enabling an ongoing canonical-arrival policy remains a separate deployment step.
The established source map/data identity and airport-route signature are retained.
The clock changes to 15 game seconds per real second at the recorded activation
instant, and the server re-anchors the existing lease at that exact instant.

People leaving during the drain retain their full brains and exit receipts;
the legacy automatic cleanup previously discarded these records even when the
visitor service had retained them. That cleanup now honors the explicit pending
archive marker, including after a later deferral. Durable bounded guest archival
is still required before full city activation; these pending records are not an
archive implementation and are not reduced to names or rendered substitutes.

Ordinary deltas cannot request/change the migration, replace a person or a paid
room/ticket, drop a guest on timeout, or invent an admission policy. Existing
modern and old-tariff tickets are honored. A guest whose stay has already expired
can reserve a genuine source return flight in the first post-adoption checkpoint;
valid source movement/boarding is not mistaken for an unfinished legacy trip.

The coordinated host advertises `nativeHandoverVersion: 1`. Pending requests and
retained records after deferral fence clients without that capability. The actual
server/journal test verifies request-before-adoption persistence, failed storage
without half-adoption, rejected edited identities/bookings/policies/positions,
and exact cold recovery of the accepted guests and rooms. Auth, disabled-by-
default activation, and active-owner exclusion remain in force.

## Evidence and limits

- `legacy-flight.json`: eight synthetic residents and ten already booked inbound
  guests advance through the actual legacy engine for 245 steps / 29,400 game
  seconds. The flight parks, all guests walk through the old airport and the
  aircraft leaves before source adoption. No new guest IDs are generated; exact
  cold recovery during the drain, whole-brain preservation, room books and
  liquid cash at adoption pass.
- `legacy-departure.json`: three real legacy passengers complete their old return
  flight in 365 steps / 43,800 game seconds. A prepaid modern ticket and an old
  60 H$ return ticket are preserved; only the one unpaid 200 H$ fare is charged.
  All three whole guest brains remain retained after departure and source
  adoption, with exact cold recovery.
- `adopted-day.json`: two existing guests and eight synthetic residents run
  5,760 actual 15-second global steps / 24 game hours after adoption. No needs,
  destinations or purchases are forced. Both guests check in, collectively buy
  six meals and two goods at the actual source doors, and retain their brain IDs.
  Cash reconciles to approximately 2.7e-11 H$ and there are zero simulation
  faults. The small fixture suppresses only its own emergency immigration at
  the **next** step/day boundary; it does not alter production population policy.
  The earlier day test had accidentally replenished the eight-person fixture
  at midnight; this was fixture inflow, not an observed merchant cash leak.
- `webkit.json`: the actual built LocalCityHost claims the new capability, adopts
  1,050 synthetic residents plus five existing paid guests and retains lifetime
  memory markers across five acknowledged checkpoints. Original 3D textures
  load, procedural facade triangles remain zero, and roads download once, with
  no JavaScript errors. This is Mac WebKit tablet/touch emulation, not physical
  iPad FPS/memory certification.
- `checks.json`: 144 focused lifecycle, routine, hotel, airport, handover, cleanup,
  journal, local-host and recovery tests pass, plus TypeScript/build and the
  Cloudflare dry-run. Code fingerprints and unchanged source manifests are
  recorded. A further real-server deadline case accepts a bounded deferral,
  rejects a dropped guest and cold-recovers the same paid person: 145 distinct
  checks in total. This is not an all-historical-suite pass claim.

## Reproduce

Use Node 24. All fixtures are synthetic; browser civilization APIs are intercepted.

```sh
LIBERTY_HANDOVER_EVIDENCE_DIR=work/visitor-handover node --test tests-city/liberty-visitor-handover.test.mjs
node --test tests-city/liberty-resident-handover.test.mjs tests-city/liberty-native-loader.test.mjs tests-city/liberty-native-lifecycle.test.mjs tests-city/liberty-native-metro.test.mjs tests-city/liberty-native-visitors.test.mjs tests-city/liberty-native-airport.test.mjs tests-city/liberty-native-arrivals.test.mjs tests-city/expired-world-data.test.mjs tests-city/local-host-session.test.mjs tests-city/local-city-host-client.test.mjs tests-city/local-host-delta.test.mjs
npm run build
npm run check:cloudflare
# Serve dist on 18787; the harness uses the checked-in Vercel navigation rewrite:
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18787 work/visitor-handover-webkit 10000 --native-visitor-handover --webkit --tablet --require-source-3d
```

Still required for the original city-life goal: bounded durable guest archival,
source car/curb/player-taxi services and their connected road topology, remaining
source address/path surveys, existing-world production rollout/continuity and
physical iPad verification. The Randalls car-topology review remains in
[the arrival integration report](../native-arrivals/README.md). Preserve the
original 3D scenery plus code roads while completing these tasks.
