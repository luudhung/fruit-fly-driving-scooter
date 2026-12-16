# Source junctions and routing memory — 16 December 2026

Incremental visual/runtime release `6474a98d7d240691`; production verification
is recorded separately after the actual deployment. The full procedural-city,
native lifecycle/traffic and physical-iPad goals remain active and incomplete.

## What changed

807 connected source-authored junction slabs (26,855 original faces) receive
clean asphalt and analytic, antialiased zebra bars at the four perimeter edges.
The centre and corner areas remain unpainted. Disconnected junctions have separate
physical paint frames: the fragmented original photo UVs cannot scatter bars.
The original Float32 floor coordinates, grades and boundaries remain unchanged.
No rectangle is added across unknown water/gaps. Motorway/runway/ramp object
filters apply at source extraction. 42 small/non-junction components (280 faces)
are conservatively excluded and listed in the source report.

Old coincident photograph/paint triangles retire by height and footprint.
Unused attributes are compacted, retaining raw normalized/interleaved components.
The new paint shares its floor attributes, is spatially tiled, and never supplies
collision. Every exact slab is permanent physical ground with a collision BVH.

The route worker now reads bare original ground positions/indices and the same
prepared collision tree, instead of constructing draw chunks, normals and
materials. Independent full-source Node processes measured **24,216,924 fewer
retained ArrayBuffer bytes**, about 23.1 MiB, plus 765,104 fewer heap bytes.
This is a routing-loader measurement, not a claim of whole-game FPS/iPad speed.

## Evidence and limits

- `source-floor-and-car-proof.json`: 107,420 original-face samples, no missing
  floor; four actual observer-car sweeps across the reported Jersey junction,
  gravity active, zero falling speed, lower road preserved. Independent exact
  new-collider queries use 10 µm tolerance. The combined old/new floor query
  encounters 290 nearby packed-source overlaps, max 4.461 cm above the original
  floor, within the existing query reach; these are reported rather than called
  missing geometry or silently moved.
- `scenic-webkit.json`: four Mac WebKit scenic views; all 194 coarse regions,
  all 807 code components present; no JavaScript/resource errors or warnings.
- `full-game-webkit.json`: real full game/local host with an isolated synthetic
  world, acknowledged checkpoint saves, real Jersey car traversal, day/night,
  50 metro trains, taxi/map controls. Every backend request was intercepted;
  no private production world was read or changed.
- `routing-memory.json`: isolated retained-memory comparison on all 993,598
  source vertices / 1,024,701 road triangles, same prepared BVH.
- Unit tests cover disconnected source slabs, continuous frames despite UV
  islands, open junction centres, graded floors, no phantom paint collision,
  layered roads, invalid assets, raw attribute retention and immutable publishing.
- The full unit suite also has three pre-existing reference-city failures:
  motorway-sign post clearance and two regional-aircraft visibility tests.
  They reproduce from untouched HEAD sources in an isolated copy. They are
  outside the GTA-only visual/runtime path; this release does not claim that
  every reference-city test passes.

## Reproduction

Source scene is read-only. `tools/export-liberty-code-crossings.py` extracts the
original classified slabs and source evidence. Run
`tools/project-liberty-code-junctions.py <raw-export> <projected-export>` to split
connected slabs and produce consistent physical UVs and staged pedestrian bands.
That step uses only the Python standard library. Then run
`tools/prepare-liberty-code-crossings.mjs <projected-export> <candidate>` and
`tools/publish-liberty-assets.mjs <candidate> public/maps/liberty-city`.
The binary compiler verifies every source Float32 coordinate before publishing.

`tools/check-liberty-code-crossings.mjs`,
`tools/check-liberty-ground-memory.mjs`, and
`tools/check-liberty-game-offline.mjs` reproduce the respective narrow checks.

The exported pedestrian bands remain **staged input**, not an activated claim
of correct all-city pedestrian journeys. Door access, sidewalk continuity,
canonical resident cars and native lifecycle activation still need completion.
Much of the building/bridge scene still uses retained GTA geometry; this is not
presented as a completed full-map procedural conversion. No physical iPad was
connected for performance measurement.
