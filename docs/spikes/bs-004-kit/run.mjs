// Runs the four BS-004 scenarios and prints a JSON-ish report. Needs Postgres (DATABASE_URL, default local).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { makePool, migrate, enqueue } from "./queue.mjs";
import { startProvider } from "./provider.mjs";

const pool = makePool();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = async (sql, p) => (await pool.query(sql, p)).rows;
const mem = (pid) => {
  try {
    const s = readFileSync(`/proc/${pid}/status`, "utf8");
    const g = (k) => Math.round(+s.match(new RegExp(k + ":\\s+(\\d+)"))[1] / 1024);
    return { peakMB: g("VmHWM"), nowMB: g("VmRSS") };
  } catch {
    return null;
  }
};
const worker = (env) =>
  spawn("node", ["worker.mjs"], { env: { ...process.env, ...env }, stdio: "inherit" });
const waitFor = async (fn, ms = 120000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await fn()) return;
    await sleep(100);
  }
  throw new Error("timeout");
};
const pct = (a, p) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const out = {};

// A. cut off by a restart (hard kill) mid-job, with and without provider-side idempotency
for (const idempotent of [true, false]) {
  await migrate(pool);
  const prov = await startProvider({ latencyMs: 1000, idempotent });
  const env = {
    WORKER_ID: "w1",
    CONCURRENCY: "1",
    LEASE_MS: "3000",
    PROVIDER_URL: `http://localhost:${prov.port}/`,
  };
  const id = await enqueue(pool, "camp-A", 6);
  let w = worker(env);
  await waitFor(
    async () =>
      (await q(`select count(*)::int c from ai_calls where status='done'`))[0].c >= 3 &&
      (await q(`select count(*)::int c from ai_calls where status='started'`))[0].c >= 1,
  );
  w.kill("SIGKILL");
  const killedAt = Date.now(); // cut off with a call in flight
  await sleep(500);
  w = worker({ ...env, WORKER_ID: "w2" }); // "the server comes back"
  await waitFor(
    async () => (await q("select state from jobs where id=$1", [id]))[0].state === "done",
  );
  const recoveredMs = Date.now() - killedAt;
  const [job] = await q("select attempts, state from jobs where id=$1", [id]);
  const calls = await q("select count(*)::int n, sum(resumed::int)::int resumed from ai_calls");
  const st = prov.stats();
  out[`A_restart_provider_${idempotent ? "with" : "without"}_idempotency_key`] = {
    jobState: job.state,
    attempts: job.attempts,
    recoveredMsAfterKill: recoveredMs,
    ledgerRows: calls[0].n,
    callsResumedAfterCrash: calls[0].resumed,
    providerCharges: st.charges,
    expectedCharges: 6,
    doubleCharged: Object.entries(st.chargedKeys).filter(([, n]) => n > 1).length,
  };
  w.kill("SIGTERM");
  prov.srv.close();
  await sleep(300);
}

// B. 10 campaigns at once, on this machine, at different worker concurrency; web route probed during the run
async function load(label, { concurrency, ratePerSec = Infinity, latencyMs = 2000 }) {
  await migrate(pool);
  const prov = await startProvider({ latencyMs, ratePerSec });
  const healthPort = 40000 + Math.floor(Math.random() * 1000);
  const w = worker({
    WORKER_ID: "w1",
    CONCURRENCY: String(concurrency),
    LEASE_MS: "10000",
    HEALTH_PORT: String(healthPort),
    PROVIDER_URL: `http://localhost:${prov.port}/`,
  });
  await sleep(700);
  const t0 = Date.now();
  for (let i = 0; i < 10; i++) await enqueue(pool, `camp-${i}`, 6);
  const lat = [];
  const probe = setInterval(async () => {
    const t = performance.now();
    try {
      await fetch(`http://localhost:${healthPort}/`);
      lat.push(performance.now() - t);
    } catch {}
  }, 100);
  await waitFor(
    async () =>
      (await q(`select count(*)::int c from jobs where state in ('done','failed')`))[0].c === 10,
    600000,
  );
  clearInterval(probe);
  const wall = (Date.now() - t0) / 1000;
  const rows = await q(
    `select state, count(*)::int n, round(avg(extract(epoch from finished_at - created_at))::numeric,1) avg_s, round(max(extract(epoch from finished_at - created_at))::numeric,1) max_s, sum(rate_limited)::int rl, max(attempts)::int max_attempts from jobs group by state`,
  );
  const first = await q(
    `select round(min(extract(epoch from done_at - started_at))::numeric,1) s from ai_calls where key like '%:0'`,
  );
  const st = prov.stats();
  out[label] = {
    concurrency,
    ratePerSec,
    providerLatencyMs: latencyMs,
    wallSeconds: +wall.toFixed(1),
    byState: rows,
    providerRequests: st.requests,
    providerCharges: st.charges,
    rateLimited429: st.limited,
    expectedCharges: 60,
    costEur: +(st.charges * 0.04).toFixed(2),
    healthRouteMs: {
      n: lat.length,
      p50: +pct(lat, 0.5).toFixed(1),
      p95: +pct(lat, 0.95).toFixed(1),
      max: +Math.max(...lat).toFixed(1),
    },
    workerMemMB: mem(w.pid),
  };
  w.kill("SIGTERM");
  prov.srv.close();
  await sleep(300);
}
await load("B_10_campaigns_concurrency_1", { concurrency: 1, latencyMs: 500 });
await load("B_10_campaigns_concurrency_3", { concurrency: 3 });
await load("B_10_campaigns_concurrency_5", { concurrency: 5 });
// C. provider that rate-limits: allows 2 requests a second, we run 4 jobs at once
await load("C_rate_limited_provider_2_per_second", {
  concurrency: 4,
  ratePerSec: 2,
  latencyMs: 500,
});

// D. two worker processes, 300 instant jobs: is any job run twice?
await migrate(pool);
for (let i = 0; i < 300; i++) await enqueue(pool, `d-${i}`, 0);
const ws = ["d1", "d2", "d3"].map((id) =>
  worker({
    WORKER_ID: id,
    CONCURRENCY: "5",
    LEASE_MS: "10000",
    STEP_MODE: "noop",
    PROVIDER_URL: "http://localhost:1/",
  }),
);
await waitFor(
  async () => (await q(`select count(*)::int c from jobs where state='done'`))[0].c === 300,
);
const dup = await q(
  `select count(*)::int n from (select job_id from executions group by job_id having count(*) > 1) x`,
);
const per = await q(
  `select worker, count(*)::int n from executions group by worker order by worker`,
);
out.D_three_workers_300_jobs = { jobsDone: 300, jobsRunMoreThanOnce: dup[0].n, split: per };
ws.forEach((w) => w.kill("SIGTERM"));
console.log(JSON.stringify(out, null, 2));
await pool.end();
process.exit(0);
