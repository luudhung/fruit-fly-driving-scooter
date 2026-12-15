# Regional loading of the exact source city

Candidate map release: `40e81add3848863e`. This addresses startup allocation and
streaming on tablets. It is **not the finished procedural/code city** and does
not claim a lower total source triangle count.

The former overview decodes shared buffers for the whole city (159,234,828 bytes)
before a player can enter. The replacement splits the same source geometry into
194 independently decodable regions, at most 6,169,532 decoded geometry bytes
per region. Only the nearby overview region blocks entry; other visible regions
stream within a separate budget. Detailed nearby tiles retain their existing
shapes and materials. The main map owns real collision; distant visual regions
never fabricate a floor or pin physics. Near/far copies of a region are not drawn
together, and both receive the same night-light state.

`source-parity.json` independently reopens the archived immutable source GLB,
decodes its original buffer views, and compares all 1,434 source accessors against
the regional files: positions, normals, UVs, colours, indices and normalization
are exact. Source boundaries/courtyards/bridges are not replaced by boxes. The
new release contains 685 dependencies / 204,757,222 bytes; total transfer size
increases because the regions can decode independently. This work targets startup
and resident memory, not the user's separate geometry-reconstruction requirement.

The recorded 1180×820 coarse-pointer/touch Chromium fixture loads from localhost
with every civilization API intercepted and a fresh synthetic 1,050-resident
world. Compared with the former build, recorded readiness changes from 7.668 to
3.717 seconds, and map resource accounting from 511.6 to 293.0 MiB. The matching
Mac WebKit 2272 run also opens the game, map, taxi UI and acknowledges synthetic
checkpoints without console errors/warnings: 6.443 seconds readiness, 293 MiB,
42.9 sampled FPS. Chromium samples 60 FPS. These are software fixtures on the Mac,
not physical-iPad measurements or evidence of 70 FPS. Browser/OS overhead and
pending decoder allocations are outside map GPU accounting. Invalid initial runs
with a mismatched WebKit build are excluded from accepted evidence.

150 focused local checks and the default production build pass; two of those
checks cover a separate, unshipped planar facade experiment. The legacy full-suite
failures already recorded in `../checks.json` are not claimed resolved here.

Reproduce the source split and independent parity with Node 24:

```
node tools/split-liberty-overview.mjs public/maps/liberty-city work/regional-overview --source-url=5f8bb748e5c8642b/a0825d63f73ae196/overview.glb.lcpc
node tools/check-liberty-regional-overview.mjs work/regional-overview public/maps/liberty-city/5f8bb748e5c8642b/a0825d63f73ae196/overview.glb.lcpc
node --test tests-unit/liberty-*.test.ts tests-unit/liberty-*.test.mjs
npm run build
```

The full goal remains active: substantial code-geometry reconstruction, native
resident/facility/transport lifecycle, session visitors, airport/taxi completion,
full road coverage and physical-device performance still require completion.
