# Real source arrival → hotel/food/shop → return flight — staged

This extends the existing source-address daily life and
[outbound airport adapter](../native-airport/README.md). It is staged on
`codex/liberty-named-venues`, not enabled on the live world. No private production
world was read, imported, reset or used as a fixture. The overall goal remains
active; this is not a complete city rollout or complete address-survey claim.

New canonical guests have distinct full engine brains, finite outside budgets,
prepaid physical source hotel rooms, actual inbound airline receipts and a
protected return-fare reserve. Admission is prepared off-world: a failed late
hotel/address proof rolls back all new IDs/RNG and never changes old people,
rooms, accounts or money. The receipt accounts for external inflow once, carrier
cash and hotel payment; real room and population capacities bound admission.
The source hotel bodies reuse the existing catalogue references from
[GTA Today](https://gtatoday.com/maps/gta-4) and
[GTA DB](https://gtadb.io/gta-4/landmarks); no extra map meshes/textures are shipped.

The booked plane uses a confirmed source stand/runway. Guests actually ride the
approach, wait until parked, leave in a staggered order, walk down the stand
stairs and along the audited apron/lift/concourse into the public terminal.
Only reaching that physical terminal writes their arrival receipt and increments
the city arrival counter. Their prepaid stay then uses normal source brain
choices, walk/metro travel, hotel check-in, real meals and shop purchases. At
checkout they return on the previously implemented source departure service.
The same whole guest brains remain retained pending bounded durable archival.

The actual global-tick proof in `cycle.json` admits four new guests with eight
synthetic residents, then runs **8,606 actual 15-game-second steps** (≈35.86 game
hours). No destinations, needs or purchases are forced. All four enter, check in,
eat and leave on booked return flights; six meals and four goods are purchased.
All four inbound/outbound tickets, source hotel addresses, entrance/exit receipts
and brain identities are recorded. A cold restore during the inbound walk keeps
whole-world JSON exact. Cash reconciles to ≈6.0e-11 H$ after recorded outside
inflow, outflow, issuance and trade; there are zero simulation faults. The small
fixture sets its own immigration day each step so resident population support
does not replace an eight-person test with 1,000 people; it does not suppress
visitor needs, routines or purchases and is never applied to production.

The optional automatic arrival policy dispatches real batches at a bounded
cadence and stops at its guest target. A separate actual-engine test admits two
groups over both runways and proves no early terminal arrivals or over-admission.
It is a canonical-visitor policy capped at 80; the separately existing 2,000
device-session tourists are not relabeled as durable canonical guests here.

Airport host capability 2 distinguishes actual inbound support from the earlier
departure-only host. Old tabs are fenced. The real server journal accepts new
paid manifests and their exact inbound walking state, cold-restores the same
guests and rejects missing admission receipts, invented people, duplicate brains,
changed policy/budget and mismatched paid hotel/ticket ledgers before append.
Ordinary client deltas cannot activate the arrival service. Source guest sets may
only grow by the new validated admission receipts; existing guests cannot vanish.

`webkit.json` uses the actual built game/LocalCityHost, 1,050 synthetic residents
and twelve newly admitted inbound guests. It observes the built worker claiming
capability 2, real inbound movement for all twelve guests, both planes at their
booked stands/runways and six acknowledged checkpoints, with zero JS errors.
Original 3D textures load, code facade triangles remain zero and roads download
once. This is Mac WebKit tablet/touch emulation, not physical iPad performance.

148 focused source/native/host/map tests plus 31 legacy browser-host recovery
tests pass, as do TypeScript/build/Cloudflare dry-run. The browser test fixture was
missing the existing optional-geography setter dependency: that fixture is now
supplied correctly so legacy host recovery tests run their actual startup again.
This is not an all-historical-suite pass claim.

```sh
LIBERTY_ARRIVAL_EVIDENCE_DIR=work/source-arrivals node --test tests-city/liberty-native-arrivals.test.mjs
node --test tests-city/local-host-session.test.mjs tests-city/local-city-host-client.test.mjs
npm run build
npm run check:cloudflare
# Serve dist on 18787; all civilization APIs are intercepted:
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18787 work/inbound-webkit 20000 --native-arrivals --webkit --tablet --require-source-3d
```

Still required before full city activation: bounded durable guest archival,
source car/curb/player-taxi adapters,
remaining source address/path surveys,
existing-world rollout/continuity and physical iPad verification. The live
handover flag stays off; page visits never silently migrate the saved city.

## Road-release integration follow-up

The public road repair release `e031e2e7d35ecba1` is merged into the staged
native branch. Source runtime identity, source map revision `2fa50faabf75a3d0`,
brain identities, finite accounts, and airport-route signatures are preserved.
The Vercel rewrite serves the unchanged navigation bytes at the old pinned URL;
the public endpoint was independently checked against the current asset.

A new built-game WebKit tablet run with the repaired source scenery and
1,050 residents plus 12 canonical arrivals passes with three acknowledged
synthetic checkpoints and zero JS errors. Both real runway manifests are used,
all 12 arrivals walk their airport access plans and retain source-hotel units.
The harness applies only the literal checked-in Vercel asset rewrite while
serving Vite preview; all civilization API calls remain intercepted.
`road-release-webkit.json` records the actual built worker claim, scene and
checkpoints. The logical source revision assertion now checks the immutable
runtime revision, rather than incorrectly requiring a visual-only road release
to change every resident identity pin. Fifty-six focused tests and the build
pass after merging. This still does not activate source-native lifecycle in
production or certify physical iPad performance.

### Unresolved source car topology

The physical road repair does not repair the source car routing graph. An
offline endpoint review at Randalls (`randalls-route-review.json`) finds the
west bridge anchor in car component `109971`, the island main deck in `169760`,
and the east bridge in `186077`. Several source ramp endpoints are also in
separate components or lack a close car anchor. Thus a zero-missing-floor centre
sweep must not be interpreted as connected native car journeys. Before enabling
native car/taxi service, repair these links using verified same-level asphalt
access and complete finite-width paths; do not add unverified straight edges or
change logical source pins merely to mask the mismatch. The current source
native lifecycle remains staged and uses its separately tested walking/metro
services.

## Existing paid-visitor handover follow-up

The explicit `includeVisitors: true` server request can now drain existing
legacy flights and paid journeys, then atomically adopt the same complete
people into source hotels and the confirmed source airport. Idle visitors have
independent holds; deadline/failure releases them without deleting the people
or their tickets. Old completed visitors retain full brains pending archival.
The new host capability and actual server journal/cold restore are tested.
See [the coordinated handover report](../visitor-handover-2027-01-02/README.md)
for actual legacy inbound/outbound flights, a natural 24-hour source stay,
144 focused tests plus a further server deadline case, and built WebKit results.
This closes the coordinated legacy-flight adapter item; the complete native
city rollout remains staged and the goal remains active.
