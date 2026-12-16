import { Hono, type Context } from "hono";
import type pg from "pg";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";
import { bandForUser, type Band } from "./bands.js";

export const EVENT_KINDS = [
  "campaign_started",
  "asset_generated",
  "asset_approved",
  "asset_vetoed",
  "asset_regenerated",
  "campaign_exported",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/**
 * The only properties an event may carry: ids, counts, flags and short labels. Anything else is
 * dropped, so no image, audio, file content or free text can reach the events table (domain rule).
 */
const STRING_KEYS = new Set(["assetId", "assetKind", "provider"]);
const COUNT_KEYS = new Set([
  "assets",
  "vetoed",
  "unreviewed",
  "reviewersInvited",
  "reviewersAnswered",
]);
const MAX_PROP_STRING = 64;

export function cleanProps(raw: Record<string, unknown> = {}): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (COUNT_KEYS.has(k)) {
      // Counts are whole numbers: the metrics read them as integers.
      if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) out[k] = v;
    } else if (STRING_KEYS.has(k)) {
      if (typeof v === "string" && v.length <= MAX_PROP_STRING && /^[\w .:-]*$/.test(v)) out[k] = v;
    }
  }
  return out;
}

/** Writes one event. Other modules call this at each main step; there is no route to write one. */
export async function recordEvent(
  pool: pg.Pool | pg.PoolClient,
  e: { bandId: string; campaignId?: string; kind: EventKind; props?: Record<string, unknown> },
): Promise<void> {
  if (!EVENT_KINDS.includes(e.kind)) throw new Error(`unknown event kind: ${e.kind}`);
  await pool.query("INSERT INTO events (band_id, campaign_id, kind, props) VALUES ($1,$2,$3,$4)", [
    e.bandId,
    e.campaignId ?? null,
    e.kind,
    JSON.stringify(cleanProps(e.props)),
  ]);
}

// ---------- AI cost and caps ----------

export type CapReason = "band_allowance" | "global_cap";

export type Reservation =
  { ok: true; jobKey: string; replay: boolean; done: boolean } | { ok: false; reason: CapReason };

const eur = (micros: number) => micros / 1_000_000;
const MONTH_START = "date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";
// One fixed lock key: every reservation checks and writes under it, so two calls cannot both
// squeeze under a cap.
const LOCK = 1_840_018;

/**
 * Call BEFORE every AI call. Checks the band's and the global monthly caps and, if there is room,
 * writes a `started` cost entry at the estimate. If it says not ok, do not make the call.
 * A retry of a step still `started` returns the existing entry (replay): one duplicate call is
 * accepted (D-063) and nothing more is charged. A step already `done` returns `done: true` and
 * must not be called again. A step that `failed` is checked against the caps again and, if there
 * is room, goes back to `started` at the estimate, so a retry is capped and costed too.
 */
export async function reserveAiCall(
  pool: pg.Pool,
  a: {
    bandId: string;
    campaignId?: string;
    jobKey: string;
    provider: string;
    kind: "text" | "image";
    estimateMicros: number;
  },
): Promise<Reservation> {
  if (!Number.isSafeInteger(a.estimateMicros) || a.estimateMicros <= 0)
    throw new Error("estimateMicros must be a positive whole number");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK]);
    const existing = await client.query<{ state: string }>(
      "SELECT state FROM ai_cost_entries WHERE job_key = $1 AND band_id = $2",
      [a.jobKey, a.bandId],
    );
    const prior = existing.rows[0]?.state;
    if (prior === "done" || prior === "started") {
      await client.query("COMMIT");
      return { ok: true, jobKey: a.jobKey, replay: true, done: prior === "done" };
    }
    const s = await spendAndCaps(client, a.bandId);
    // Fail closed: a missing cap row blocks, it never means "unlimited".
    if (s.globalLimit === null || s.globalSpent + a.estimateMicros > s.globalLimit) {
      await client.query("COMMIT");
      return { ok: false, reason: "global_cap" };
    }
    if (s.bandLimit === null || s.bandSpent + a.estimateMicros > s.bandLimit) {
      await client.query("COMMIT");
      return { ok: false, reason: "band_allowance" };
    }
    await client.query(
      `INSERT INTO ai_cost_entries (job_key, band_id, campaign_id, provider, kind, cost_micros)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (job_key) DO UPDATE
         SET state = 'started',
             prior_micros = ai_cost_entries.cost_micros,
             cost_micros = ai_cost_entries.cost_micros + EXCLUDED.cost_micros,
             settled_at = NULL
         WHERE ai_cost_entries.band_id = EXCLUDED.band_id`,
      [a.jobKey, a.bandId, a.campaignId ?? null, a.provider, a.kind, a.estimateMicros],
    );
    await client.query("COMMIT");
    return { ok: true, jobKey: a.jobKey, replay: false, done: false };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Call AFTER the AI call: records the real cost (done) or that it failed (cost is what was billed, often 0). */
