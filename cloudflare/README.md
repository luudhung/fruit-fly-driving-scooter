# Free civilization backend on Cloudflare

This directory runs Hansdrex City on **Cloudflare Workers + a SQLite-backed Durable Object** instead of a permanently running Railway container.

## Why this stays inside the free architecture

The world is persisted inside one Durable Object named `WORLD-A`. The Worker does not burn CPU continuously while nobody is watching. Instead:

- active frontend requests advance the simulation using short sampled catch-up steps;
- a Durable Object alarm wakes the world periodically (default: every 1 minute);
- each alarm catches the simulation clock up to real elapsed time and writes one durable snapshot;
- snapshots are gzip-compressed and split into ~1.5 MB chunks so no single stored value approaches the Durable Object 2 MB value limit.

The game clock therefore keeps moving while the browser is closed without requiring a 24/7 VM.

## First deployment

From the repository root:

```bash
npx --yes wrangler login
npm run deploy:civilization:cloudflare
```

Wrangler will print the public `workers.dev` URL after a successful deploy. Verify it:

```bash
curl https://<worker-url>/health
curl https://<worker-url>/api/civilization/state
```

Then set the frontend build variable:

```
VITE_CIVILIZATION_API=https://<worker-url>
```

## Optional admin import

The Worker exposes a protected import endpoint so an old Railway checkpoint can be moved later.

Set a secret:

```bash
npx --yes wrangler secret put CIV_ADMIN_TOKEN --config cloudflare/wrangler.jsonc
```

Then POST a payload shaped like:

```json
{
  "state": {
    "worldId": "WORLD-A",
    "simulationAgeSeconds": 12345,
    "flies": []
  }
}
```

to `/api/civilization/import` with `Authorization: Bearer <token>`.

## Tuning

`CIV_ALARM_INTERVAL_MS` defaults to 15000 (15 seconds). Background alarms
advance the elapsed game clock in one bounded social decision pass; they do not
render the scene. Foreground device simulation and five-second saves keep their
own cadence. Long outages use bounded catch-up instead of simulating many days
inside a single request.

The neural coordinator persists a UTC daily duration budget before starting each
shard work unit. `NEURAL_DAILY_WALL_MS` defaults to 3600000 (one coordinator hour)
and cannot exceed that Free-plan ceiling. The coordinator waits for one shard at
a time, and pauses while a device owns the city. Exhausting this budget defers the
remaining cycle until UTC midnight without resetting its cursor or brain state.
This bounds our neural work, not usage by other projects on the same account.

An account-wide Cloudflare Free duration rejection returns HTTP 503 with
`error: cloudflare_free_duration_exhausted`, `retryAt` and `Retry-After`. Clients
stop polling until that deadline. An already-running owner continues locally and
backs up its full private state to IndexedDB every five seconds, with one write
in flight. This draft is not a cloud acknowledgement and never automatically
overwrites a newer owner. A provider quota already exhausted cannot be repaired
by a code deployment; Cloudflare resets its daily allowance at 00:00 UTC.

The existing Node/Postgres adapter remains in `worker/civilization-server.mjs` for compatibility and data recovery.


### Foreground device hosting

A visible city tab can claim a fenced local session. Its dedicated Web Worker
runs the city engine; the Durable Object pauses city and neural background work.
Only one device owns the shared simulation at a time. Other viewers read its
latest checkpoint. Rendering always stays on each viewer's device.

The owner sends a heartbeat every 5 seconds and a compressed progress delta
every 5 real seconds. Each accepted checkpoint is saved durably, including
new births, deaths, finances and journeys. Historical residents remain archived
on the server. Session metadata is durable across Object eviction. Monotonic
sequence numbers make retries idempotent, and expired owners cannot overwrite a
new owner. Gameplay commands from another viewer are queued for the owner and
replayed idempotently when saving or handing over.

A hidden or closing tab requests a final save and sends a small leave beacon. If
the browser cannot complete the save, background simulation resumes from the last
saved checkpoint after a 15-second grace period. An abrupt crash without a beacon
falls back after the 120-second lease timeout. Temporary network failures do not
stop a running local engine; cloud-save status is separate from simulation status.

The journal retains at most 32 delta rows or 12 MB of compressed deltas before
rolling into a new living overlay. It decodes one row at a time and releases
replaced COW branches. Heartbeats do not rewrite a lease already covered by a
recent durable checkpoint; stalled progress still has bounded durable renewals.
Expired, never-admitted, unpaid event bookings are discarded automatically, while
active guests, resident brains and cumulative economic totals are preserved.
