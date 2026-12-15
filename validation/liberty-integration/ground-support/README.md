# Observer car support on actual code pavement

The observer car could fall through an existing permanent pavement triangle
when that triangle was not classified as an NPC driving lane and an adjacent
sample lay beyond its edge or on a different bridge level. Driving eligibility
must not remove the physical floor below the observer car.

The fix retains the actual center pavement support independently of the lane
mask. Gravity, ledge drops, lower-deck landings, sea rejection and void recovery
remain enabled. No flat floating plane or new connection over water is added.

`report.json` compares 70,849 sampled permanent pavement triangle centroids on
release `5f8bb748e5c8642b`: unsupported observer positions fall from 9,481 to 0.
This is a geometric point-support sweep, not an exhaustive continuous drive
through every road or a precise reproduction of the user's screenshot location.
The 58 relevant car/renderer/driving tests and production build pass.

Reproduce with Node 24:

```
node tools/check-liberty-ground-support.mjs
node --test tests-unit/liberty-car-world.test.ts tests-unit/player-car.test.ts tests-unit/liberty-map-renderer.test.ts tests-unit/liberty-driving-mask.test.ts tests-unit/liberty-driving-path.test.ts
npm run build
```

This fix is independent of the unfinished full procedural city and iPad loading
work. The experimental facade compiler and regional overview are not activated
by it. Do not describe this fix as the full code-city deployment.
