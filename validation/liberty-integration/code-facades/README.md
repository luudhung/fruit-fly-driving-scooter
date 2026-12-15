# Incremental code facade conversion, 15 December 2026

This is a partial source-to-code material and planar topology conversion, **not a completed procedural city**. 141 of 197 near tiles contain actual texture-free code masonry, brick or glass primitives. The other artwork and far regions remain source meshes. Streets, bridges and source geographic coordinates are not replaced by approximated boxes.

545,988 eligible source triangles become 532,443 code triangles; only 13,545 of 11,959,681 total source triangles are removed (0.113%). Download dependencies increase from 204,757,222 to 213,469,270 bytes. No substantial whole-city geometry or download saving is claimed. Exact source boundaries, holes and curved triangles are retained. Only opaque, building-eligible facade cells are selected; bridges and alpha cutouts are excluded.

`geometry-parity.json` covers every source tile, independently comparing oriented unchanged triangles exactly and changed patches in both directions using barycentric samples against a 2 micrometre threshold. This is not exhaustive pixel equivalence, physics-route proof or a full procedural rebuild. Original quantized residual attributes and node transforms are copied; code primitives have no GTA texture/UV dependency. The 56 tiles without code use their original assets.

`webkit-tablet.json` is the full browser game on matching Mac WebKit with touch/tablet emulation, 1,050 synthetic identities, local intercepted city API requests and five acknowledged synthetic checkpoints. It checks game startup, recovery, enlarged map, taxi UI and code facades in day/night. It is not physical iPad validation or native 3,000-resident simulation coverage. The sampled 56.1 FPS does not prove 70 FPS. Screenshots were visually reviewed locally.

155 focused tests, typecheck and production build passed. To reproduce, run the code-facade tests, `tools/probe-liberty-code-facades.mjs --all --write`, then `tools/check-liberty-code-map.mjs`, `tools/prepare-liberty-code-map.mjs`, the normal immutable map publisher and `npm run build`. Source inputs and compiled fingerprint are in the reports. Source and output files must remain unchanged during validation.

Publication status is recorded separately after the Git-triggered Vercel build and public-domain resource/game verification. No native facility/clock migration is activated by this visual change.

## Pinned source and publication trigger

The original source manifest is retained as `source-manifest.json`. For compiler, checker and preparation commands, pass `--manifest=validation/liberty-integration/code-facades/source-manifest.json`; this resolves the original immutable inputs rather than recompiling the newly converted release. Compiled release evidence uses compiler commit `a22a16a`; later CLI-only changes have a different compiler fingerprint on rerun.

The first Git push updated both main and the rollout branch, and Vercel reported only a successful Preview deployment. The production URL was independently checked and still served release `40e81add3848863e`. A subsequent main-only commit triggers the production build; preview success alone is not accepted as public deployment.

Public c6 rollout verification completed: all 685 dependencies and selected content hashes matched the deployment; obsolete prior-map paths returned 404. The stable public WebKit synthetic-world test acknowledged five checkpoints without console errors/warnings. It sampled 35.2 FPS and 16.132 s readiness while other applications remained active; an earlier concurrent run sampled 14.5 FPS. These measurements do not substantiate the 70 FPS goal or physical-iPad performance. See `public-assets.json` and `public-webkit.json`.
