# Liberty City integration — active work, 2026-12-13

Latest staged simulation evidence: `validation/liberty-integration/native-facilities/`.
All 1,050 source routines completed a mechanical/financial 24-hour audit with
865 workplace assignments, 863 physical workers, 843 wage recipients and 881
actual metro boardings. Money is conserved including one settled death estate.
The new 15× physiology calibration and source facilities remain unactivated;
24 contracts have no reachable worksite, and global lifecycle/car/server migration
are still unfinished. User priority is now complete code geometry and iPad loading;
do not activate native simulation merely because this partial audit passes.

The user's goal is to finish the full living, source-faithful city and deploy it.
The verified code checkpoint `165400b` is now an **incremental production release**
(13 December, 15:20 UTC), not a completed procedural rebuild. Do not reset/reseed
the production world to test it. Older sections below describe their original
pre-deployment checkpoints; this paragraph supersedes their deployment status.

Rollout evidence: `validation/liberty-integration/rollouts/2026-12-13/README.md`.
The Worker was deployed first, preserving bindings/runtime/remote-only variables;
Vercel then deployed the fast-forward of `main`. All 492 public map dependencies
respond, audited obsolete map URLs return 404, and published game QA passed with
synthetic API interception, 50 metro trains, seven interchanges and 16 checkpoint
acknowledgments. Native geography/lifecycle, the approved 15× clock and 2,000
session visitors remain unactivated. The actual geometry reduction and full
living-city goal are still in progress.

## Deployment contains only the current new map

`npm run build` now defaults to GTA-only, both locally and on Vercel. The build
copies only the release named by `public/maps/liberty-city/manifest.json`, checks
all dependency lengths and SHA-256 fingerprints, and audits the final output.
Old map directories, extra map files and reference-city entry pages fail the
production audit. `npm run build:reference` is the explicit local source-reference
build; Vercel always remains GTA-only. No source map history is deleted.

Current release: `5f8bb748e5c8642b`, 492 dependencies, 180,973,608 bytes. See
`validation/liberty-integration/deployment-map-inventory.json`. This is a map
payload figure, not a claim of GPU-memory reduction or completed geometry work.

## Source-verified entrance access

Entrance candidates are no longer assumed safe because they are near a road.
The offline source audit checks ground across the full actor width and a swept
body volume against detailed original geometry. Its latest proof covers 2,769
door/mode cases and 10,780 candidate legs; 4,328 legs were accepted. Known blocked
doors remain blocked, unknown dynamic points retain nearest-anchor behavior,
and original navigation edges are not fabricated or widened.

The browser verifies fingerprints of the navigation, road, BVH and driving-mask
inputs before trusting compiled access. The bounded 48-pair browser audit passed
(47 previously routable, 48 after access selection). This is **not** an assertion
that every source door, road or sidewalk is now connected. The full game still
reports unreachable journeys needing further source inspection.

Evidence: `source-entrance-clearance.json`, `anchor-access.json` and
`browser-anchor-routing.json` under `validation/liberty-integration/`.

## Indexed source routing now runs in the browser

The real navigation worker now uses exact Float64 positions/via points and
integer adjacency tables instead of retaining a large graph of JS objects.
Source node IDs, modes, one-way links, component guards, approved repairs,
verified door policy and returned waypoint order are preserved. Route caches
also have a point-count budget. No new road link or coordinate rounding was
introduced. This is used by the actual game, not only a standalone benchmark.

All 48 representative source walk/car routes matched the previous router's
complete waypoint hashes and nearest-node records in independent Node processes.
After GC, retained JS heap plus array-buffer memory fell by 426,357,518 bytes:
467,470,156 to 41,112,638 bytes. These figures are **routing only**, not GPU,
geometry or total city memory. The tables occupy 32,146,154 bytes and reusable
search arrays 5,167,992 bytes; sparse labels/bins account for the remaining heap.

In real Chromium, the source routing worker including road/BVH/mask buffers
reported 4,192,812 bytes used heap and 88,837,983 bytes backing storage after GC.
The browser's 48-pair floor/access test passed. The built full-game synthetic
1,050-resident run received nine save acknowledgments with no errors/warnings,
and reported 60.0 FPS / p95 16.8 ms at 1280×720 on this Mac. This does not prove
performance for 3,000 people, the entire map, private production brains or iPad.
34 focused routing/client/repair tests, typecheck and the default build passed.

Evidence: `validation/liberty-integration/indexed-routing/`. The authoritative
resident migration is still pending. Do not activate a migration while legacy
travel and source travel disagree.

## Direct compact-source loading, browser and local workerd

The existing 4,386,451-byte navigation asset is now read directly into the same
numeric tables, without parsing a full source node/edge JSON graph. Its existing
canonical JSON SHA-256 is still verified before packed columns are exposed; a
wrong source fingerprint is rejected before table/repair allocation. No extra
binary map file is shipped. Ordinary JSON and original packed-v1 fixtures retain
their validated fallback. Immutable geometry, navigation bytes and map release
are unchanged. The manifest's stale edge counter was corrected to its actual
391,675 source records; the router still excludes the same zero-length edges as
before and adds only the two separately reviewed source repairs.

Independent JSON and direct-column decoders produced identical whole-array
SHA-256 records for all 14 table/identity/bin columns, in addition to the 48 full
walk/car route hashes and nearest-anchor/component checks. This proves the
navigation-table conversion, not completion of source building segmentation or
the full procedural geometry rebuild. 37 focused tests and the web build passed.

Real Chromium confirmed `packed-columns` with the original asset and no errors.
The built full game, using a synthetic 1,050-resident world and locally intercepted
API, acknowledged seven saves with no warnings/errors; it reported 60.0 FPS and
p95 16.8 ms at the tested Mac street view. This is not a citywide or iPad result.

A dedicated local-only workerd Durable Object loaded the same source asset
alongside the actual synthetic 1,050-resident engine, preserved all brain IDs and
wallets during loading, ran one simulation tick and returned the same 48 route
hashes. Production bindings, data and migrations were not touched. The local
workerd heap inspector did not provide a usable measurement, so this does not
prove the production 128 MB memory limit or private-world capacity.

