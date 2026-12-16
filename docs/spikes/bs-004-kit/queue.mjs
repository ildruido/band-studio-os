// Spike BS-004: a job queue in Postgres, worked by the web server's process. Throwaway code.
import pg from "pg";

export const makePool = () =>
  new pg.Pool({
    connectionString: process.env.DATABASE_URL || "postgres://spike:spike@localhost:5432/bs004",
    max: 10,
  });

export async function migrate(pool) {
  await pool.query(`
    drop table if exists executions, ai_calls, jobs;
    create table jobs (
      id bigserial primary key,
      campaign_id text not null,
      steps int not null default 6,
      state text not null default 'queued',      -- queued | running | done | failed
      attempts int not null default 0,           -- claims that count against max_attempts (crashes, errors)
      rate_limited int not null default 0,       -- times the provider said 429 (not counted as attempts)
      max_attempts int not null default 5,
      run_at timestamptz not null default now(),
      locked_by text,
      lease_until timestamptz,
      created_at timestamptz not null default now(),
      started_at timestamptz,
      finished_at timestamptz,
      last_error text
    );
    create index jobs_claim on jobs (run_at) where state in ('queued','running');
    -- the cost ledger: one row per AI call, keyed so a retry finds its earlier result
    create table ai_calls (
      key text primary key,                      -- '<job id>:<step>'
      job_id bigint not null,
      status text not null,                      -- started | done
      cost_eur numeric(8,4),
      started_at timestamptz not null default now(),
      done_at timestamptz,
      resumed boolean not null default false     -- true if an earlier attempt died with this call in flight
    );
    create table executions (job_id bigint, worker text, at timestamptz default now());
  `);
}

export const enqueue = (pool, campaignId, steps = 6) =>
  pool
    .query("insert into jobs (campaign_id, steps) values ($1,$2) returning id", [campaignId, steps])
    .then((r) => r.rows[0].id);

// Claim one job: new, due for a retry, or abandoned (lease ran out). SKIP LOCKED means two workers never take the same row.
export async function claim(pool, workerId, leaseMs) {
  await pool.query(
    `update jobs set state='failed', finished_at=now(), last_error=coalesce(last_error,'lease expired too many times')
       where state='running' and lease_until < now() and attempts >= max_attempts`,
  );
  const r = await pool.query(
    `update jobs set state='running', locked_by=$1, lease_until=now() + ($2 || ' milliseconds')::interval,
            attempts=attempts+1, started_at=coalesce(started_at, now())
      where id = (select id from jobs
                   where (state='queued' and run_at <= now()) or (state='running' and lease_until < now() and attempts < max_attempts)
                   order by run_at, id for update skip locked limit 1)
      returning *`,
    [workerId, leaseMs],
  );
  return r.rows[0] || null;
}

// Every write by a worker is fenced: it only lands if this worker still holds the lease on this attempt.
export const heartbeat = (pool, job, workerId, leaseMs) =>
  pool
    .query(
      `update jobs set lease_until=now() + ($4 || ' milliseconds')::interval where id=$1 and locked_by=$2 and attempts=$3 and state='running'`,
      [job.id, workerId, job.attempts, leaseMs],
    )
    .then((r) => r.rowCount === 1);

export const complete = (pool, job, workerId) =>
  pool.query(
    `update jobs set state='done', finished_at=now(), lease_until=null where id=$1 and locked_by=$2 and attempts=$3 and state='running'`,
    [job.id, workerId, job.attempts],
  );

export const backOff = (pool, job, workerId, delayMs) =>
  pool.query(
    `update jobs set state='queued', locked_by=null, lease_until=null, attempts=attempts-1, rate_limited=rate_limited+1,
            run_at=now() + ($4 || ' milliseconds')::interval where id=$1 and locked_by=$2 and attempts=$3`,
    [job.id, workerId, job.attempts, Math.round(delayMs)],
  );

export const failOrRetry = (pool, job, workerId, err) =>
  pool.query(
    `update jobs set state=case when attempts >= max_attempts then 'failed' else 'queued' end, locked_by=null, lease_until=null,
            last_error=$4, run_at=now() + (least(60000, 1000 * power(2, attempts)) || ' milliseconds')::interval
      where id=$1 and locked_by=$2 and attempts=$3`,
    [job.id, workerId, job.attempts, String(err).slice(0, 300)],
  );

export class RateLimited extends Error {
  constructor(retryAfterMs) {
    super("rate limited");
    this.retryAfterMs = retryAfterMs;
  }
}

// One AI step, charged at most once per key. Result is checkpointed in the ledger, so a retried job skips finished steps.
export async function aiStep(pool, job, step, callProvider) {
  const key = `${job.id}:${step}`;
  const ex = await pool.query("select status from ai_calls where key=$1", [key]);
  if (ex.rows[0]?.status === "done") return "skipped";
  const inDoubt = ex.rows[0]?.status === "started"; // an earlier attempt died with this call in flight
  await pool.query(
    `insert into ai_calls (key, job_id, status) values ($1,$2,'started')
       on conflict (key) do update set resumed = true`,
    [key, job.id],
  );
  const { costEur } = await callProvider(key); // sends the key as Idempotency-Key; throws RateLimited on 429
  await pool.query(`update ai_calls set status='done', cost_eur=$2, done_at=now() where key=$1`, [
    key,
    costEur,
  ]);
  return inDoubt ? "resumed" : "called";
}

export async function runWorker({
  pool,
  workerId,
  concurrency,
  leaseMs,
  pollMs = 200,
  handler,
  stopSignal,
}) {
  const beats = new Map();
  const hb = setInterval(
    () => {
      for (const j of beats.values()) heartbeat(pool, j, workerId, leaseMs).catch(() => {});
    },
    Math.max(500, leaseMs / 3),
  );
  let active = 0;
  const loop = async () => {
    while (!stopSignal.stop) {
      if (active >= concurrency) {
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      const job = await claim(pool, workerId, leaseMs);
      if (!job) {
        await new Promise((r) => setTimeout(r, pollMs));
        continue;
      }
      active++;
      beats.set(job.id, job);
      (async () => {
        try {
          await pool.query("insert into executions (job_id, worker) values ($1,$2)", [
            job.id,
            workerId,
          ]);
          await handler(job);
          await complete(pool, job, workerId);
        } catch (e) {
          if (e instanceof RateLimited) {
            const n = job.rate_limited; // exponential on repeats, never shorter than what the provider asked for
            const delay =
              Math.max(e.retryAfterMs, 500 * 2 ** Math.min(n, 6)) * (1 + Math.random() * 0.25);
            await backOff(pool, job, workerId, delay);
          } else await failOrRetry(pool, job, workerId, e);
        } finally {
          active--;
          beats.delete(job.id);
        }
      })();
    }
  };
  await Promise.all(Array.from({ length: 1 }, loop));
  clearInterval(hb);
}
