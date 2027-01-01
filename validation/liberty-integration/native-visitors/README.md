# Source hotel stays and daily visitor life

This work is staged on `codex/liberty-named-venues`. It is not a production
migration. Public main remains original textured 3D scenery plus permanent code
roads and the deployed all-fleet pass-through policy. No private live world was
read, imported, reset or used as a test fixture.

Existing canonical `cityVisitors.visitors` retain their whole brain documents,
IDs, wallets, prepaid hotel/airline contracts and return-fare reserve. Their
physical hotel units are separate from legal resident housing. The current
verified catalogue provides 665 simulated beds across three connected hotel
bodies, including The Star Plaza Hotel and The Emissary. Capacity is a simulation
estimate, not a claim about licensed real occupancy. Addresses/purposes reuse
the evidence collected from [GTA Today](https://gtatoday.com/maps/gta-4) and
[GTA DB](https://gtadb.io/gta-4/landmarks) and the original source geometry.

The actual global engine ticks those guests. They check into their prepaid
room first, then choose meals, shopping, attractions and rest through the same
brain decision and source walk/metro paths used by residents. Daily dining and
shopping intentions compete with other needs; only an actual on-site purchase
fulfills an intention. A journey may finish after its meal-time window without
losing its dining intention. Food and merchandise consume inventory and transfer
real cash. Visitors do not receive resident meal subsidies, payroll, household
ownership or free replacement funds. Meals preserve the return-fare reserve.
Source restaurant enterprises also require staff at the same physical source
branch and position; sharing an old contract label cannot serve remotely.

Francis Airport resolves explicitly to approved `METRO:airport` public terminal
access rather than a generic transport-purpose hash. New source actors pin that
access policy; older saved markers retain prior resolution while their paid
journeys finish. Airport staff report to this exact source access and hotel
staff have hotel-purpose workplaces. These are public access/reporting sites,
not a claim that aircraft crews already board source aircraft.

Hotel adoption uses a detached candidate and fails atomically for a committed
journey, missing paid room, duplicate identity, bad source door or capacity.
Repeated adoption validates without changing its receipt. Native source guest
saves require an explicit visitor host capability; old tabs are fenced. The
actual durable checkpoint handler validates guest positions, route/metro
ledgers, identities, booking fields, tickets, clock-based movement bounds and
the unchanged set of canonical guests before journal append. It cannot silently
lose one visitor, replace their brain or invent new airport arrivals. A deceased
guest's finite estate is returned abroad once and their saved brain is retained
pending an explicit archive adapter, without changing the resident death count.

The first natural full-day probe exposed zero meals/shopping despite successful
hotel check-ins. It was diagnostic evidence, not success. Daily intentions and
arrival-time dining behavior were implemented in response. The reproduction
below uses actual canonical ticks with 1,050 residents and 20 previously booked
guests, without forcing destinations, purchases or needs. It checks money against
recorded issuance/trade/visitor outflow and performs an exact engine restore
halfway through the day. `day.json` records the final code fingerprints and
results. `webkit.json` runs the actual full game/LocalCityHost with 1,050 residents
and five canonical guests; every civilization API request is intercepted. It is
Mac WebKit tablet/touch emulation, not a physical iPad FPS or memory measurement.

```sh
node tools/check-liberty-native-visitors-day.mjs --out=work/native-visitor-day --hours=24 --guests=20
npm run build
# Serve dist locally, then:
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18794 work/native-visitor-webkit 1000 --webkit --tablet --require-source-3d --native-visitors --visitor-hub
```

117 focused native/host/hospitality/cleanup tests pass. TypeScript, production
build and Cloudflare dry-run pass. This is not an all-suite pass claim; previously
documented reference-island/retired-F1 failures were not removed or relabeled.

Follow-up: [source departure boarding](../native-airport/README.md) now implements
the terminal-to-stand/return-flight leg on this same staged branch, with its own
canonical engine, durable checkpoint and WebKit evidence. The results below
describe this earlier hotel-life milestone; they do not activate production.

Still incomplete: source aircraft admission,
arrival/return-flight handover and archival, source car/curb/player-taxi adapters,
production lifecycle rollout/existing-world continuity, unsurveyed source
addresses and physical iPad performance. Guests reaching Francis wait for a
confirmed source departure; they are never deleted or charged again as a shortcut.
The coordinated production handover therefore still refuses worlds with separate
visitors before holding residents. Its enable flag remains absent from production.
Do not remove that guard until the actual source flight/terminal lifecycle is
implemented and verified. The overall city-life goal remains active.

Final 24-hour result at implementation commit `7a4cbfb`: all 20 guests checked
in and ate, consuming 39 real meals; 10 guests purchased 10 goods. All 889
employed residents had source workplaces; 874 received actual payroll during
the day. There were 1,627 metro boardings, no simulation faults and an
~−8.39e−9 H$ reconciled money error after recorded issuance. Whole-world JSON
was identical through the halfway engine restore. `checks.json` summarizes
the proof without equating assignment with attendance or claiming all visitors
must shop. The full-game WebKit test acknowledged five worker checkpoints for
1,050 residents and five canonical guests with no JS errors, original 3D scenery
and procedural roads. These results do not certify aircraft handover or physical
iPad performance.