Evidence: `validation/liberty-integration/direct-routing/`. Reproduce the server
fixture with `node tools/prepare-liberty-routing-local-qa.mjs`, then the pinned
Wrangler's `dev --config work/routing-local-qa/wrangler.jsonc --local --port 18791
--persist-to work/routing-local-qa/state`, and
`node tools/check-liberty-routing-local-qa.mjs`. This isolated entry point and its
ignored configuration are test-only, not a production deployment target.

The source-native address/walking adapter is now implemented as the explicitly
staged checkpoint below. Production host/lifecycle activation remains pending.

## Canonical source addresses and walking — staged, not activated

`worker/liberty-resident-geography.mjs` allocates physical source residences
with separate per-household units and bounded resident capacity. It preserves
existing private job/business/ownership contract IDs, every brain, and money.
Shared old residential addresses can be visited without granting another unit.
The catalogue's capacity/purpose assignments are simulation estimates; this
does not prove individual segmentation or the real use of every source house.

Eligibility uses the router's actual **explicitly approved** access candidates,
including alternate anchors, rather than nearest-node or stale catalogue
component labels. 551 of 720 prototype locations qualify; 169 remain excluded.
230 source housing addresses share walk components with food and shopping.
The reported 20,428 bed estimate is an allocation bound, not a population target.

The engine's `startJourney` / `moveFly` now dispatch marked native actors to
source-coordinate itineraries, consume real 3D path distance over corners and
grades, and record arrival only at the source door. Unsupported car/metro modes
fail closed. Committed train/plane/taxi/service journeys are deferred unchanged.
Normal engine hosts never install or invoke this new provider yet.

In the offline 1,050-resident synthetic fixture, 1,000 addresses were migrated
across all five boroughs. The remaining 50 are at the retired military-base
location and have no source service replacement yet. All complete brain
documents were unchanged by address migration; IDs, wallets, savings, debts,
jobs and ownership contracts remained unchanged through ten actual engine
walking journeys (two per borough). Saved mid-trip itinerary copies reached
the same physical door. This is a mechanical walking proof, **not a running
native city day/schedule or a production-world migration**.

Native observer records use physical source location IDs and positions. The
renderer displays those positions directly, without another hashed home or
independent visual trip/arrival clock. Native UI location records omit technical
source mesh names. No invented decorative residents are added.

126 focused tests, typecheck/default build and the full 48-pair source routing
parity check passed. Map inventory still includes only release
`5f8bb748e5c8642b`, zero old map releases. Evidence:
`validation/liberty-integration/native-residents/`. Reproduce offline with
`node tools/check-liberty-native-residents.mjs` using Node 24; that tool forbids
network requests and operates only on freshly synthesized residents.

**Next required activation work:** global source services and staffing (the
staged resident routine below is now implemented); replacement of the 50 retired military
destinations; source lane/curb walking-to-driving and actual metro/airport
handover; sidewalk/motorway restrictions; host capability/save protocol and
coordinated source-world restore. Global `tick` and restore intentionally reject
this staged native format before old geometry/services can modify it. Direct
`tickFly` now runs the isolated native routine below. Do not remove the global
guards just to activate it. Existing regular
worlds and the current host protocol are unchanged. No native-city FPS, 3,000
resident capacity, iPad performance, full procedural geometry completion, or
production deployment is claimed.

## Clocked native resident routines — source commute gap measured

Native `tickFly` now uses the same resident's saved brain, neural motor/bias
outputs, individual work hours, needs, learning, finite food stock, payroll and
bank/household accounts. Physical source sites and their opening hours filter
choices. Work time starts after source arrival, excluding the movement portion
of that tick. Night sleep requires entering the actual mapped home door. Old
housing purchase geometry and old district-coordinate multipliers are bypassed
for native actors; home ownership/history records are retained. In unified city
mode, public payments use the shared treasury and do not grant old immigration
benefits. Native home/work visits cannot consume remote store stock.

School/medical presence also checks physical source facility identity, rather
than just a shared old service alias. Treatment across compatible old aliases
works only when clinician and patient are actually together. Clinic billing now
records the one payment once instead of duplicating expense/transaction counts.

Native semantic perception uses the 1,719 original source building bounding
boxes and source actors. These are conservative semantic occluders, not exact
triangle visibility. Legacy urban geometry/fleet are excluded. Public indoor
patrons can see each other; private home units remain separate. New own-address
and observation records carry a coordinate revision: old memories/milestones
remain, but old-map fire coordinates cannot become a new-map fire.

The offline `--day` audit ran 7,200 real engine resident ticks (ten residents,
24 game hours, two per borough), with finite motion and unchanged brain IDs.
Its result is **partial**, not a working native city day: walking-only travel
with the current 120× clock consumes too much of many commutes. The next work
must provide canonical metro/car/curb transfers rather than activating this
walking-only mode. The source curb inventory found 223/230 used housing
addresses with source curbs, 147 with approved car anchors, and **zero** with
an explicitly approved walking anchor at that curb. Safe boarding legs still
need compilation; do not assume a car endpoint proves pedestrian transfer.

50 final focused native/perception/self-model/finance tests and the production
build passed. A broader run reported 1,067/1,070 city/neural tests and 470/473
unit tests passing, with the same six previously reproduced reference-city
failures. The final focused run additionally covers the subsequent clinic and
home-door refinements. Evidence and commands:
`validation/liberty-integration/native-routines/`;
`node tools/check-liberty-native-residents.mjs --day` (Node 24, offline only).

Asset packaging still contains only the current new map release. The shared
engine bundle **still includes legacy geographic constants for compatibility**;
removing old folders is not proof that all old geography code is removed.
That split, full native services/restore, full procedural geometry reduction
and final production deployment remain part of the goal.

## Metro frequency, speed and Jersey alignment — integrated frontend

The user clarified that the **line is long**, and requested five trains in each
direction and 1.5× speed, retaining the train length. The shared source schedule
now runs ten three-car trains per metro line (50 across five lines), speed 21
instead of 14 source units per real second. Each direction is uniformly phased.
The authored source railway is separate and retains its previous one visible
train per accepted segment. No extra decorative resident or duplicate brain
was introduced to fill these services.

The same schedule drives the rendered fleet and passenger journey planner.
The planner considers all ten physical train IDs, includes the actual walk into
the train while doors are open, and leaves a boarding margin. Sampled boarding
waits are about 23–52 real seconds; scheduled headways are 25–54 seconds. This
does not promise zero waiting or a full passenger-capacity/reservation system.
Actual canonical native resident metro/curb/service integration is still pending.

Two correctness issues were fixed alongside frequency: a stop now follows its
own authored path occurrence rather than snapping to a later revisit, and
terminal crossovers keep train positions/rails continuous when reversing. Tiny
test branches use explicit one-train geometry fixtures; real source services
all retain five per direction at the requested speed.

Jersey's old 38-high route contained repeated corridors and short detours that
caused overlapping trains with the larger fleet. Its replacement stays level
at 64, uses straight cardinal sections and rounded corners, preserves all seven
Jersey stop IDs and every network interchange, and shortens its path from about
7.2 km to 3.34 km in source units. All five lines' sidewalk lift/support layouts
were rebuilt against the complete visible export. The source audit checked
46,894 train body poses, 473 support feet and 20 stations with zero reported
source-building/road conflicts. Twenty-five unsupported sampled support slots
remain omitted rather than placing a column in a road; this is not a structural
engineering claim. Geometry is a source-pinned code overlay: immutable original
map release files were not edited, and unexpected service inputs are rejected.

Fifty trains use only 15 instanced fleet draws (three per line). The complete
same-line fleet audit sampled 8,212 frames at 0.25-second steps and exercised
36,892 boarding cases, with zero sampled body overlap. This is sampled evidence,
not a continuous proof of all inter-line, body or passenger clearances.

68 metro-related checks, typecheck and production build passed. A real built
Chromium full-game run at 1280×720 on the Mac, with a fresh 1,050-resident fixture
and all remote APIs intercepted, observed 50 total/35 nearby metro trains,
five lines, seven interchanges, seven save acknowledgements, no console
errors/warnings, 60.0 FPS and p95 16.7 ms at the tested street view. The existing
projection still reports 725 unreachable resident journeys; this feature is
**not** completion of native city geography or citywide/iPad performance.

Evidence: `validation/liberty-integration/metro-frequency/`. Reproduction:

- `node tools/build-liberty-metro-layout.mjs <complete-visible-source-export> --write-runtime`
- `node tools/check-liberty-metro-frequency.mjs`
- `node tools/check-liberty-game-offline.mjs http://127.0.0.1:18788 work/metro-frequency/full-game 20000`

