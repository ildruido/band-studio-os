// The "web server + worker in one process" shape: a health route and the queue loop share one Node process.
import http from "node:http";
import { makePool, runWorker, aiStep, RateLimited } from "./queue.mjs";
const {
  WORKER_ID,
  CONCURRENCY = "3",
  LEASE_MS = "6000",
  PROVIDER_URL,
  HEALTH_PORT,
  STEP_MODE = "ai",
} = process.env;
const pool = makePool();
http.createServer((q, s) => s.end("ok")).listen(Number(HEALTH_PORT) || 0);
const callProvider = async (key) => {
  const r = await fetch(PROVIDER_URL, { method: "POST", headers: { "idempotency-key": key } });
  if (r.status === 429) throw new RateLimited(Number(r.headers.get("retry-after") || 1) * 1000);
  if (!r.ok) throw new Error("provider " + r.status);
  return r.json();
};
const handler = async (job) => {
  if (STEP_MODE === "noop") return;
  for (let s = 0; s < job.steps; s++) await aiStep(pool, job, s, callProvider);
};
const sig = { stop: false };
process.on("SIGTERM", () => {
  sig.stop = true;
  setTimeout(() => process.exit(0), 100);
});
runWorker({
  pool,
  workerId: WORKER_ID,
  concurrency: Number(CONCURRENCY),
  leaseMs: Number(LEASE_MS),
  handler,
  stopSignal: sig,
});
