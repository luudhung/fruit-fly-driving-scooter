# Tablet startup handoff

The top loading badge represented the private simulator handoff, separately from map rendering. Previously a pending handoff suppressed the public census for its whole lifetime and began alongside geometry, navigation and GPU preparation.

- Coarse-pointer Liberty clients initialize the map before starting the private-world worker; the compact public census remains available during map initialization.
- A private JSON response is consumed in at most 64 KiB slices. Native nested-record decoding and bounded string interning preserve every value while reducing per-field dictionary allocation. Parsing yields to the worker task queue after 12 ms of work, allowing transfer aborts and page visibility messages to run even for a single cached megachunk.
- A handoff still pending after 20 seconds permits one compact census request per 30 seconds. Its private worker, agreed save baseline and ownership are retained. No artificial success, reseed, world trimming or forced reload is used.
- The badge distinguishes connection, bytes decoded, restoration and clock catchup. Worker transport errors are retained for diagnostics.

Validation: 128 focused session, JSON, handoff, durable journal and recovery tests; TypeScript and production build pass. `browser-tablet.json` runs the built game in Mac WebKit with touch/tablet emulation, a fresh 1,050-resident world and all city API calls intercepted. The private claim is deliberately delayed 35 seconds: the map finishes first, a compact public census completes while the claim remains pending, then the real worker restores and receives a durable checkpoint acknowledgment. No browser errors or warnings were recorded.

This is not a physical iPad test or proof that every historical production save fits that device's memory. The live private world was not read, reset or modified for QA. Original detailed map assets and authoritative simulation rules are unchanged.

Reproduce with `node --test tests-unit/connection-health.test.ts tests-unit/local-city-session.test.ts tests-city/json-stream.test.mjs tests-city/local-city-host-client.test.mjs tests-city/local-host-session.test.mjs tests-city/local-host-recovery.test.mjs`, `npm run build`, and `node tools/check-liberty-game-offline.mjs <local-built-origin> <output-directory> 12000 --webkit --tablet --slow-claim`.

## CI scope

The full repository CI was also inspected. Its caller-level connection-health fixture needed the new map-readiness and startup-polling dependencies; that fixture is updated and its real caller extraction passes among the 128 focused tests. The wider suite still reports four unrelated legacy checks: the source cable export requires NumPy absent from the CI image, one old motorway-sign assertion, and two regional-aviation assertions. Their application modules and test sources were already unchanged in public base `5243187`; this hotfix does not change those old city systems. Full repository CI is therefore not claimed as passing.