The map packaging audit still contains just the current new release and zero
old map releases. No production world or deploy was accessed. Next work remains
canonical source metro/curb boarding, native services/restore, finite tourism,
actual geometry reduction and final production verification/deployment.

## Canonical source metro and the approved 15× clock — staged

The user explicitly selected **one real second = 15 game seconds**. Native
migration now changes the rate without rewinding simulation age or replacing
brains. Renderer fleet sampling, resident itineraries and the clock label use
that same rate. Regular existing worlds retain 120× until the coordinated native
host/restore rollout; this is not an already-published clock change.

The canonical engine now owns each resident's serializable source metro journey:
verified street path, physical lifts/platforms, actual line/slot/train ID,
interchange, alighting and the final source door. Fare comes from existing money
or savings once per journey; transfers do not charge again. An unaffordable
passenger exits along the real station access instead of attaching to a train.
Public markers omit the private plan/event ledger. A real local-save journal
base plus acknowledged delta is cold-replayed mid-train in the regression test;
subsequent boardings, fares and destination arrival remain consistent. The full
native `restoreState`/global tick guard is still present pending lifecycle work.

Both platform directions now have source-clear lift landings. Bohan's former
bridge-approach stop was moved onto its actual housing-side walk component;
using a nearby isolated sidewalk sliver had been insufficient. The code layout
signature is `07d13d27ec4b11db`. The source body audit sampled 46,396 train poses
and checked 471 support/access feet with zero recorded source conflicts; 22
unsafe support slots remain omitted. The station entrance compiler accepted
65/77 legs at 19/20 street stations after full-width non-driving floor and body
checks. Airport street access stays blocked. These are endpoint/sampled checks,
not proof of all static platform spans, boarding gaps, inter-line geometry or
interior source sidewalk edges.

Five actual engine trips, one from every borough, reached real cross-borough
source destinations on the shared train timetable. Mid-train reconstruction
preserved the itinerary, and IDs/jobs/ownership plus total finite money were
preserved. The five sample plans occupy 25–54 KB each before further route
representation work; this is a capacity concern, not a saving claim.

The native routine also estimates actual walking/metro duration before a shift,
departs early, waits at its source workplace and earns nothing before the shift.
Old private venue account IDs missing from the metadata now have explicit
purpose aliases to verified GTA sites (hotel, utility and civic services). No
old map building is recreated. The synthetic 1,050-resident handover maps every
resident; five idle people with no reachable replacement for their removed
venue start at their assigned verified home with a recorded handover receipt.
Committed paid/flight/train journeys still remain deferred rather than reset.

The 24-hour sample runs 57,600 actual resident ticks for ten people at 15× with
source metro enabled. It records commuting, work and real home sleep; some
employment destinations/shifts remain uncovered. It does **not** advance global
services or establish a working whole-city lifecycle. A larger one-step source
trial exposed the next concrete limits: all 1,050 residents require ~9.1 seconds
to plan at the synchronized morning boundary and create a 23,702,059-byte save
delta, above the unchanged 12 MiB decoded limit. This fails the activation
capacity check. Do not remove the guards or raise the upload limit to hide it.
Next work must bound planning and store exact source route references instead
of repeating large waypoint records.

180 focused checks and the production build passed. The built legacy-compatible
full game test with a fresh 1,050-resident fixture received nine checkpoint
acknowledgements, no console errors/warnings, 50 trains (five each direction on
five lines), seven interchanges, 60.0 FPS and p95 16.8 ms on the tested Mac view.
It does not prove native population/iPad performance. Source meshes are still
present; a complete lightweight procedural reconstruction remains unfinished.

Evidence: `validation/liberty-integration/native-metro/`. Reproduce with Node 24:

- `node tools/build-liberty-metro-access.mjs`
- `node tools/check-liberty-native-metro.mjs`
- `node tools/check-liberty-native-residents.mjs --day --metro`
- `node tools/check-liberty-native-residents.mjs --population-step --metro`

No production state, lease, credentials or deployment were accessed by these
trials. Frontend changes remain in the integration branch/PR, not deployed.

## Exact source route references — population save bottleneck fixed

This checkpoint supersedes the save-size failure immediately above. Canonical
native walking and metro street legs now save references to exact node/via
columns in the verified source graph, plus exact literal endpoints. No Float32
conversion, coordinate rounding, resampling, widened roads or invented links is
used. A source/release revision is required before durable references are
produced; a mismatched table or invalid reference is rejected. Ordinary reference
worlds and existing waypoints retain their previous representation. Public
resident markers omit these private walking routes too.

All 48 full source walk/car routes still match the independent object router,
including waypoint order, endpoints, nearest records and one-way/mode behavior.
The router cache now retains integer references rather than copied coordinate
objects. Metro walking samples use cached cumulative lengths and a binary search;
the five actual source trip ETAs and train IDs are unchanged. The five private
metro plans now occupy about 8–13 KB instead of 25–54 KB.

On the same synthetic 1,050-person synchronized departure, save deltas fell from
23,702,059 to 6,533,753 bytes without increasing the 12 MiB decoded limit. There
are still 1,003 actual departing residents and 169 metro plans. A conservative
street-access lower bound skips metro searches only when access alone cannot
beat walking; it never acts as a route. Repeated destination access searches
within a plan are shared. With a bounded 256-route source cache the last Node
trial takes ~6.4 seconds for the initial planning burst. Its next 60 resident
steps have p50 24.9 ms / p95 38.0 ms; the last five-step save delta is 1,554,444
bytes. The initial burst still needs preload/budget treatment before activation.
These are resident routines, not a completed global service lifecycle or FPS.

An isolated **local workerd/SQLite** Durable Object also migrated all 1,050
synthetic residents, ran their source routines at 15× and durably saved a
7,092,101-byte delta after 60 steps. Reading the journal retained canonical
private-brain, finance, exact-position and source-itinerary signatures. Its
measured warm routine steps were p50 19 ms / p95 30 ms in the last run. The
historical archive fixture is empty. After stopping and restarting local
Wrangler/workerd with the same SQLite directory, a separate cold read retained
the same signatures and validated 749 ongoing source walks plus 169 metro
itineraries. This does not establish the production
128 MB memory limit, private-world archives, complete native engine restore or
production capacity. The native global tick and `restoreState` guards remain.