export async function settleAiCall(
  pool: pg.Pool,
  jobKey: string,
  r: { state: "done" | "failed"; actualMicros: number },
): Promise<void> {
  await pool.query(
    `UPDATE ai_cost_entries SET state = $2, cost_micros = prior_micros + $3, settled_at = now()
     WHERE job_key = $1 AND state = 'started'`,
    [jobKey, r.state, Math.max(0, Math.round(r.actualMicros))],
  );
}

async function spendAndCaps(db: pg.Pool | pg.PoolClient, bandId: string) {
  const r = await db.query<{
    band_spent: string;
    global_spent: string;
    band_limit: string | null;
    global_limit: string | null;
  }>(
    `SELECT
       COALESCE((SELECT sum(cost_micros) FROM ai_cost_entries
                 WHERE band_id = $1 AND created_at >= ${MONTH_START}), 0) AS band_spent,
       COALESCE((SELECT sum(cost_micros) FROM ai_cost_entries
                 WHERE created_at >= ${MONTH_START}), 0) AS global_spent,
       COALESCE((SELECT limit_micros FROM ai_caps WHERE scope = $1),
                (SELECT limit_micros FROM ai_caps WHERE scope = 'band_default')) AS band_limit,
       (SELECT limit_micros FROM ai_caps WHERE scope = 'global') AS global_limit`,
    [bandId],
  );
  const x = r.rows[0]!;
  return {
    bandSpent: Number(x.band_spent),
    globalSpent: Number(x.global_spent),
    bandLimit: x.band_limit === null ? null : Number(x.band_limit),
    globalLimit: x.global_limit === null ? null : Number(x.global_limit),
  };
}

/**
 * What one AI call is expected to cost at least. The allowance reports blocked when less than this
 * remains, so the driver is told up front instead of failing at the first call (BS-051). A guess
 * until BS-012 knows the real estimates; keep it at or below the smallest estimate used there.
 */
export const MIN_CALL_MICROS = 100_000;

/** What the driver sees: their own allowance and, if blocked, why. The global figures stay private. */
export async function allowanceFor(pool: pg.Pool, bandId: string) {
  const s = await spendAndCaps(pool, bandId);
  const now = new Date();
  const resetsOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 10);
  // Full means less than one call's estimate is left, the same test `reserveAiCall` applies.
  const globalFull = s.globalLimit === null || s.globalSpent + MIN_CALL_MICROS > s.globalLimit;
  const bandFull = s.bandLimit === null || s.bandSpent + MIN_CALL_MICROS > s.bandLimit;
  const reason: CapReason | null = globalFull ? "global_cap" : bandFull ? "band_allowance" : null;
  const limit = s.bandLimit ?? 0;
  return {
    blocked: reason !== null,
    reason,
    usedEur: eur(s.bandSpent),
    limitEur: eur(limit),
    remainingEur: eur(Math.max(0, limit - s.bandSpent)),
    resetsOn,
  };
}

