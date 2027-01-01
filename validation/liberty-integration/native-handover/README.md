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
an authenticated production request path, production host rollout and existing
world continuity, actual iPad performance, and remaining unverified source
addresses. There is deliberately no automatic request during page load.

The traffic change is independent: the shared Liberty vehicle index now returns
the full requested travel distance for resident cars, taxis, freight and
emergency fleets, without allocating collision bins or invoking damage callbacks.
Lane routes, ground and signals remain. Reference-city collision behavior is
still covered by its tests.
