# Retained 3D buildings and source-exact code streets, 16 December

Candidate release **bccddf56ac2ab8e4**. No private/canonical world was read,
reset, reseeded or migrated. Publication status is recorded separately after
production verification.

The user now permits original 3D buildings/bridges. All 197 near regions restore
the original retained models, including 141 previously converted facade regions.
194 coarse scenic regions remain resident so regions do not disappear when a
near-detail tile is evicted. This is not a procedural building rebuild.

Source street inventory examines 22,972 placed objects / 24,473 candidate groups.
Material-first structural exclusions retain 1,208,022 original upward road/walk
faces. Sharing only identical Float32 vertices and oriented duplicate faces gives
1,207,633 physics triangles; coordinates do not move and separate levels are not
flattened. Independent 4,832,088 barycentric source checks have no missing floor.
Original scene on SSD was not modified. Export/compile/review tools are in tools/.

Vehicle modes are removed from unsupported original source graph nodes/edges;
retained node IDs, positions, portals and pedestrian permissions remain exact.
110,116 car nodes / 210,141 edges pass all centre-height samples. The independent
agent uses a separate loop and finds 0 misses in 3,974,303 node/span samples.
These certify centres/grades, **not all lane widths, bodies, turns, sidewalk
interior paths or complete city journeys**. The largest car component with the
two reviewed bridge repairs has 61,382 nodes; unreachable trips still exist.

A separate 236,260 downward-face inventory and original graph gap review found
no demonstrated inverted-road hole warranting flipping ceilings/undersides into
floors. Named underside materials reused on genuine alleys are not blindly
removed. Ambiguous surfaces remain reviewable. Only separately masked source
tunnel faces count as dry below sea. General submerged geometry remains wet.

807 code junction components use clean perimeter zebras, a clear centre and
original floor geometry. 107,420 source junction samples and four actual car
crossings at the reported Jersey junction pass. Ten additional actual car paths
across the northern bridge/approaches pass with no falling before optional
redundant deck patches. Separate lower roads remain at their original heights.
15,702 matching old street-art faces were retired from 127 near regions, with
every retained triangle independently checked; 77,810 more matching junction
art/paint faces retire when tested regions are loaded at runtime.

Door access re-certification checks 10,741 full-width/source-body legs: 4,367
accepted, 1,689 entrance/mode rows have access. Station proof covers 20 stations,
19 verified / 61 approved legs; airport station remains blocked. Exact floor,
BVH, mask and navigation fingerprints are checked before those policies load.

Routing construction avoids unused floor render chunks/normals (~24.2 MB array
buffers in an isolated old-ground measurement). Dense identity lookup saves
~7.27 MB JS heap for ~0.86 MB additional typed buffers, with all 203,362 IDs
independently checked. These are routing measurements, not total-game savings.

219 focused tests and typecheck pass. Production build includes only the current
map release; no legacy map deployment paths. Mac WebKit full game uses 1,050
synthetic residents and intercepted APIs: zero errors/warnings, six acknowledged
checkpoints, actual player crossing, full-map UI and 50 metro trains. This one
concurrent-load sample reports 35.9 FPS / 42 ms p95 and 295.6 MiB map resources;
it does NOT establish an improvement over old map rendering or physical iPad.
Six scenic region views (including actual airport, Alderney and whole-city cameras) also pass (194 coarse regions, no failed tiles/errors).
Physical iPad performance must still be measured.

Separate evidence folders cover restored Manhattan suspension cables, painted
clouds and the actual taxi passenger's front seat. The 2,000 session-tourist
prototype and native facilities/lifecycle/approved 15× clock remain unactivated.
No background population increase or backend deployment is part of this rollout.
