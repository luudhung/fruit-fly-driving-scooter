# Resident lifecycle handover, 1 January

This is integration evidence, not a production migration receipt. The public
city still uses its existing resident lifecycle. No private live world was
read, reset, imported or used as a test fixture.

The new handover controller is persisted with the ordinary world. Idle
residents stop accepting new trips while existing paid rail, taxi, aviation,
cargo, emergency and social commitments continue. Their needs and on-site
production/pay continue. A bounded deadline releases all holds and records the
remaining obligations instead of cancelling journeys or leaving the city
frozen. Separate saved airport visitors currently reject a handover before
any resident is held: their native lifecycle adapter is still missing.

When every living resident is free, the engine prepares a detached candidate,
assigns verified source homes and workplaces, validates the entire canonical
world, then adopts it atomically. Missing addresses or employment keep the
original world unconverted. A drain restore uses the pinned source bundle and
does not run legacy normalizers that can clear saved plane/train flags.

An authenticated `/api/civilization/native-handover` request can stage a pinned
drain only with `CIV_NATIVE_HANDOVER_ENABLED=1`. This flag is absent from the
production configuration. The request refuses an active browser owner, rejects
unconverted airport visitors and writes its durable base before installing any
adapter. Tests cover unauthorized/default-disabled requests, storage failure,
retry and active-owner refusal.

The actual local host loads the source adapter for a pending drain. The actual
durable checkpoint handler accepts a completed handover only when its agreed
server base already contains the same source revision and request/deadline.
Clients cannot introduce requests or change the clock unilaterally. The server
re-anchors its lease at activation to account separately for 120× legacy time
and 15× native time. A failed journal append leaves both the old world and
lease unchanged before retry.

`liberty-native-loader.test.mjs` exercises a real paid player taxi: reserve,
board, save/reload while aboard, finish and replay its exactly-once receipt,
then atomically adopt all 1,050 synthetic residents. Whole brain documents,
wallets, job IDs, legal household IDs and taxi accounts match before/after.
Another case with a nonexistent source address rejects the entire migration
without changing any resident. The local-host session tests exercise actual
durable handler methods, including a simulated failed storage transaction and
two subsequent accepted checkpoints after adoption.

`webkit.json` is from the actual full game and LocalCityHost in Mac WebKit
tablet/touch emulation, starting from a synthetic legacy drain and applying
real worker checkpoint deltas. All civilization API requests were intercepted.
It reached the native lifecycle with 1,050 living residents, no JS errors,
original textured 3D scenery, procedural roads and the same source map release
`2fa50faabf75a3d0`. This is not a physical iPad memory/FPS measurement. Source
asset identity is unchanged:
`f7555c3279a4f8b798189185b71f7aae93ed5fab76b3e92e225a65dd70b92b34`.

Reproduce the browser check after `npm run build`, serving `dist` locally:

```sh
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18793 work/handover-webkit 1000 --webkit --tablet --require-source-3d --native-handover --visitor-hub
```

Still open: native visitor/airport lifecycle, native car/curb/flight adapters,
production host rollout and existing
world continuity, actual iPad performance, and remaining unverified source
addresses. There is deliberately no automatic request during page load.

The traffic change is independent: the shared Liberty vehicle index now returns
the full requested travel distance for resident cars, taxis, freight and
emergency fleets, without allocating collision bins or invoking damage callbacks.
Lane routes, ground and signals remain. Reference-city collision behavior is
still covered by its tests.

Validation for this revision: 27 native loader/geography/lifecycle/handover
tests; 64 session/handover/observer-concurrency tests; 34 public traffic/road-life
tests. TypeScript/production build and Cloudflare dry-run pass. These targeted
counts overlap; they are not an all-suite pass claim. The previously documented
reference-island/retired-F1 broad-suite failures were not changed.

The independent traffic fix is now public at `da570ab`. Vercel reported success
and the served HTML, local-host worker, map manifest and scene build descriptor
matched the production build byte-for-byte (`public-traffic-deploy.json`). The
Cloudflare worker deployed version `dd3d493f-6e7c-4f6d-83d8-c4aba2ba35b5`. The
source-native lifecycle remains staged on `codex/liberty-named-venues`.
