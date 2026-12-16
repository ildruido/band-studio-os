// A fake AI provider with a price, a delay, an optional rate limit, and optional support for an Idempotency-Key.
import http from "node:http";
export function startProvider({
  port = 0,
  latencyMs = 2000,
  ratePerSec = Infinity,
  idempotent = true,
  costEur = 0.04,
} = {}) {
  const stats = { requests: 0, charges: 0, limited: 0, chargedKeys: {} };
  const seen = new Map();
  const times = [];
  const srv = http.createServer((req, res) => {
    if (req.url === "/stats") {
      res.end(JSON.stringify({ ...stats, costEur: +(stats.charges * costEur).toFixed(4) }));
      return;
    }
    stats.requests++;
    const now = Date.now();
    while (times.length && times[0] < now - 1000) times.shift();
    if (times.length >= ratePerSec) {
      stats.limited++;
      res.writeHead(429, { "retry-after": "1" });
      res.end("slow down");
      return;
    }
    times.push(now);
    const key = req.headers["idempotency-key"];
    if (idempotent && key && seen.has(key)) {
      setTimeout(() => res.end(JSON.stringify({ costEur: 0 })), latencyMs);
      return;
    } // replay: no new charge
    if (key) seen.set(key, true);
    stats.charges++;
    stats.chargedKeys[key] = (stats.chargedKeys[key] || 0) + 1; // charged when the request is accepted
    setTimeout(() => res.end(JSON.stringify({ costEur })), latencyMs);
  });
  return new Promise((r) =>
    srv.listen(port, () => r({ srv, port: srv.address().port, stats: () => stats })),
  );
}