// ---------- Metrics (read by Ale on the server) ----------

export interface Metrics {
  month: string;
  campaignsStarted: number;
  campaignsExported: number; // the North Star (D-058)
  aiCostEur: number;
  aiCostPerExportedCampaignEur: number | null;
  reviewerResponse: number | null; // share of exported campaigns with a review link fully answered
  overrideRate: number | null; // share of exports with a vetoed or unreviewed asset
  keptWithoutRegenerating: number | null; // share of generated assets never regenerated
}

const ratio = (n: number, d: number) => (d > 0 ? n / d : null);

export async function metricsFor(pool: pg.Pool, month: string): Promise<Metrics> {
  const from = `${month}-01`;
  // Months are UTC, like the caps.
  const win = `created_at >= ($1::date)::timestamp AT TIME ZONE 'UTC'
    AND created_at < (($1::date + interval '1 month')::timestamp AT TIME ZONE 'UTC')`;
  // A campaign counts once, in the month of its FIRST export; later exports of it are ignored.
  const firstExports = `SELECT DISTINCT ON (campaign_id) campaign_id, props, created_at
    FROM events WHERE kind = 'campaign_exported' AND campaign_id IS NOT NULL
    ORDER BY campaign_id, created_at, id`;
  const q = async <T extends object>(sql: string) =>
    (await pool.query<T>(sql, [from])).rows[0] as T;
  const ev = await q<{ started: string; generated: string; kept: string }>(
    `SELECT
       count(DISTINCT campaign_id) FILTER (WHERE kind = 'campaign_started') AS started,
       count(DISTINCT props->>'assetId') FILTER (WHERE kind = 'asset_generated') AS generated,
       count(DISTINCT props->>'assetId') FILTER (WHERE kind = 'asset_generated'
         AND props->>'assetId' NOT IN (SELECT r.props->>'assetId' FROM events r
           WHERE r.kind = 'asset_regenerated' AND r.props ? 'assetId')) AS kept
     FROM events WHERE ${win}`,
  );
  const ex = await q<{
    exported: string;
    with_link: string;
    answered: string;
    overridden: string;
    cost: string;
  }>(
    `WITH f AS (SELECT * FROM (${firstExports}) x WHERE ${win})
     SELECT
       count(*) AS exported,
       count(*) FILTER (WHERE COALESCE((props->>'reviewersInvited')::bigint, 0) > 0) AS with_link,
       count(*) FILTER (WHERE COALESCE((props->>'reviewersInvited')::bigint, 0) > 0
         AND COALESCE((props->>'reviewersAnswered')::bigint, 0)
             >= COALESCE((props->>'reviewersInvited')::bigint, 0)) AS answered,
       count(*) FILTER (WHERE COALESCE((props->>'vetoed')::bigint, 0) > 0
         OR COALESCE((props->>'unreviewed')::bigint, 0) > 0) AS overridden,
       COALESCE((SELECT sum(cost_micros) FROM ai_cost_entries c
                 WHERE c.campaign_id IN (SELECT campaign_id FROM f)), 0) AS cost
     FROM f`,
  );
  const total = await q<{ total: string }>(
    `SELECT COALESCE(sum(cost_micros), 0) AS total FROM ai_cost_entries WHERE ${win}`,
  );
  const exported = Number(ex.exported);
  return {
    month,
    campaignsStarted: Number(ev.started),
    campaignsExported: exported,
    aiCostEur: eur(Number(total.total)),
    // The whole cost of the campaigns first exported this month, whenever it was spent.
    aiCostPerExportedCampaignEur: exported ? eur(Number(ex.cost)) / exported : null,
    reviewerResponse: ratio(Number(ex.answered), Number(ex.with_link)),
    overrideRate: ratio(Number(ex.overridden), exported),
    keptWithoutRegenerating: ratio(Number(ev.kept), Number(ev.generated)),
  };
}

