# Junction and curved airport queue repair

**Historical, superseded by the explicit user request for all cars to pass through one another. See ../traffic-pass-through/README.md. This reservation runtime is no longer used.**

The previous two-car test did not catch multi-vehicle gridlock. Three actual projected drivers could form a cycle: a leader yielded to crossing traffic, the crossing driver yielded to the low-ID tail, and that tail followed the leader. Four crossing queues could also lock each other. The unchanged source airport route additionally folded close enough that following bodies blocked the leader's next turn.

Changes: short FIFO junction reservations for approach heads; release on completion/removal and expiry of vanished owners; recognize followers by actual progress on cached paths or matching tangent on the lane, rather than just their current heading; compute additional entry headway for narrow folded paths once per cached geometry. Oriented body clearance, lane paths, real driver identities and destinations remain enforced. No world/brain/finance migration or population change is included. Original textured 3D map and code roads remain release `2fa50faabf75a3d0`.

Validation: 26 focused tests pass, including four queues of ten drivers, normal and low frame rates, the three-way priority cycle, overpasses, stale and completed reservations. TypeScript and production build pass. `source-airport-queue.json` exercises twelve queued drivers on the available airport-to-Manhattan lane path: all twelve arrive, zero sampled body overlaps. Fifteen other sampled origin/destination pairs currently fail to produce lane paths; this report explicitly does not certify city-wide lane connectivity or promise no congestion. They remain a separate routing task.

Reproduce the actual source path check with `node tools/check-liberty-traffic-queues.mjs`. It forbids network access and uses synthetic people; no live civilization is read or written. Full-game WebKit touch/tablet proof uses `tools/check-liberty-game-offline.mjs` with every civilization API intercepted. Physical iPad frame rate is not established by these checks.
