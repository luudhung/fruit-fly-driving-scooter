# Reported avenue holes and Randalls/Charge Island road follow-up

Visual release `e031e2e7d35ecba1` retains the original textured 3D city and code
roads. No private/canonical world, brain, schedule, account or resident was read,
reset or migrated. The public all-fleet pass-through policy remains in place.
Production deployment `3ecc5da9f8034bd5147d51867408c9a4cfc8cad1` is verified.
The public HTML entry script, release descriptor and pavement bytes match the
local built output. The old staged navigation URL serves the byte-identical
current asset through its narrow rewrite. See `production-assets.json`.

The user's screenshot is reproduced at native x≈949, z≈1756–1807, in the original
`ts_roads03x_dc9.model.001` avenue. `before.png` shows the same rectangular views
through the pavement into water. `dc_re_surface_base_01` had been rejected because
its name did not contain road/asphalt/tarmac. Related rough-junction names were
also missed. Re-exporting only twenty reviewed original placed objects supplies
897 actual source floor faces. The source material classifier now retains these
roles without promoting roofs, unrelated buildings or glue/decal materials.

Restoring the source faces alone closed the large holes but preserved the old
ruined road's physical lumps. The real car test exposed this. The reported
straight block therefore receives two explicit new flat top faces, bounded by
the reviewed resurfacing base's x/z extent, at the adjacent ≈13.812 m street
height. A local vertical replacement band retires worn drawing and prevents
old pothole/bump physics from taking precedence. It does not add a city-wide
invisible plane. Separate lower roads, higher roofs and water outside the exact
footprint remain unchanged and have regression coverage.

For the later Randalls Island report, source `ww_roadsmsh2.model.001` on the
southern Charge Island deck has 67 additional omitted `wii_smashrd` faces.
Their exact x/z footprint is resurfaced to the adjoining 19.9182 m deck height;
only the nearby old damage band is retired. This is a constructed road repair,
not a claim that every y coordinate remains source-identical. The original scene,
main road bytes, BVH, masks, navigation, buildings and textures are unchanged.
The region identification follows the Charge Island / Randall's and Ward's
Island correspondence described by [Grand Theft Wiki](https://www.grandtheftwiki.com/Charge_Island).

## Verification scope

- 3,588 barycentric samples across the twenty newly recovered source groups:
  2,525 missing or too-low support samples before, zero after the patch plus
  the explicitly bounded avenue resurfacing. Existing overlapping source top
  faces may supply support; equality to a lower overlapping face is not required.
- Ten actual `PlayerCar` runs across the full damaged block, five lateral tracks
  and both directions: no vertical free-fall speed after resurfacing, no missing
  physical support. Retained original immutable road buffer is byte-identical.
- Eight further actual car runs across ≈595 native metres of Randalls' northern
  and middle high deck, four tracks in both directions, cover its existing deck
  joins without dropping to the lower road/water. These runs do not certify every
  curved ramp, island footpath, lower road or bridge in the entire city.
- A further region sweep checks 27,593 samples across 115 source material groups
  and 52,349 points along 1,754 car-network edges at ≤0.5 m spacing, with zero
  missing support. Fifteen source samples use the explicit local resurfacing
  grade, including the old raised damage/edge geometry. Network-centre floor
  coverage does not prove graph connectivity, full lane width, body clearance
  or actual steering through every ramp. See `randalls-floors.json`.
- Six additional real `PlayerCar` drives cover the interiors of source ramps
  `bxw_wardbrgroad8`, `bxw_wardbrgroad9` and `bxw_wrdbrgrod10` in both directions,
  approximately 172 m, 178 m and 106 m per ramp. Ordinary steering/throttle follow
  shared source-mesh portal midpoints; car pose is assigned only at departure.
  All finish within the recorded one-world-metre end tolerance, have zero
  free-fall speed and stay within 2.3 cm of the path's expected vertical grade.
  Original observer noclip remains enabled, as in the game. These runs do not
  certify every ramp entry merge, lateral lane width, NPC lane choice or body
  clearance. See `randalls-ramp-drives.json`.
- The built full game in Mac WebKit with tablet/touch viewport crosses the
  reported block using the real driver controls. Driver-eye y stays ≥10.60 m,
  four synthetic worker checkpoints are acknowledged and there are no JS errors.
  Original 3D textures load, code facade triangles stay zero and the road file
  downloads once. This is not a physical iPad FPS/memory measurement.
- The same real-control test against the public Vercel deployment also passes:
  driver-eye y stays ≥10.60 m, four intercepted synthetic checkpoints are
  acknowledged, original source textures load, one road download and no JS
  errors. `production-game.json` records this independently from local preview.
- 27 focused source pavement, classifier, typed ground, repairs and deployment
  tests pass. Build/TypeScript pass. Source resurfacing drawing only inspects
  intersecting chunks; it does not allocate JS index lists for the entire city.

`release-diff.json` checks all 689 runtime dependencies against the previous
release. Only `recipes/source-pavement.json` changes, by 153,545 stored bytes.
The build still deploys one current scene, with zero old map releases. A narrow
rewrite preserves the staged resident runtime's old navigation pin by serving
the byte-identical new navigation asset; it does not deploy a second old scene.

## Reproduce

Use Node 24. The original scene is read-only on SSD; it is not a browser asset.
`original-missing-floors.json`, `original-material-review.json` and both source
export reports record the exact reviewed groups/provenance. Re-export with
`tools/export-liberty-missed-pavement.py` using the recorded materials/objects.

```sh
node tools/prepare-liberty-missing-street-floors.mjs SOURCE_EXPORT CANDIDATE RANDALLS_SOURCE_EXPORT
git show da570ab:public/maps/liberty-city/manifest.json > work/road-manifest-before.json
node tools/check-liberty-missing-street-floors.mjs CANDIDATE SOURCE_EXPORT work/road-proof work/road-manifest-before.json
node tools/check-liberty-randalls-floors.mjs SOURCE_STREETS_EXPORT work/randalls-proof.json
node tools/check-liberty-randalls-ramp-drives.mjs SOURCE_STREETS_EXPORT work/randalls-ramp-proof.json
node --test tests-unit/liberty-source-pavement.test.ts tests-unit/liberty-street-classification.test.mjs tests-unit/liberty-ground-geometry.test.ts tests-unit/liberty-ground-builder.test.ts tests-unit/liberty-road-repairs.test.ts tests-city/liberty-build-public.test.mjs
npm run build
# Serve dist on 18801; all civilization API calls are intercepted:
node tools/check-liberty-game-offline.mjs http://127.0.0.1:18801 work/road-game 1000 --road-holes --webkit --tablet --require-source-3d
# Source-only fixed cameras on a Vite dev server, no city API:
node tools/check-liberty-road-holes-browser.mjs http://127.0.0.1:18800 work/road-views after
```

The verified repairs, source-face/centre sweeps and straight/curved drives are
concrete coverage, not an all-road completion certificate. `randalls-after.png`
shows the actual retained source city and repaired southern deck. Detailed
entry-merge and full lane-width coverage still require follow-up if those
are the reported locations. The larger source-native resident daily-life and
inbound-airport work remains staged on its integration branch and is not silently
activated by this road-only public rollout.