const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(0)}%`);
const money = (v: number | null) => (v === null ? "n/a" : `EUR ${v.toFixed(2)}`);

export function formatMetrics(m: Metrics): string {
  return [
    `Metrics for ${m.month}`,
    `  Exported campaigns (North Star): ${m.campaignsExported}  (started: ${m.campaignsStarted})`,
    `  AI cost: ${money(m.aiCostEur)}; per exported campaign: ${money(m.aiCostPerExportedCampaignEur)}`,
    `  Reviewer response (review links fully answered before export): ${pct(m.reviewerResponse)}`,
    `  Override rate (exports with a vetoed or unreviewed asset): ${pct(m.overrideRate)}`,
    `  Assets kept without regenerating: ${pct(m.keptWithoutRegenerating)}`,
  ].join("\n");
}

const currentMonth = () => new Date().toISOString().slice(0, 7);

const factory: ModuleFactory = ({ pool }) => ({
  name: "events",
  routes(resolveUser: ResolveUser) {
    const app = new Hono<{ Variables: { band: Band } }>();
    const fail = (c: Context, status: 401, code: string, message: string) =>
      c.json({ error: { code, message } }, status);
    app.use("*", async (c, next) => {
      const userId = await resolveUser(c);
      if (!userId) return fail(c, 401, "unauthenticated", "sign in first");
      try {
        c.set("band", await bandForUser(pool, userId));
      } catch (err) {
        if ((err as { code?: string }).code === "23503")
          return fail(c, 401, "unauthenticated", "sign in first");
        throw err;
      }
      await next();
    });
    // The driver's AI allowance this month, and why generation is blocked when it is.
    app.get("/allowance", async (c) => c.json(await allowanceFor(pool, c.get("band").id)));
    return app as unknown as Hono;
  },
  admin: {
    metrics: {
      usage: "metrics [YYYY-MM]            exported campaigns, AI cost and approval metrics",
      async run(args, p) {
        const month = args[0] ?? currentMonth();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("usage: metrics [YYYY-MM]");
        return formatMetrics(await metricsFor(p, month));
      },
    },
    "ai-caps": {
      usage: "ai-caps                      show the monthly AI caps and this month's spend",
      async run(_args, p) {
        const caps = await p.query<{ scope: string; limit_micros: string }>(
          "SELECT scope, limit_micros FROM ai_caps ORDER BY scope",
        );
        const spent = await p.query<{ total: string }>(
          `SELECT COALESCE(sum(cost_micros), 0) AS total FROM ai_cost_entries
           WHERE created_at >= ${MONTH_START}`,
        );
        return [
          `AI spend this month: ${money(eur(Number(spent.rows[0]!.total)))}`,
          ...caps.rows.map((r) => `  ${r.scope}: ${money(eur(Number(r.limit_micros)))} per month`),
        ].join("\n");
      },
    },
    "set-ai-cap": {
      usage:
        "set-ai-cap <global|band-default|band-id> <EUR>   set a monthly AI cap (0 blocks all AI)",
      async run(args, p) {
        const [who, amount] = args;
        const value = Number(amount);
        if (!who || !amount?.trim() || !Number.isFinite(value) || value < 0)
          throw new Error("usage: set-ai-cap <global|band-default|band-id> <EUR>");
        const scope = who === "band-default" ? "band_default" : who;
        if (scope !== "global" && scope !== "band_default") {
          const b = await p.query("SELECT 1 FROM bands WHERE id = $1", [scope]);
          if (!b.rows[0]) throw new Error("no band with that id");
        }
        await p.query(
          `INSERT INTO ai_caps (scope, limit_micros) VALUES ($1, $2)
           ON CONFLICT (scope) DO UPDATE SET limit_micros = EXCLUDED.limit_micros`,
          [scope, Math.round(value * 1_000_000)],
        );
        return `Cap for ${who} is now ${money(value)} per month.`;
      },
    },
  },
});

export default factory;