184 focused checks, typecheck/default build and the five source metro trips
passed. The latest built legacy-compatible Chromium run acknowledged eight
synthetic checkpoints with zero errors/warnings, 50 trains, seven interchanges,
60.0 FPS and p95 16.7 ms at the tested Mac view. The only map payload remains the
current release; no production deployment or live/private state was touched.

Evidence: `validation/liberty-integration/source-route-references/`. Local DO
reproduction (never deploy this fixture):

- `node tools/prepare-liberty-native-local-qa.mjs`
- `node_modules/.bin/wrangler dev --config work/native-local-qa/wrangler.jsonc --local --port 18792 --persist-to work/native-local-qa/state`
- `node tools/check-liberty-native-local-qa.mjs`
- Restart that local Wrangler process with the same persisted directory, then
  `node tools/check-liberty-native-local-qa.mjs --cold`.

Full source services, car/airport/taxi integration, finite tourism, large geometry
reduction, authoritative host activation and public deployment remain required.

## Durable progress fixes

Repeated field names in long route arrays pushed browser save deltas above the
existing 12 MiB decoded limit. The opt-in `flat-route-records-v1` representation
stores shared field names once, preserves exact values/optional fields, and does
not trim resident brains, money or history. The client sends it only after the
server advertises support. The 13:00 synthetic 1,050-resident diagnosis reduced
the same delta from 13,171,900 to 8,779,874 bytes without raising the limit.

The real game/LocalCityHost preview test received four checkpoint acknowledgments
with zero console errors or warnings. Its API was intercepted locally: no private
world, lease or production save was read. The separate real local workerd/SQLite
test accepted a 3,794,108-byte route delta, treated a duplicate idempotently,
rejected an unsafe patch, then cold-restarted and retained identical canonical
brain-identity, finance and route signatures for all 1,050 synthetic residents.
Object property insertion order is deliberately excluded from these signatures;
waypoint order, keys and all numeric values remain included.

Evidence: `full-game/report.json`, `checkpoint-diagnosis.json` and
`cloudflare-local-save.json` under `validation/liberty-integration/`. No resident
records or credentials are included in these reports. Local SQLite fixtures and
temporary resume credentials stay under ignored `work/`.

### Rollout order and rollback constraint

1. Deploy the Cloudflare decoder and feature advertisement first, after checking
   the intended account/Worker and preserving configured variables/bindings.
2. Verify a canary save/resume before deploying the new frontend.
3. Deploy the audited current-map frontend; verify its published manifest and
   that obsolete map URLs do not serve old map payloads in the new deployment.

Old clients still use their existing opcodes. However, after a new opcode has
entered the durable journal, rolling back the server to a pre-decoder version
would make that journal unreadable. Keep the decoder during rollback, or first
materialize and verify a compatible base. Storage does not roll back with code.
No production command has been run at this checkpoint.

Wrangler is now a pinned local development dependency (4.173.1); Worker scripts
use that version. Production configuration, compatibility date and DO migrations
are unchanged. Worker deployment dry-run and the default web build passed.

## Regression status

