# NYC-style street naming and blades

The user requested NYC-based names for the complete fictional city street network and its motorway accesses, with green/white street blades resembling the supplied Broadway / W 62 St photo. This display feature retains the original textured 3D scenery, permanent code roads, topology, gravity, navigation data and private resident lifecycle.

## Naming scope

The naming plan adapts verified names from NYC DCP's DCM Street Center Line to Algonquin/Manhattan, Bohan/Bronx, Broker/Brooklyn and Dukes/Queens. Alderney uses NJOGIS/NJDOT Hudson County road names. The reference snapshots contain 6,215 NYC names and 51 Hudson County names; only the small selected naming plan is shipped. The bridge crosswalk also references [Grand Theft Wiki](https://www.grandtheftwiki.com/Bridges_in_GTA_IV): e.g. Broker → Brooklyn Bridge, Algonquin → Manhattan Bridge, Northwood Heights → Alexander Hamilton Bridge and Dukes Bay → Throgs Neck Bridge.

This is an authored geographic naming adaptation for Liberty City's compressed, fictional layout. Axis corridor bands and bridge naming zones are not a georeferenced reconstruction of NYC, recovered canonical GTA street names or verified real NYC exit numbering. `coverage.json` verifies that all 110,116 car-permitted navigation nodes resolve a deterministic name; it does not claim that NYC's real road geometry, intersections and traffic rules match those nodes. Thirty-three source-object groups with original exit/ramp material or object evidence receive an access name. Untagged accesses retain the encompassing route/street name rather than acquiring an invented exit number or direction. Street names do not alter allowed traffic directions, and no ONE WAY signs are asserted while the current graph lacks verified one-way rules.

Names are shared by the current-street caption, the large-map labels, turn instructions and physical blades. Labels are deduplicated and collision-filtered on the large map.

## Rendering and placement

Street naming/sign construction is loaded after map entry, separate from heavy ground decoding and private simulator startup. The 3D blades use green panels, white condensed lettering, thin white borders, galvanized poles and crossed mounting heights. Plates attach at the pole end so the pole cannot obscure their words. A single 1024×512 alphabet atlas covers every name (2.67 MiB including mipmaps); lettering is spatially culled. There are no per-sign textures, point lights, sprites, collision bodies or draw-time text rasterization.

The built game placed 1,043 blades: two street-name blades at each of 509 supported source junctions, plus 25 access boards. Two junctions and eight access candidates had no safe supported sidewalk on the correct level and remain unplaced; names and GPS lookup still cover them. Placement validates the complete pole footprint outside asphalt, preserving underpasses and bridge levels. It never fabricates a shoulder or puts a pole in a live lane merely to increase the count. The static sign meshes contain approximately 78,492 triangles, in addition to the font atlas; the atlas figure is not total process memory.

## Evidence

- 177 focused name, sign, road/floor, route, session and save/recovery tests pass; TypeScript and the production build pass.
- `browser-tablet.json` runs the built game in Mac WebKit with tablet/touch emulation, synthetic 1,050-resident data and every city API intercepted. It confirms original 3D texture loading, no code facade recipes, one shared road download, supported physical signs and five checkpoint receipts, without browser errors/warnings. No live private world was read or written.
- `design-preview.png` and `preview.html` show the real renderer in a synthetic Broadway / W 62 St design fixture, not a claimed surveyed in-game intersection. `large-map.png` shows the actual built-game name labels.
- A separate bridge-drive check with the same sign renderer passed before the final label-layout adjustment. Source street geometry and the map release fingerprint are unchanged.

These checks are not physical-iPad timing/FPS proof. Full repository CI has separate legacy failures already documented in `../ipad-startup/README.md`.

Refresh reference snapshots with `node tools/collect-nyc-street-names.mjs`; regenerate the display plan with `node tools/build-liberty-street-names.mjs` (requires the source street inventory on the local SSD). Run `node --test tests-unit/liberty-street-names.test.mjs tests-unit/liberty-street-signs.test.ts` and `node tools/check-liberty-game-offline.mjs <built-origin> <output> 12000 --webkit --tablet --require-source-3d --street-signs` to repeat the focused checks. Start Vite and open `/validation/liberty-integration/nyc-street-signs/preview.html` for the standalone design fixture.
