# Spike BS-004: job queue under load

Status: **done, against a fake provider.** Everything below was run for real on a 4-core machine with Postgres 16 (a Node worker process, a separate fake AI provider, real SIGKILLs). Nothing was run against a real AI provider or on Render, so see "Not verified". Kit and raw numbers: [bs-004-kit/](bs-004-kit/) (`results.json`).

## Verdict

**Jobs in Postgres, worked by the web server's process, are good enough for the pilot.** All three acceptance checks pass. One honest limit: a hard kill during an in-flight AI call can cost **one duplicate call** (about 0.04 EUR for an image) unless the provider honours an idempotency key.

## Findings

| Acceptance check | Result |
| --- | --- |
| **Cut off by a restart, then retried, no double charge.** A 6-step campaign was killed with `SIGKILL` after 3 steps, with the 4th call in flight. | The new worker took the job over once the lease ran out (about 6 s after the kill with a 3 s lease), skipped the 3 finished steps, finished the rest. Finished steps were never charged again. For the call in flight: **0 double charges** when the provider accepts an idempotency key, **1 double charge** (7 charges for 6 steps) when it does not. |
| **10 campaigns at once (6 AI calls each, 2 s per call).** | All 10 done, none failed, 60 calls, 60 charges. Whole batch: 48 s with 3 jobs at a time, 24 s with 5, 31 s with 1 job at a time and 0.5 s calls. First campaign out in about 12 s with 3 at a time. Worker process **peak memory 72 MB**; the health route stayed at **p95 3 ms, max 22 ms** during the run, so the web side was not starved. |
| **Provider that rate-limits (2 requests/s).** | All 10 done, 0 failed, 0 charged for a refused call (127 requests, 67 got 429, 60 charged). **But it was slow: 153 s** against about 30 s of real provider capacity, because a refused job backs off on its own and the workers keep colliding. |
| **No double work between workers** (extra). 3 worker processes, 300 jobs. | 0 jobs run twice (98, 100, 102 each). `FOR UPDATE SKIP LOCKED` does what it should. |

## Design that passed (technical, no product impact)

- **One `jobs` table**, claimed with `FOR UPDATE SKIP LOCKED`. A claim also takes jobs whose lease has run out, so recovery needs no separate sweeper.
- **Lease** of 30 s in production (3 s in the test), extended by a heartbeat every third of the lease. Every write by a worker is fenced on worker id and attempt number, so a worker that lost its lease cannot mark a job done.
- **Charge once:** each AI call has the key `<job>:<step>` in a cost ledger. The row is written as `started` before the call and `done` after. A retried job skips `done` steps and re-sends the same key as `Idempotency-Key` for a step left `started`. The ledger row doubles as the cost entry the plan already requires.
- **Retry rules:** crashes and errors count toward 5 attempts and then the job is `failed`; a 429 does not count. A 429 puts the job back with `run_at` = the larger of the provider's Retry-After and an exponential back-off (0.5 s doubling to 32 s) plus up to 25% jitter.

## Open points and proposed follow-ups (not added to the backlog)

1. **Pace requests, do not just back off.** Add one shared limiter in the worker (a token bucket set just under each provider's documented limit) so 429s become rare. Expect the 153 s case to fall to close to the provider's real limit. Build this with the real AI adapter.
2. **Which providers accept an idempotency key is unchecked.** I did not verify this for the Claude API or any image provider. Until known, assume none do: the worst case is one duplicate call per hard kill, with at most `concurrency` (3) in flight, so at most about 0.12 EUR per deploy for images. Check with the real providers in BS-001 and BS-006.
3. **Deploy shutdown.** Render sends SIGTERM before it kills the process. On SIGTERM the worker should stop claiming and let in-flight steps finish for a few seconds (a graceful stop makes most deploys lose nothing). The kit only stops; build it with the product code.
4. **Poll every 200 ms is fine at pilot size.** `LISTEN/NOTIFY` is not needed yet.
5. **Real steps are heavier than the fake.** The test steps wait on the network; real flyer rendering (BS-002) uses CPU and memory in the same process. Re-run the 10-campaign check with real composing before the pilot, with the render in a worker thread as BS-002 plans.

## Not verified

- No real AI provider, no real latency or 429 behaviour, no real prices (0.04 EUR per call is a placeholder).
- Not run on Render's small instance: memory (72 MB peak) and timings are from a 4-core, 16 GB machine; the memory figure is for the queue only, with no rendering or image buffers.
- Only a hard kill (`SIGKILL`) and a clean stop were exercised; a Postgres restart or lost connection mid-job was not.
- One run of each scenario (the whole suite was run twice with the same shape of result; the second run is in `results.json`).
- Provider idempotency keys: see follow-up 2.
