# Job runner: choosing how to wake up at check-in time

The core requirement: run a job at an exact instant (the moment check-in
opens, to the minute), sometimes 30-60 days in the future, reliably, on a solo
founder's budget, next to the existing Vercel landing page.

Platform limits below are from memory as of late 2026 and **must be checked
against current docs before building**. Nothing was signed up for.

## Options

| | Vercel Cron | Upstash QStash | Cloudflare Durable Object alarms |
|---|---|---|---|
| Model | Fixed cron expression hits a route; we poll a jobs table | Publish an HTTP message with a delay / not-before time; QStash calls our endpoint then | Each object (e.g. one per booking) calls `setAlarm(ts)`; `alarm()` runs at that time |
| Precision | Hobby: once a day, imprecise. Pro: per-minute polling | Seconds | Milliseconds |
| Far-future jobs | Fine (DB is the source of truth) | Max delay is plan-limited (believed to be days, not months, on the free plan) | Fine |
| Retries | Our own | Built in, with backoff; signed requests | Built in (at-least-once, retried on failure) |
| Fit with current stack | Native (landing is on Vercel) | Works with any Vercel function | Separate platform (Workers + DO + D1/SQLite) |
| Cost at MVP volume | Free/Pro plan | Free tier likely enough | Workers paid plan likely needed |

## Decision: QStash for precise wake-ups, Postgres as source of truth, a Vercel Cron sweeper as safety net

1. `planJobs()` writes jobs to a `jobs` table (id, booking_id, flight_index,
   type, reminder_kind, run_at, attempts, status). The table is the truth.
2. For jobs due within QStash's max delay, publish a QStash message with
   `Upstash-Not-Before = run_at` and `Upstash-Deduplication-Id = job.id` to
   `POST /api/jobs/run`. The endpoint verifies the QStash signature, loads the
   job, and calls `CheckinRunner.handle()`.
3. A Vercel Cron sweeper (daily on Hobby, hourly on Pro) publishes messages for
   jobs that have come within range and re-publishes anything overdue
   (`run_at < now - 2 min` and not done). That covers the 30-day easyJet window,
   QStash outages and deploys.
4. Handlers are idempotent: job status update + notification `dedupeKey`, so
   at-least-once delivery cannot double-send.

Why not the others: Vercel Cron alone needs Pro and per-minute polling to hit
the opening minute; Durable Objects are the most precise and elegant, but they
mean a second platform for a solo founder. If we later move off Vercel, the
`JobQueue` port (`src/jobs/queue.ts`) is the swap point; a DO-per-booking
implementation would replace both QStash and the sweeper.

## What exists in code today

- `JobQueue` interface and `InMemoryJobQueue` with `runDue(now)` (manual clock)
  used by the tests.
- `planJobs()` and `CheckinRunner` (adapter dispatch, retries with delay,
  fallback to the reminder flow, cancel reminders on success).
- Not yet: Postgres table, QStash publisher, `/api/jobs/run` route, cron sweeper.
