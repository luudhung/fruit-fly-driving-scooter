# Manhattan / Algonquin Bridge structural cables

The original exterior exporter discarded eight placed suspension-cable and anchorage assemblies under `wires-decals-trash`. Their source names use `mhb_cable`/`bkn_mh*_cables`, bypassing the older `bridge` infrastructure exception. The narrow structural whitelist now retains these assemblies without retaining generic utility wires.

The candidate skyline includes all 38,672 source triangles, unmodified placed Float32 positions, flat steel shading and no textures. The append keeps existing skyline records and binary bytes, adds one draw call and approximately 2.8 MB decoded geometry. The new node has no tile ID: near-region visibility toggling cannot hide the cables. It adds no collision objects and changes no street geometry. Brooklyn's `bbrijcablit` meshes already survived the original filter and are not added again.

`bridge-cables-install-report.json` records source geometry fingerprints, individual bounds, output hashes and independently decoded exact coordinates. Source `.blend` is read only. Regenerate with `tools/export-liberty-bridge-cables.py`, then `tools/install-liberty-bridge-cables.mjs` against a candidate that has not already installed the cables.

`wide-before.png` and `wide-after.png` use the same actual candidate skyline, selected original near tiles, code ground, camera and lighting. Only the restored cable node's visibility differs. Mac WebKit reported zero console/page errors. These are geometry inspection views, not a full-game traffic/physics or physical-iPad performance test. Focused source-filter and exact-append tests: `node --test tests-unit/liberty-bridge-cables.test.mjs` (2 passed).

Candidate integration is complete; production publishing/deployment is owned by the root agent and has not been performed by this sub-agent.
