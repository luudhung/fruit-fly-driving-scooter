# Northern arched road bridge and approaches

The screenshots match the source Harlem bridge span beside the railway bridge. Its 30 placed road objects use tf_HarlemBridge1, plus dc_juncconcrete02 at the eastern approach. These were omitted by the street classifier while their textured artwork remained visible.

The conversion restores 1,322 original upward floor faces as permanent texture-free code pavement, covering the span and both approaches. All 5,288 independent original-floor samples pass; previously 5,275 had no matching permanent floor. Ten actual PlayerCar sweeps pass: both directions in both sampled span/ramp lanes and both directions on the western approach. Each has zero downward velocity; the lower road under the earlier Jersey junction is unchanged. These are actual physics sweeps, not visual-only ray tests.

Cars also probe their four real tyre contacts over tiny mesh seams. Three contacts are required at the current level; tests retain falling across wide holes/water. Paint has no collision geometry. New dashed lane divisions follow the reviewed road and clip to restored source floor.

The full-game WebKit fixture drove more than 150 world metres across the actual source bridge, retained private synthetic learned brain memory across acknowledged save/reload, and wrote a subsequent newer checkpoint. It intercepts every backend request and never reads/writes a real private city. The final successful local run has no JS/resource errors or warnings. An earlier run reported one transient local tile connection failure; it is not used as acceptance evidence. The successful full-game fixture predates the cosmetic lane-paint addition, which has separate unit/geometry/build checks and is checked again on public after deployment.

This does not complete the whole procedural city, native simulation activation, or physical iPad validation.

## Observed public result

Production commit 28a2b2627d3dc11c928f711d7f5faf3186a78f0d serves release d6ead45a22516d3c. All 687 dependency HEAD/size checks passed; critical content hashes include the original source floor and the complete skyline. Old published map URLs and removed legacy entry pages return 404.

The final public WebKit fixture, including the lane paint, drove from (877.71, 21.17, 109.78) to (1039.15, 21.21, 22.60), with minimum driver eye height 21.17. It acknowledged synthetic checkpoints and produced zero JavaScript/resource errors or warnings. Only spawn and backend responses were synthetic; all public frontend code, map data and observer-car physics were real. No production private state was read or written. Cold public city readiness was 13.517 seconds in this network run; the earlier 2.299 seconds is local, not a public loading-time promise.
