# Local Liberty City preview

Open `/fulllife.html?map=liberty`. The default map remains the original City.
This changes the displayed map, not resident identities or the saved simulation.

The exterior export in `work/liberty-exterior` contains source-shaped procedural
roads and sidewalks. Their compact binary stores positions and material ranges;
source asphalt/pavement textures are not required. Permanent street meshes use
the same geometry for drawing and BVH collision, independently of streamed tiles.
Visible surfaces are split into spatial chunks for frustum culling; one hidden
exact collision mesh uses a precomputed, fingerprint-checked offline BVH.
The browser does not rebuild a million-triangle road BVH during startup.
Bridges, ramps, curves and shore gaps retain their original coordinates/heights.
The runtime scales the map to 70%, while player dimensions remain unchanged.

Road generation locks mesh boundaries, retains renderable ramps separately from
navigation slope limits, and restores original faces if coverage checks detect
missing fragments. It never fills arbitrary empty regions or water with a floor.
The December 9 repair checked 5,629,076 samples from 1,407,328 original triangles:
zero missing samples after generation. This validates extracted source coverage;
it does not claim that every inaccessible area in the original model is a road.

```sh
node tools/build-liberty-procedural-roads.mjs work/liberty-exterior
node tools/verify-liberty-road-coverage.mjs work/liberty-exterior
node tools/publish-liberty-assets.mjs work/liberty-exterior public/maps/liberty-city
node --test tests-unit/liberty-*.test.ts tests-unit/imported-player-world.test.ts tests-unit/adaptive-render-budget.test.ts tests-city/liberty-*.test.mjs
npm run typecheck
```

Other presentation changes include flat opaque water with submerged movement
blocked, source-shaped green lawns, lightweight Lambert materials, dark interior
backfaces, no MSAA/postprocessing, and inexpensive brighter night lighting.
Known named interiors and submerged/origin prototype geometry are removed from
the exterior export. Distant buildings use a permanent textured exterior LOD made from every verified
near tile, retaining real building bodies and roofs rather than bounding boxes.
The final overview has 3,232,632 triangles and is about 39.5 MB. Visible structural
surfaces are sampled during simplification; failed tiles retain their complete
LOD. Near detail still streams within measured GPU budgets (640 MiB desktop,
512 MiB touch). iPad A16 performance has not been measured.

White pedestrian crossings, yellow center dividers and parking paint follow the
source street UVs and grades. Asphalt is procedural dark gray, with a neutral
black-gray night color and no warm road emission. Middle Park uses exact source
lawn footprints and 300 shared procedural trees; paths and lakes remain open.

Publishing only copies browser dependencies into immutable asset releases.
Keep old releases and source/backups. When updating the running local `dist`,
copy assets first and replace HTML last. Retain the user's old tab if its save
status cannot be verified; use a new tab to try the new graphics build.

Night facade windows use one shared emissive shader, without point lights or
new textures. The code metro has 13 active stations and four continuous rounded
line sections, shared interchanges, three-car trains and actual resident trip
projection. Three unverified water-crossing links toward Alderney/prison remain
omitted; those places are not claimed as fully connected.

Taxi mode reserves an existing canonical resident, validates boarding and arrival
on the same road deck, and transfers one fare to the player's persisted account.
GPS uses the imported car graph; unreachable trips are rejected. The map raster
has its own tight street bounds, independent of world/prototype bounds. On touch
screens the minimap and taxi buttons sit at the top right, clear of movement pads.

A measured adaptive render budget targets 70 FPS without reducing quality merely
because a 60 Hz display caps presentation. It retains the permanent textured
skyline and lowers streamed near detail/resolution only under measured overload.
No 70 FPS or iPad hardware result is guaranteed.

The original F1 simulation remains in the engine, but GTA has no physical F1
circuit or migrated F1 spectator/airport geography. These systems are not
presented as a completed GTA conversion.

Dense event reports use a versioned dictionary on the checkpoint wire, decoded
before ordinary observer publication and durable journal writes. It removes
repeated property names without omitting guests or changing the authoritative
private delta. A Chromium pipeline-error regression preserves the original
oversize cause so the existing prediction fallback actually runs in Chrome.
Failed final network saves retain a full private recovery draft on the device;
failed local recovery blocks a new claim from replacing the in-memory step.