The focused integration/runtime/recipe suites passed 208 checks. The broad runs
were **not green**: city 1,026/1,036 and unit 409/416 initially passed. Eleven
failures were stale test boundaries (missing existing profile/observer imports
or the viewer's imported-map variable); their dedicated reruns now pass without
weakening behavior assertions. Six remaining reference-city failures reproduce
on the untouched original checkout at `5dbb531`: one motorway-sign obstruction,
two aircraft-retirement assertions, one old island itinerary, and two old F1
arrival/immigration tests. They are recorded rather than hidden or reported as
successful. The code/timing for these reference systems was not changed here.
See `validation/liberty-integration/checks.json` for the individual run results.

## Remaining before the entire user goal is complete

- Reduce actual source geometry/render cost substantially while preserving the
  original geography, alleys, courtyards, silhouettes and distant detail. Writing
  geometry in code alone does not reduce triangle count. The current map still
  includes detailed source meshes; compression is not the requested end goal.
- Complete authoritative source-native facilities, homes and journey migration
  with identity/job/finance/history preservation. Current building-use metadata
  and renderer projection are not a completed simulation-geography migration.
- Finish finite session tourism and real airport stair/apron/terminal transfers;
  wire it into the main game, including actual taxi boarding/alighting. The
  3,000-citywide prototype is not activated in this main-game build.
- Review remaining roads, metro/rail alignments, airport/runway clearance and
  pedestrian routes across the map, then validate real gameplay.
- Run full populated gameplay performance tests. The attached Mac browser test
  is not a physical-iPad test or evidence of 70 FPS on the user's iPad.
- Deploy and verify the actual public game after the remaining integration is
  ready. Do not describe this checkpoint as already deployed.


## 15 December: regional loading ready for incremental rollout

Map candidate `40e81add3848863e` replaces the mandatory monolithic overview with
194 independently decoded exact-source regions. All 1,434 accessors are compared
against the original immutable GLB, not merely the splitter's own hash manifest.
The unchanged shapes use bounded near/far caches; only the main map owns physics.
Accepted Chromium/tablet and matching WebKit/tablet fixtures open the full game
and acknowledge synthetic saves with no console errors/warnings. Recorded map
resources change from 511.6 to 293 MiB; this is not physical-iPad proof or 70 FPS.
The source triangle count is unchanged: this is loading infrastructure, not a
completed procedural city. See `validation/liberty-integration/regional-streaming/`.
The pavement support fix `aa08d47` is already public. Regional loading remains a
candidate until its deployment receipt and public asset verification are recorded.

Regional rollout completed 15 December: commit `488c02b` is live at the existing
Vercel domain. Independent public checks verified exact HTML/manifest/inventory,
685 successful dependency URLs and obsolete monolithic overview/map URLs returning
404. Public-domain Mac WebKit tablet emulation opened the game with six synthetic
checkpoint acknowledgments and no console errors/warnings (12.407 s cold readiness,
293 MiB map resources, sampled 58.4 FPS). All city API writes were intercepted;
the user's production lease/save was not claimed/reset by QA. This supersedes
the preceding candidate deployment status, not the unfinished full code-city goal.

## 15 December: partial code facades ready for incremental rollout

Candidate `c6ce6db759afc14e` converts eligible opaque facade materials on 141 near tiles to texture-free code shading and exact-boundary planar retopology. All 197 tiles have independent source/output coverage validation. Only 0.113% of source triangles are removed; this is not a completed lightweight code city, and the download inventory increases by 8.7 MB. Mac WebKit touch emulation opens this full game with 27,259 visible code facade triangles, five synthetic save acknowledgements and no console errors/warnings. 155 focused tests and build/typecheck pass. See `validation/liberty-integration/code-facades/`. This visual rollout does not activate the staged native clock/facility host.

## 15 December: concrete screenshot bridge drop and stale deployment tabs

The broad classified-floor audit missed a real unclassified source deck at the New Jersey lift-bridge east intersection (native x about 660, z 600). Source art was at 18.47 m; the code floor was at 8.68 m or absent. Candidate `bfa7a4b254b937be` adds 67 exact source floor faces as permanent texture-free code pavement and retires matching old art. Real car sweeps in four directions reproduce the drop before and pass after; the lower road remains separate. This counterexample invalidates any inference that all visible roads were proved safe merely from the older classified-floor centroid audit.

A visual release guard now waits for final durable progress or complete device recovery, reloads once per new map and restores the observer pose. Real WebKit synthetic-world rollover passes with the exact same observer position. When cloud and device recovery both fail, it retains the private worker and blocks reload. Flying over water no longer churns neighborhoods to find a floor under the camera. The actual statue is retained and rendered at its correct island coordinates. 92 focused checks, typecheck and build pass. These are incremental repairs; the complete code-city, native facility/clock activation, full populated traffic/tourism and physical iPad performance goals remain unfinished. Public release requires the separate receipt in `validation/liberty-integration/bridge-and-map-updates/`.

## 16 December: scope clarified; original 3D models with complete code streets

The user reports substantial physical-iPad lag and explicitly permits restoring
original retained 3D buildings/bridges. A complete procedural building conversion
is no longer required. The current priority is source-faithful, complete **code
streets and reliable driving**, followed by physical homes/shops/venue locations.
Do not resume the waived whole-building conversion merely because older sections
above describe it. The persistent goal was cleared by the user; the direct road
review/deployment request remains the current task.

The rollout worktree contains an offline candidate in
`work/retained-3d-streets-candidate`; it is **not deployed** yet. All 197 near
regions use the original 3D source; 141 former partial code-facade regions were
restored. 127 near regions have independently verified removal of 15,702 matching
legacy street-art faces; every retained oriented world-space triangle is exact.
The 194-region scenic fallback and clean/stable night-window recipes remain.

A whole-scene material-first street inventory examines 22,972 placed objects and
24,473 candidate groups. 1,208,022 accepted original street/walk faces compile to
1,207,633 physical triangles by sharing only identical Float32 vertices and
oriented duplicate faces. No vertex weld tolerance, surface approximation,
height flattening, rectangle infill or source coordinate movement is used.
4,832,088 independent source samples have no absent code floor. Reviewed
source-tunnel faces receive a separate dry mask below sea; water and unmarked
submerged geometry do not become dry. Underpass recovery height follows the real
minimum dry floor. Downward source street faces are being independently checked
for underside/orientation omissions before final rollout.

The original vehicle graph included unsupported structural/grass/raised points.
The candidate removes vehicle permissions at unsupported nodes/portal polylines,
retiring 11,971 vehicle-only nodes and 29,886 vehicle-only edges while preserving
retained source IDs, coordinates, portals and original pedestrian permissions.
All remaining 110,116 car nodes and 210,141 source car edges have centre/grade
support at <=0.5 native metre spacing (3,864,187 checks, no misses). This is not a
full-width lane/turn/body proof. With the two reviewed source bridge repairs,
the largest car component has 61,382 nodes; borough connectivity and real drives
still require final runtime checks.

Door access was re-audited against the new exact code floor, original 3D body
geometry and permanent floor planes as overhead/body obstacles: 10,741 legs,
4,367 accepted, 1,689 entrance/mode rows with verified access. Final fingerprints
are being compiled for the new graph/floors, including station access. The graph
uses dense identity arrays to keep exact retained IDs under the existing 24 MiB
canonical navigation limit. Every unpacked node/edge/portal is independently
compared with its previous encoding. A numeric lookup avoids a duplicate huge
string Map: all 203,362 IDs are checked; isolated Node measurements save 7,267,832
heap bytes at a cost of 861,332 typed-buffer bytes. The bare route-floor loader
also avoids unused render chunks/normals. These are narrow memory checks, not
physical-iPad FPS claims.

Source geography/facility/15x-clock/native lifecycle/tourism work in the complete
worktree remains staged. No private world, residents, brains, money or save
journals have been read, reset or migrated for this visual/runtime candidate.
Do not describe it as public until the deployment receipt and public asset/game
checks exist. Public production last verified remains commit `28a2b26`, release
`d6ead45a22516d3c`.

### 16 December: verified retained-3D/code-street rollout candidate

Candidate release `bccddf56ac2ab8e4` is now assembled: 689 dependencies,
222,765,704 bytes. `validation/liberty-integration/complete-code-streets/` records
the final graph/access fingerprints, all-source floor checks and actual drives.
The separate downward-face review found no high-confidence inverted-road hole
requiring unsafe addition of ceilings/undersides. Four junction car traversals
and ten northern bridge/approach traversals pass with no falls; independent
centre/height coverage does not prove every width/turn/body journey. Source door
proof accepts 4,367 of 10,741 legs; 19/20 station accesses remain verified, with
the airport station intentionally blocked. Unreachable city journeys remain.

The explicitly delegated taxi agent fixed the real passenger's opposite front
seat and chassis-relative heading/pitch; WebKit forward/side-seat images and 20
focused tests are saved. A second user-requested agent restored eight exact
Manhattan suspension/anchor assemblies removed by an overbroad cable filter:
38,672 triangles, one permanent draw call, no textures/collision. All old skyline
records/coordinates remain exact. These cable/facade changes do not move roads.

Clouds are now a painting inside the existing sky pass: one 64 KiB base noise
texture with mipmaps, soft sun-facing shading, real-time drift and authoritative
hour/weather colours. WebKit verifies day/sunset/night/overcast and clean disposal.
No cloud particles, simulation, additional lights or shadow passes are used.

219 focused tests, typecheck and current-map-only build pass. The real full game
with a fresh synthetic 1,050-resident world and intercepted APIs passes WebKit
with six checkpoints, no errors/warnings and an actual Jersey crossing. Six
scenic views, including actual airport/Alderney/whole-city cameras, retain all 194 coarse regions. The concurrent-load WebKit frame
sample is 35.9 FPS / p95 42 ms / 295.6 MiB map resources; this does not prove the
restored 3D version faster or physical-iPad performance. The 2,000 session visitors
are still not enabled publicly. No backend/private world change is included.

This candidate is **not yet recorded as public**; the next production receipt
must establish the deployed commit, exact assets, excluded old URLs and public
full-game smoke test before its status is called deployed.

### 17 December: production receipt and next house-frontage candidate

Commit `91770296c42d4aa1baa5c7e00ea86ee2e4852b52` and release
`bccddf56ac2ab8e4` are confirmed public at the existing game URL. All 689 asset
HEADs and critical content hashes match the built output; obsolete map/pages
return 404. Public Mac WebKit tablet emulation passes the real northern bridge
crossing with no fall, 22 synthetic checkpoint acknowledgments and no JS errors.
All private city APIs were intercepted. This cold network sample took 76.9 s to
full readiness and 28.3 s to preview; frame samples were 31.2 FPS / p95 90 ms.
These do not establish an iPad or old-map performance improvement. Full-map
rendering remains complete coarse coverage with detailed nearby original models.

Independent household audit found 315 visitable housing groups but only 236
verified walk frontages. Anonymous uses are simulation assignments, not GTA facts;
some infrastructure was misclassified and still needs a proper source review.
The native prototype rejects inaccessible sites: 231 viable homes, 1,050 synthetic
people migrated with whole brains/contracts unchanged, ten real source walks
across all five districts. A ten-person 24h sample at the approved15x clock used
metro, actual work/home arrivals and finite money (14 boardings,8 transfers), but
global native lifecycle/car-curb coverage and production activation remain open.
No server/private population activation was made.

Four previously blocked inferred housing frontages now have separately repeated
0.48m floor/body corridor proof and existing-node access. Source building/household
IDs, footprints, all other entrance coordinates and graph remain unchanged. The
superseded bad points remain explicitly blocked. Another reviewed Bohan frontage
is still blocked. The source door policy is annotated on the entrance catalogue
so generic daily sites do not choose a known blocked door. Existing home IDs and
explicit named venues are retained. Explicit LC housing IDs also anchor daily
shopping/work selection at that actual home rather than a second hashed home.
Eight real source routes to food/shopping with presentation arrival pass;10
focused tests and typecheck pass. Skyline compaction preserves decoded bytes
exactly (6,819,432 to3,536,814 stored bytes), and does not claim GPU geometry savings.

The next house-frontage candidate is local-only until its final build/browser QA
and deployment receipt. SSD OUTSIDE is currently absent (17Dec21:30 local), so
Git/worktree metadata and original .blend cannot be accessed; the user has been
asked to reconnect it. Do not reinitialize Git or overwrite the published city.

The17Dec house-frontage candidate is `2fa50faabf75a3d0`,689 dependencies,
219,523,930 bytes. The corrected eight source food/shopping routes, ten focused
checks, typecheck, build and built Mac WebKit game pass (seven synthetic saves,
actual bridge drive, no JS errors). The staged native source fixture has235
viable homes and240 walk-valid housing groups, retaining1050 synthetic whole
brains/identities; the ten-person24h metro/facility sample preserves finite money.
These are not a production population/native lifecycle activation.

To finish the already-authorized deploy with the SSD absent, a separate shallow
bare Git metadata copy is being fetched from GitHub into
`/Users/hansdrexluu/.cache/codex-recovery/liberty-house-2026-12-17.git`. The existing
worktree .git pointer and disconnected SSD repository are not overwritten or
reinitialized. Only reviewed task files will be staged against the verified917
base; the original .blend is still needed for future source-geometry extraction.

The isolated Git metadata copy fetched successfully (filtered,180KiB) and confirms
GitHub main is exactly91770296. It uses the existing source working tree via
explicit --git-dir/--work-tree flags, with an independent index and branch
codex/liberty-house-frontages. The disconnected SSD Git metadata and .git link
remain untouched. This removes the SSD dependency for this reviewed hotfix's
commit/deploy; future raw scene classification still needs the original SSD.

### 17 December: house-frontage production rollout completed

Commit `f0a7d786c28edbe7bab8ba540718a76b4e057ec6`, release `2fa50faabf75a3d0`,
is live at the existing Vercel game URL. The production job reports success and
read-only checks confirm exact HTML/manifest/inventory,689 successful asset HEADs,
critical content SHA hashes and obsolete map/page404s. Six transient network
requests needed bounded retries. Public Mac WebKit tablet emulation passes the
actual bridge crossing with16 synthetic save acknowledgments, no JS errors or
warnings, night lighting and large-map UI. All city APIs were intercepted; the
real private world/lease was not read/claimed/reset. Evidence is under
`validation/liberty-integration/house-frontages/rollout/`.

The canonical native lifecycle/15x clock and2000 session tourists remain staged,
not enabled publicly. Physical iPad performance remains unmeasured. The source
registry still has75 visitable housing frontages without verified walking access;
some aliases represent infrastructure/trim and need proper raw source review.
Do not call the complete living-source-city task finished. Continue source
classification/valid entrances, then coordinated lifecycle/host handover while
preserving actual brains/contracts/journals. Original SSD is still absent, so
future raw scene work requires reconnecting it. The isolated Git metadata branch
holds this deploy and a receipt; the disconnected original worktree Git/index
were not modified. Review/fetch and reconcile it safely when the SSD returns.

### 19 December: named source addresses connected to staged resident routines

The two requested public map sources were rechecked. Source-body/frontage
matching now retains27 factual place names at24 stable address/purpose records,
including retail tags previously ignored. Only22 addresses (25 names) pass actual
engine journey coverage; two new proposed addresses remain explicitly excluded
from native admission. All720 existing catalogue IDs/positions remain unchanged;
six proposed source-backed purposes are added. Names share capacity rather than
creating extra households/buildings. A1643-object wall/roof candidate registry
replaces trim/light alias bounds for staged perception. Unknown/historical/
ambiguous public references remain in review, not invented canonical tenants.

42 focused tests and typecheck pass. Fresh1050-resident migration preserves whole
brains/contracts/money. All22 admitted named addresses have actual source walks
and arrival checks; a ten-person24h sample across five boroughs also passes with
14 metro boardings/eight transfers and zero finite-money error. This is not a
whole-population/global lifecycle run, live population activation or iPad FPS
proof. Evidence: validation/liberty-integration/source-venues/README.md.

SSD OUTSIDE is absent again on19December. Cached read-only extracted source data
allowed this work to continue. Two untracked obsolete generated map candidates
were removed after confirming they were neither tracked nor referenced by the
active manifest, to recover420MiB after an ENOSPC report-write failure. A repeat
run saved the full passing evidence. Production map/private state are unchanged;
this native lifecycle work remains staged behind its existing activation guards.

### 19 December: full-population source daily-life fixture and finite commerce

The staged source engine now uses actual source food/shop addresses for needs,
checks opening hours at arrival, and transfers finite stock/money with receipts
at those real sites. Branch/street-leg caches and conservative commute estimates
avoid repeated spatial work without reusing old train departure slots or changing
actual walking speed. Early arrivals wait at the workplace until shift. Initial
housing considers household members' reachable workplace purpose, preserving
whole brains, legal contracts, money, existing source homes and committed travel.
The16 missing source workplace assignments in the prior fixture become zero.

All1050 synthetic residents complete24 game hours/6048000 resident steps; all
remain alive and have arrivals.887 have work frames,1045 sleep, with897 train
boardings/290 transfers and finite-money error3.725290298461914e-9 H$. Two seeded
job records belong to17-year-olds and correctly do not enter adult work shifts.
64 focused tests, typecheck and build pass. Local workerd checkpoint plus cold
process journal replay preserves brains/finances/routes; Mac WebKit tablet
emulation passes the built main game with no JS warnings/errors and a real
synthetic bridge drive/checkpoints. See source-daily-life/README.md for scope.
These are isolated fixtures; native global lifecycle/host handover, vehicles and
session visitors are not activated in production. Generic proposed source homes
still require body/use review; two named addresses remain excluded safely.

Current-source pedestrian re-audit accepts68719/100400 candidate edges. The
candidate is a subset of source walk geometry, not a completed replacement of
all navigation. Local source-only corridor/door searches did not justify enabling
the two excluded places. No new proximity jump or invented physical floor was
published. Large reproducible QA/candidate caches are on SSD OUTSIDE.

Latest steering: user reports physical iPad still displays the interface but
stays at LOADING CITY ON THIS DEVICE. This label is LocalCitySession.preparing,
not necessarily map loading. Prior fresh-world Mac WebKit QA cannot reproduce
that real-device/save issue. Save this source-life milestone, then prioritize
safe local-host startup diagnostics and bounded recovery without reading/resetting
the private production world. SSD OUTSIDE was reconnected and is mounted.


### 22 December: source checkpoint continuity preflight

The physical iPad eventually entered the public original-3D/code-road map, per
the user. This does not establish acceptable cold-load time or iPad FPS. Frontend
startup phase feedback is deployed independently; native life stays staged.

Added a non-mutating decoded checkpoint preflight for source household units,
home coordinates/doors, workplace assignments, source walk progress and physical
metro/event-ledger continuity. Corrupt records reject before adoption without
freezing/changing the checkpoint, rerouting or charging another fare. Full native
engine/host capability and global tick guards remain.45 focused tests/typecheck
pass, and a1050-resident synthetic population validates786 walks/140 metro plans.
An isolated workerd checkpoint, process stop/restart and cold geography rebuild
retain all whole brain/position/finance signatures and validate788 walks/140
metro plans. The difference is the separately seeded local fixture, not lost
residents. Evidence:source-checkpoint-preflight/README.md. No production API or
private state was accessed. Global native lifecycle/restore, car/curb and session
visitors remain open; this milestone is not their activation or completion.


### 23 December: online cohort activated independently on the original3D map

Public app23c2d5c0f82821108bc3c8f9e68de226c8c65fa9 now admits up to2000
session visitors around the3000-person audience target. Source addresses549,
named addresses22 and139 certified public standing points are installed lazily
after map entry. Times Square/Midtown/downtown/Francis Airport receive opening
interest; actual source walks, venue arrival/needs/finite guest wallets, real
session-guest airport taxi demand and marked-stand/runway arrival events run.
The visitor clock progresses during a pending canonical census/host handoff.
Existing canonical brains/history/contracts/save and clock are untouched. Visitor
minds are bounded behavioural decision profiles, not2000 full connectomes.

123 focused tests, build/typecheck/current-only inventory and two built Mac
WebKit tablet game fixtures pass. Direct public HTML/build/manifest/inventory
match that build; two intercepted public WebKit fixtures verify actual moving
session guests, an airport visitor fare and acknowledged synthetic canonical
checkpoints without errors/warnings. GitHub status polling was rate-limited, so
public assets were checked directly. Physical iPad performance remains unmeasured.
Receipt:validation/liberty-integration/online-visitor-rollout/public-receipt.json.

This does not activate the full native persistent lifecycle on this older staged
branch. It is based before the subsequent original-scenery/ground-worker and new
public tourist/frontend changes. Integrate validated native service/restore work
onto current public main; never deploy this old frontend tree wholesale. Continue
native global lifecycle, full engine restore/host capability, actual private-world
handover, car/curb proof and remaining building-use/entrance review. Some source
walk journeys remain unreachable and are rejected, not teleported. The source
.blend/map geometry/navigation graph were not changed for this visitor rollout.


## 2026-12-23 — public traffic and terminal metro follow-up

Public main is now `aa553d3e5c11a0e0ccfec7dc57166082cdeb2956`. Vercel
reports success; 20 public frontend/runtime/manifest/inventory files match the
tested build byte for byte. 144 focused tests and two actual public-origin Mac
WebKit tablet fixtures pass, with every civilization API intercepted by a fresh
synthetic city and no private production read/write. Receipt:
`validation/liberty-integration/traffic-terminal-rollout/public-receipt.json`.

Follower priority could deadlock its own leader; road departures now wait for a
vacant curb, crossing cars arbitrate before entry and sweep oriented body checks
along their paths, and completed drivers leave no phantom moving footprint.
Visitors distribute across opening public points, stagger initial departures and
choose destinations according to existing/inbound customer load. Actual food and
shopping arrivals enter venues. The bounded visitor audience stays enabled.

Francis metro access moves from a parking-garage roof to a source-proved public
sidewalk with a small constructed ramp, lift and concourse. All20 source station
access rows are now approved. A second actual player exterior entry beside the
terminal facade adds a clear apron/lift/upper connector; it does not invent a
resident source graph edge. Original detailed source meshes and immutable road
release `2fa50faabf75a3d0` stay unchanged. Source metro layout signature is now
`038a5b1ccd75752c`; source access and metro itinerary changes must be integrated
from current main before extending this older native branch.

The full persistent native resident lifecycle remains staged. Do not deploy this
branch's old frontend wholesale or claim the new exterior player entry proves
full native resident terminal routing. Carry native validated engine/service
work onto current main, preserving the new frontend, visitor behaviour, exact
metro layout/access signature and existing canonical identities/saves.

## 31 Dec: verified indoor bodies, real campus doors and whole-population daily life (staged)

Native branch now includes the public `ae1a3c8` car pass-through rule; do not restore inter-car collision queues. Public stays original 3D plus code roads. See `validation/liberty-integration/indoor-addresses/README.md` for current authoritative evidence and limitations; older global day counts used invalid leaf/funeral homes and are superseded.

Every currently eligible indoor source address now has body/frontage evidence. Seven further reference addresses and four campus bodies were connected using the two public references and exact original geometry; upper-storey apartment allocation is explicitly simulated. The current registry has 292 sites including metro, all five boroughs have real canonical daily walks, and 889 employed residents all have physical workplace assignments. A complete 1,050-resident global day and a separate local workerd process restart preserve identities, whole brains, finances and itinerary progress. 53 focused tests, TypeScript and build pass. Exact proof is committed in the indoor-addresses directory.

Not activated on production: host/runtime capability and source asset loading, quiescent committed-journey migration, native car/curb/flight paths, cold planning (~4.9s initial step), actual iPad memory/FPS, and unresolved source-site completeness remain open. No private live world has been read, reset or migrated. Goal is active; this is concrete source/lifecycle progress rather than a completed production rollout.

## 1 Jan: portable native source host loader (preparation, no migration)

Added small immutable native source assets and a portable source loader used by the actual LocalCityHost and durable restore/checkpoint methods. Native state now pins its source bundle; old clients are fenced before native claims; deltas cannot introduce/remove geography or switch source IDs; physical source checkpoint preflight runs before journal append. The real full game in WebKit loaded a synthetic 1,050-resident native save and acknowledged six deltas with original 3D/code roads. See `validation/liberty-integration/native-host-loader/README.md` and checks for exact coverage and broad-suite failures.

Only static metadata is promoted to public via the rollout branch. The integration code remains staged; no production source world has been activated and no private save accessed. Next: explicit committed-journey handover and native transport adapters, then server/browser deployment and real existing-world continuity. Do not claim that publishing source metadata switches the currently running residents.

## 1 Jan: resumable bounded handover and authoritative pass-through traffic

Implemented a persisted drain in the actual global engine, exact pinned drain
restore, detached all-resident preflight/adoption, bounded deferral, and real
local-host/durable checkpoint support. A paid taxi reserve/board/save/reload/
finish/replay test precedes an atomic 1,050-resident adoption with complete brain
documents, wallets, legal households and jobs preserved. A failed source address
or durable append leaves the previous city intact. The server accounts for
both clock rates at the same checkpoint. Mac WebKit full-game proof starts as
legacy/draining and saves a native world, retaining original 3D/code roads.
See `validation/liberty-integration/native-handover/README.md` for scope,
reproduction and outstanding work.

No production native activation: separate saved airport visitors still require
their own native lifecycle adapter, and source cars/curbs/flights remain open.
The controller refuses those visitors before holding the population. No new
request is issued on page load. The goal remains active. The independent
authoritative traffic patch is committed on public main at `da570ab` and deployed
to the Cloudflare worker (`dd3d493f-6e7c-4f6d-83d8-c4aba2ba35b5`):
all Liberty fleet indexes permit vehicles to pass through one another, and
vehicle-to-vehicle damage callbacks are disabled in Liberty mode.

## 1 Jan: vehicle pass-through applies to every authoritative Liberty fleet

The public projection/player pass-through policy now also applies to the shared
canonical traffic index used by residents, airport taxis, freight and emergency
fleets. Liberty skips collision-bin allocation and inter-vehicle damage callbacks;
normal lane routes, ground and signals stay intact. The actual global tick is
tested with overlapping cars, and shared-fleet tests cover parked/oncoming cars.
34 traffic/road-life tests and the production build pass. No scenery/map assets or
resident source lifecycle are switched by this patch. Source-native daily life
remains staged on the integration branch.

The staged authenticated handover request now exists, is disabled by default,
refuses active browser owners and airport visitors, and commits its durable
request before installing the source adapter. 64 focused session/handover/
observer tests pass, including failed storage/retry. Public Vercel deployment
of `da570ab` succeeded; served HTML/worker/map/build files matched its build.
No production handover was requested.

## 1 Jan: canonical hotel visitors, natural meals and source shopping (staged)

`7a4cbfb` adds a separate source hotel geography over the shared navigation,
real visitor ticks in the global engine, daily dining/shopping intentions,
physical on-site purchases, explicit Francis access and matching hotel/airport
worksites. Existing guest IDs, complete brains, prepaid room/ticket contracts
and money remain. Old tabs cannot claim guest-enabled saves; durable checkpoints
reject lost/replaced guests, changed paid bookings, invalid route positions
and impossible movement within the saved clock. The first natural daily probe
revealed zero meals/shopping; the corrected final 24-hour run has 1,050 residents
and 20 canonical guests, all 20 checking in/eating, 39 meals and 10 purchases.
All 889 employed residents have a physical workplace, 874 receive payroll,
1,627 metro boardings complete and money reconciles to ~−8.39e−9 H$. A halfway
actual engine restore preserves the entire world JSON. 117 focused tests,
TypeScript, build and Cloudflare dry-run pass. Full-game Mac WebKit loads/saves
five canonical guests alongside 1,050 residents, with original 3D and code roads
and no JS errors. See `validation/liberty-integration/native-visitors/`.

Not activated on production. Source flight admission, terminal boarding,
return-flight migration/archival and car/curb/player-taxi adapters still need
implementation. The coordinated handover continues to reject separate visitors
until their flight obligations are supported; do not bypass it. Native guests
currently return to Francis public entry and wait for a confirmed source
departure rather than disappearing. Physical iPad performance and unsurveyed
source-site coverage remain unproven. The city-life goal remains active.


## 1 Jan: real source-airport departure journeys (staged)

Canonical hotel guests now reserve an actual marked stand/runway, wait for the
positioning plane to park, walk the verified terminal/concourse/apron/stair route,
settle their real return fare once and travel with that exact aircraft. Departure
and hotel release happen only at its outside exit; whole guest brains remain
saved pending archival. Both runways and nine audited stand routes are available.
Previously paid modern/legacy return tickets are honored. No source map assets,
road geometry, public population or existing production world were replaced.

The actual 12-guest global-tick proof restores exact whole-world JSON while
walking and aboard, reconciles finite money and retains all brains/tickets. Real
server checkpoints accept walking, aircraft and completed-departure states;
invalid flight/route/position changes leave the durable base intact. Old hosts
without the airport capability cannot own the world. A lazy-delta array `has`
trap correction makes pre-commit array methods inspect every actual element.
143 focused tests, TypeScript/build and Cloudflare dry-run pass. See
`validation/liberty-integration/native-airport/README.md` for reproducible source
clearance, engine, checkpoint and full-game WebKit evidence and current limits.

The source clearance oracle now includes actual bounds outside streaming cells;
all airport common legs/shafts and stand corridors use that corrected selection.
Older city-wide clearance proofs that used only streaming bounds need follow-up.
Native inbound admission, coordinated legacy-flight handover, bounded visitor
archival and source car/curb/player-taxi adapters remain incomplete. The live
handover flag is still off and its visitor guard stays. The city-life goal is
active; the independent public all-fleet pass-through deployment stays intact.


## 1 Jan: actual source inbound admission and a complete natural guest stay (staged)

New full-brain canonical visitors now arrive aboard booked source aircraft,
alight onto the audited stand/apron/concourse route, enter the public terminal,
check into their prepaid physical source hotel and choose real meals/shopping,
then return on the same departure lifecycle. Admission is a detached finite
booking with preserved existing identities/accounts and explicit outside inflow;
failed preparation restores the factory's ID/RNG counters. The automated bounded
policy admits real flights over both runways and respects guest/room capacity.

The actual four-guest global cycle runs 8,606 steps (35.86 game hours): all four
arrive/check in/eat/depart, six meals and four goods, exact inbound-walk cold
restore, retained whole brains and cash error about 6e-11 H$. Real journal paths
accept admission and inbound walks, fence older hosts and reject invented guests
or changed booking/budget receipts. Full-game WebKit runs 1,050 residents plus
12 new inbound guests, both booked aircraft and six real worker checkpoints
with no JS errors; original 3D plus code roads remains. 148 focused integration
checks and 31 legacy browser host recovery checks pass; build/typecheck/dry-run
pass. Proof: `validation/liberty-integration/native-arrivals/README.md`.

This is not public native-city activation. The separate public road repair is
being deployed from the rollout worktree, and must be integrated here before
source adoption. Coordinated legacy paid-flight handover, bounded durable guest
archival, source car/curb/player-taxi adapters and broader address/path/iPad work
remain. The goal stays active and no live saved world was used or reset.
