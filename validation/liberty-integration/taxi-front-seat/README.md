# Player taxi front passenger seat

The real aboard resident is drawn on the side opposite the actual driver camera,
in the same front row. Passenger coordinates, heading, pitch and scale follow
the actual player car cabin transform. No replacement resident is created.

Validation on 2026-12-16:

- 20 focused unit tests pass; `tests.log` contains the output.
- TypeScript `npm run typecheck` passes.
- `report.json`, `forward.png`, and `side-seat.png` show an isolated synthetic
  WebKit cabin fixture using the actual player car and instanced resident code.
  The forward windshield is clear and turning toward the other front seat shows
  the passenger. No private API, server population, or saved world was loaded.
- This is not a production deployment or full-city device performance test.

Run the focused tests from the repository root with Node 24:

```sh
node --test tests-unit/player-car-passenger-seat.test.ts tests-unit/liberty-life-renderer.test.ts tests-unit/liberty-life-projection.test.ts tests-unit/instanced-residents.test.ts
npm run typecheck
```

To reproduce the browser images, start Vite on port 18795, copy `index.html` and
`browser.mjs` into `work/taxi-passenger-seat/`, and run
`node work/taxi-passenger-seat/browser.mjs` from the repository root. The fixture
uses synthetic actor data only. The original Vite process was stopped after QA.
