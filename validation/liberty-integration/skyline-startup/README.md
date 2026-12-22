# Skyline startup follow-up, 22 December

The user confirms the physical iPad eventually entered the city after waiting at
“Đang mở bản đồ 3D”. This establishes successful entry, not acceptable cold-load
latency or a particular root cause. Original source 3D scenery and permanent
code street floors stay selected. Map release remains 2fa50faabf75a3d0.

Two independent small pavement/crossing requests now start together. Full road
and navigation buffers still wait for the tablet skyline; no extra bulk map
preload or procedural facade conversion was introduced. Initial overview progress
now identifies download, glTF/texture decode, and GPU preparation separately.
Streamed nearby tiles cannot overwrite those startup stages.

77 focused tests and TypeScript/build pass. The external build was independently
verified against the unchanged current-only asset inventory. A built Mac WebKit
coarse tablet fixture delayed only the skyline request by 8 seconds: the actual
page showed the download stage throughout, then entered the map, crossed the
source bridge junction without falling, loaded original atlas textures and green
street signs, and acknowledged five synthetic saves. No JS errors/warnings.
This is Mac emulation, not a physical iPad speed measurement.

Reproduce (all city APIs intercepted with synthetic data):

    node tools/check-liberty-game-offline.mjs http://127.0.0.1:18799 <output> 12000 --webkit --tablet --require-source-3d --street-signs --slow-overview --bridge

Build and large browser artifacts are on SSD OUTSIDE under
Codex/liberty-startup-resume-2026-12-22. No private production world was read or
modified. Resident-native checkpoint work stays on its separate staged branch.
