# BS-004 kit (throwaway)

Needs Node 22 and a Postgres to play with (`DATABASE_URL`, default `postgres://spike:spike@localhost:5432/bs004`; **the script drops and recreates its three tables**, so never point it at real data).

    npm install && node run.mjs > results.json     # about 4 minutes

`queue.mjs` is the queue (claim, lease, heartbeat, backoff, cost ledger). `provider.mjs` is a fake AI provider (price, delay, rate limit, optional idempotency key). `worker.mjs` is a Node process with a health route and the worker loop in it. `run.mjs` runs the scenarios and `results.json` is the output of the run reported in the spike.
