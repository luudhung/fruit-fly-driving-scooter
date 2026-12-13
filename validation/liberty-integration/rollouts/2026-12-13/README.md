# Incremental production rollout, 13 December 2026

Commit `165400b45a5413ffd936708927e9c526fd0643c1` is live at
https://fruit-fly-driving-scooter.vercel.app. The authorized release fast-forwarded
`main` from `5dbb531`; Vercel reported Production deployment success at 15:20 UTC.
The independently deployed Cloudflare Worker version is recorded in `receipt.json`.
No production world was imported/reset, and QA did not claim its hosting lease.

The backend was deployed first using the pinned Wrangler and `--keep-vars --strict`.
Its bindings, remote-only recovery variable, runtime and migration tag were
compared before/after and retained. Health remained usable, simulation age and
journal sequence did not rewind, and no checkpoint error was reported. The
already recorded real local SQLite cold-save proof is linked in the receipt;
we deliberately did not perform a synthetic save against the user's live world.

`public-assets.json` verifies exact HTML, manifest and release inventory; all 492
map dependencies respond successfully. Four critical content samples match their
SHA-256 fingerprints. Two obsolete map payload URLs and three reference-city
entry pages return 404. The output inventory includes only release
`5f8bb748e5c8642b` (180,973,608 map bytes); this does not claim a completed
procedural geometry rebuild.

`public-browser.json` loads the actual published game and assets in Chromium/Metal
at 1280×720, while intercepting every civilization API call with a fresh synthetic
1,050-resident fixture. It verifies car recovery, large-map opening, taxi UI,
16 acknowledged synthetic checkpoints and 50 metro trains: five per direction
per line at source speed 21 (1.5× the former 14), with seven interchanges. There
were no console errors/warnings. The sampled 60 FPS / 16.7 ms p95 is this Mac
fixture only; it is not 3,000-resident, physical-iPad or 70-FPS evidence. Cold
asset readiness was 45.378 seconds and still needs improvement.

The native 15× clock, authoritative source facility/lifecycle migration and
2,000 session visitors remain staged. The full source-faithful living city goal
is still active. The 89 focused release tests passed; the six previously recorded
legacy reference-city failures are not reported as passing. The server decoder
must remain compatible with any accepted opcode-3 durable journals during rollback.
