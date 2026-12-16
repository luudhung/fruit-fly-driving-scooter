# Lightweight painted clouds

`src/liberty-day-night.ts` uses the existing sky draw, with a single reusable
256×256 R8 noise texture (64 KiB base, ~85 KiB including mip levels). Three
filtered noise reads paint soft, perspective-compressed cloud billows and a
sun-facing edge. Drift uses real elapsed time; the same authoritative game hour
controls day/sunset/night colours. Weather changes coverage. No cloud particles,
volumetric ray marching, extra geometry, lights or shadow passes were added.

Mac WebKit actual GPU draws at day/sunset/night/overcast produce one existing
sky draw call / 528 triangles / one texture / one geometry, with zero console
errors. Disposal releases the texture and geometry. These are isolated renderer
checks, not a physical-iPad performance measurement. See report and screenshots.
Reproduce with Vite at 127.0.0.1:18796 and the supplied index.html/run.mjs fixtures
(the fixture paths in the runner refer to ignored work/cloud-sky-qa).
