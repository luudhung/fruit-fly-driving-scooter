# Complete source-shaped scenic fallback

The previous regional overview provided no whole-city fallback while a region was loading, failed or out of the cache. This adds a permanently resident texture-free distant LOD for all 194 source overview regions. Detailed source regions continue to load and replace only their own fallback; unloading restores it. No floor or navigation is taken from this scenic approximation.

The fallback contains 572,320 triangles versus 3,124,283 in the existing medium overview (81.68% fewer). Decoded geometry is 12,565,180 bytes, stored GLB is 4,034,276 bytes, with no external textures. Meshoptimizer reported at most 4.541 native metres of scenic simplification error within a configured 6 metre limit. Every retained vertex is checked against the unchanged matching source region, and every one of the 194 regions is represented. This is an explicit distant LOD, not full-resolution source parity or a completed procedural city.

Nearby detail now loads within 400/700 world metres on mobile/desktop, and medium scenery within 1,000/1,600. Near plus far accounted budgets are 224+80 MiB mobile and 288+96 MiB desktop. Browser/GPU/worker overhead is additional. The fallback is included in the far budget.

Four local scenic views in Mac WebKit have no JS/resource errors and sampled approximately 60 FPS. This excludes the resident simulation workload and is not a physical iPad measurement. The full-game desktop WebKit fixture separately observed 47.1 FPS, 2.299 seconds to city readiness, and 382.9 MiB accounted map residency at its sampled point; these are local observations, not an FPS guarantee or a controlled benchmark.

scenic-flight.json used a name-based coarseRegions diagnostic that returns zero because GLTFLoader sanitizes node names. The independent source-region verifier establishes all 194; runtime-scenic-index.json uses the real coarseTiles index and independently observes all 194 regions in WebKit after GLTFLoader, with no errors or warnings.
