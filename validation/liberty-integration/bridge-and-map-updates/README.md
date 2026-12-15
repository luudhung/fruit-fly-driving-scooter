# Reviewed bridge floor and map replacement handoff, 15 December 2026

Candidate map `bfa7a4b254b937be` adds 67 source-authored upward floor triangles at the rust-red New Jersey lift-bridge east junction shown by the user. The visible source deck was about 18.47 native metres high; old permanent pavement at the same coordinates was about 8.68 m or absent. Four real observer-car sweeps reproduce dropping/stalling before this patch and remain on the upper street afterward. The lower road is still 6.073900032 world metres at the independent underpass probe. See `physics.json` and the exact source file fingerprint/bounds in `source-provenance.json`.

The browser assembles these original faces as texture-free permanent code pavement, with collision and original heights. Matching old textured floor artwork is retired in both near and distant meshes. A 2 mm boundary tolerance affects artwork retirement only; the physical source triangles are unchanged. This is an explicitly reviewed source repair, not a generic rectangle across unknown water/road gaps. It does not complete every road or NPC route on the map.

`classified-source-coverage.json` passes 5,629,076 floor samples from 1,407,328 previously classified source triangles. The missed deck proves why that old test alone was insufficient to claim that every visible street was safe: the road-material classifier had never included these faces. The concrete four-direction regression covers the actual screenshot intersection.

The new map-release guard checks the public build identity, including after streaming failures. It prepares a final checkpoint before reloading. If cloud save fails, a complete IndexedDB recovery document is required; if both fail, it keeps the private worker and blocks reload. An acknowledged final save ends ownership explicitly, including a late retry. A same-tab reload guard prevents loops and preserves the observer position/car pose. Flying cameras stop scanning/evicting neighborhoods merely to look for ground under water.

The full Mac WebKit fixture simulates a release change in intercepted manifests only. It records a final acknowledged release checkpoint, reloads the real application, restores the identical observer position and opens the new synthetic release with no console errors/warnings. All city API requests use a fresh synthetic world; no production owner/save is read or changed. This is not physical iPad performance proof.

The statue screenshot shows the retained Statue of Happiness/Liberty at its actual native island coordinates. The airport and correct Jersey views were also rendered from the current source assets. An earlier negative-X Jersey diagnostic was outside the real placed city and is excluded from this evidence.

Reproduce with `node tools/check-liberty-bridge-pavement.mjs`, the source-pavement/map-renderer/release-guard/session/worker tests, `npm run build` and `node tools/check-liberty-game-offline.mjs http://127.0.0.1:18791 work/handoff-check 5000 --tablet --webkit --require-code-facades --rollover`. The conversion remains partial: most city architecture is still source geometry. Native facilities/clock/3,000 tourism are not activated by this visual repair. Publication is unproven until a separate public receipt is recorded.

## Observed public deployment

Commit 00d3d96 was observed on production, with all 686 dependency HEAD checks and critical content hashes passing. The public WebKit fixture crossed the repaired junction in the actual game with all simulation requests intercepted; no private production world was read or written. See public-assets.json and public-game-webkit.json.
