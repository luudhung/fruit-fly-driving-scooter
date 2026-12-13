# Staged native metro checkpoint

All actors are freshly synthesized. No production API, lease or save was used.
The canonical engine owns walking, lifts, actual train IDs, transfers, one fare
and final arrival. Native clock is 15 game seconds per real second; global native
lifecycle and production activation remain guarded.

`canonical-trips.json`: one cross-borough trip from each of five boroughs,
including JSON mid-train reconstruction. `day-sample.json`: 24 hours for ten
resident routines, not a whole-city service tick. The unit journal test separately
runs a durable base/delta cold replay mid-train and continues without duplicate
fare. Source endpoint/body and fleet reports are bounded/sampled checks, not a
continuous citywide clearance proof.

`population-capacity-failure.json` deliberately records a **failed activation
capacity check**: one synchronized native step for 1,050 people plans too slowly
and exceeds the unchanged 12 MiB decoded delta budget. Do not activate the native
world or raise the upload limit to hide this. Exact route references and bounded
planning are the next required work.

`legacy-full-game.json` is the built, legacy-compatible game in Chromium with
intercepted APIs. Its 60 FPS Mac street-view result is not native population,
citywide, iPad or 70 FPS evidence. Full procedural source geometry is unfinished.
