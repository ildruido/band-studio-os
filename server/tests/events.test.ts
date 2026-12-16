// BS-018: events carry no media, every AI call is costed and capped, and Ale can read the metrics.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import { loadModules, type ServerModule } from "../src/module-loader.js";
import {
  allowanceFor,
  cleanProps,
  formatMetrics,
  metricsFor,
  recordEvent,
  reserveAiCall,
  settleAiCall,
} from "../src/modules/events.js";
import { buildApp } from "../src/wire.js";

const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";
const month = new Date().toISOString().slice(0, 7);

describe("cleanProps", () => {
  it("keeps ids and counts, drops anything else (no media, no free text)", () => {
    expect(
      cleanProps({
        assetId: "a1",
        assets: 4,
        image: "data:image/png;base64,AAAA",
        note: "hello",
        provider: "x".repeat(65),
        vetoed: Number.NaN,
        reviewersInvited: 1.5,
        unreviewed: -1,
      }),
    ).toEqual({ assetId: "a1", assets: 4 });
  });
});

describe.skipIf(!url)("events, cost and caps", () => {
  const schema = `t_${Math.random().toString(36).slice(2, 10)}`;
  let pool: pg.Pool;
  let app: ReturnType<typeof buildApp>;
  let modules: ServerModule[];
  let n = 0;

  async function join(email: string) {
    const { token } = await createInvite(pool, email);
    const r = await app.request("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ invite: token, email, password: PW }),
      headers: { "content-type": "application/json", host: "x.test" },
    });
    const cookie = /band-studio-os-session=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1];
    const me = await app.request("/api/bands/me", {
      headers: { host: "x.test", cookie: `band-studio-os-session=${cookie}` },
    });
    return { cookie: cookie!, bandId: ((await me.json()) as { id: string }).id };
  }
  const call = (bandId: string, kind: "text" | "image" = "text", micros = 1_000_000) =>
    reserveAiCall(pool, {
      bandId,
      campaignId: "c1",
      jobKey: `job${++n}:step`,
      provider: "p",
      kind,
      estimateMicros: micros,
    });

  beforeAll(async () => {
    const admin = new pg.Pool({ connectionString: url });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
    await migrate(pool);
    modules = await loadModules({ pool, env: {} });
    app = buildApp(
      pool,
      loadConfig({ DATABASE_URL: url, TRUST_PROXY: "1", COOKIE_SECURE: "0" }, "1"),
      modules,
    );
  });
  afterAll(async () => {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  it("writes an event for each main step, stripped of anything but ids and counts", async () => {
    const { bandId } = await join("e1@example.com");
    for (const kind of [
      "campaign_started",
      "asset_generated",
      "asset_approved",
      "asset_vetoed",
      "asset_regenerated",
      "campaign_exported",
    ] as const)
      await recordEvent(pool, {
        bandId,
        campaignId: "c1",
        kind,
        props: { assetId: "a1", imageBytes: "AAAA", image: "data:image/png;base64,AAAA" },
      });
    const r = await pool.query("SELECT kind, props FROM events WHERE band_id = $1", [bandId]);
    expect(r.rows).toHaveLength(6);
    for (const row of r.rows) expect(row.props).toEqual({ assetId: "a1" });
    await expect(recordEvent(pool, { bandId, kind: "nope" as never })).rejects.toThrow(
      /unknown event kind/,
    );
  });

  it("costs every AI call, and a retried step is not charged twice", async () => {
    const { bandId } = await join("e2@example.com");
    const key = `retry${++n}:img`;
    const a = {
      bandId,
      jobKey: key,
      provider: "p",
      kind: "image" as const,
      estimateMicros: 400_000,
    };
    expect(await reserveAiCall(pool, a)).toMatchObject({ ok: true, replay: false });
    expect(await reserveAiCall(pool, a)).toMatchObject({ ok: true, replay: true });
    await settleAiCall(pool, key, { state: "done", actualMicros: 350_000 });
    const r = await pool.query("SELECT state, cost_micros FROM ai_cost_entries WHERE job_key=$1", [
      key,
    ]);
    expect(r.rows).toEqual([{ state: "done", cost_micros: "350000" }]);
  });

  it("blocks a band at its allowance and says why; other bands are unaffected", async () => {
    const a = await join("e3@example.com");
    const b = await join("e4@example.com");
    await pool.query("INSERT INTO ai_caps VALUES ($1, 2000000)", [a.bandId]);
    expect(await call(a.bandId)).toMatchObject({ ok: true });
    expect(await call(a.bandId)).toMatchObject({ ok: true });
    expect(await call(a.bandId)).toEqual({ ok: false, reason: "band_allowance" });
    expect(await call(b.bandId)).toMatchObject({ ok: true });
    const api = await app.request("/api/events/allowance", {
      headers: { host: "x.test", cookie: `band-studio-os-session=${a.cookie}` },
    });
    expect(await api.json()).toMatchObject({
      blocked: true,
      reason: "band_allowance",
      usedEur: 2,
      limitEur: 2,
      remainingEur: 0,
    });
  });

  it("a retry after a failure is capped and costed again; a finished step is not repeated", async () => {
    const a = await join("e5b@example.com");
    await pool.query("INSERT INTO ai_caps VALUES ($1, 1000000)", [a.bandId]);
    const args = {
      bandId: a.bandId,
      jobKey: `retry${++n}:s`,
      provider: "p",
      kind: "text" as const,
      estimateMicros: 600_000,
    };
    await reserveAiCall(pool, args);
    await settleAiCall(pool, args.jobKey, { state: "failed", actualMicros: 300_000 });
    // Someone else uses the room while the job waits to retry.
    await reserveAiCall(pool, { ...args, jobKey: `other${++n}:s` });
    expect(await reserveAiCall(pool, args)).toEqual({ ok: false, reason: "band_allowance" });
    await pool.query(
      "UPDATE ai_cost_entries SET state='failed', cost_micros=0 WHERE job_key LIKE 'other%'",
    );
    expect(await reserveAiCall(pool, args)).toMatchObject({ ok: true, replay: false });
    await settleAiCall(pool, args.jobKey, { state: "done", actualMicros: 500_000 });
    expect(await reserveAiCall(pool, args)).toMatchObject({ ok: true, replay: true, done: true });
    const r = await pool.query("SELECT state, cost_micros FROM ai_cost_entries WHERE job_key=$1", [
      args.jobKey,
    ]);
    expect(r.rows).toEqual([{ state: "done", cost_micros: "800000" }]); // failed attempt 0.30 + retry 0.50
    await expect(
      reserveAiCall(pool, { ...args, jobKey: "x:y", estimateMicros: 0 }),
    ).rejects.toThrow(/positive/);
  });

  it("a failed call that cost nothing frees its room", async () => {
    const a = await join("e5@example.com");
    await pool.query("INSERT INTO ai_caps VALUES ($1, 1000000)", [a.bandId]);
    const key = `fail${++n}:s`;
    await reserveAiCall(pool, {
      bandId: a.bandId,
      jobKey: key,
      provider: "p",
      kind: "text",
      estimateMicros: 1_000_000,
    });
    expect(await call(a.bandId)).toMatchObject({ ok: false });
    await settleAiCall(pool, key, { state: "failed", actualMicros: 0 });
    expect(await call(a.bandId)).toMatchObject({ ok: true });
  });

  it("reports blocked when less than one call's estimate is left", async () => {
    const a = await join("e10@example.com");
    // 1.05 EUR cap, one 1 EUR call: 0.05 EUR is left, below the minimum call estimate.
    await pool.query("INSERT INTO ai_caps VALUES ($1, 1050000)", [a.bandId]);
    expect(await call(a.bandId)).toMatchObject({ ok: true });
    expect(await allowanceFor(pool, a.bandId)).toMatchObject({
      blocked: true,
      reason: "band_allowance",
    });
  });

  it("the global cap blocks everyone, and parallel calls cannot slip past a cap", async () => {
    const a = await join("e6@example.com");
    await pool.query("INSERT INTO ai_caps VALUES ($1, 100000000)", [a.bandId]);
    const spent = await pool.query(
      "SELECT sum(cost_micros) AS s FROM ai_cost_entries WHERE created_at >= date_trunc('month', now())",
    );
    await pool.query("UPDATE ai_caps SET limit_micros = $1 WHERE scope='global'", [
      Number(spent.rows[0].s) + 3_000_000,
    ]);
    const results = await Promise.all(Array.from({ length: 8 }, () => call(a.bandId)));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "global_cap" });
    expect(await allowanceFor(pool, a.bandId)).toMatchObject({
      blocked: true,
      reason: "global_cap",
    });
    await pool.query("UPDATE ai_caps SET limit_micros = 1000000000 WHERE scope='global'");
  });

  it("with no cap row, calls are blocked (fail closed)", async () => {
    const a = await join("e7@example.com");
    await pool.query("DELETE FROM ai_caps WHERE scope = 'band_default'");
    expect(await call(a.bandId)).toEqual({ ok: false, reason: "band_allowance" });
    await pool.query("INSERT INTO ai_caps VALUES ('band_default', 5000000)");
  });

  it("needs sign-in for the allowance", async () => {
    expect(
      (await app.request("/api/events/allowance", { headers: { host: "x.test" } })).status,
    ).toBe(401);
  });

  it("reads the North Star, cost per exported campaign and the approval metrics", async () => {
    await pool.query("DELETE FROM events");
    await pool.query("DELETE FROM ai_cost_entries");
    const { bandId } = await join("e8@example.com");
    const ev = (campaignId: string, kind: never, props: Record<string, unknown> = {}) =>
      recordEvent(pool, { bandId, campaignId, kind, props });
    for (const id of ["c1", "c2", "c3"]) await ev(id, "campaign_started" as never);
    for (const id of ["a1", "a2", "a3", "a4"])
      await ev("c1", "asset_generated" as never, { assetId: id });
    await ev("c1", "asset_regenerated" as never, { assetId: "a1" });
    // c1: link fully answered, nothing vetoed. c2: vetoed asset exported. c3 stays unexported.
    await ev("c1", "campaign_exported" as never, {
      reviewersInvited: 2,
      reviewersAnswered: 2,
      vetoed: 0,
      unreviewed: 0,
    });
    await ev("c2", "campaign_exported" as never, {
      reviewersInvited: 2,
      reviewersAnswered: 1,
      vetoed: 1,
      unreviewed: 1,
    });
    for (const [campaignId, micros] of [
      ["c1", 600_000],
      ["c2", 200_000],
      ["c3", 1_000_000],
    ] as const) {
      const key = `m${++n}:s`;
      await reserveAiCall(pool, {
        bandId,
        campaignId,
        jobKey: key,
        provider: "p",
        kind: "text",
        estimateMicros: micros,
      });
      await settleAiCall(pool, key, { state: "done", actualMicros: micros });
    }
    // Exporting c1 a second time must not count again.
    await ev("c1", "campaign_exported" as never, { reviewersInvited: 2, reviewersAnswered: 0 });
    const m = await metricsFor(pool, month);
    expect(m).toMatchObject({
      campaignsStarted: 3,
      campaignsExported: 2,
      aiCostEur: 1.8,
      reviewerResponse: 0.5,
      overrideRate: 0.5,
      keptWithoutRegenerating: 0.75,
    });
    expect(m.aiCostPerExportedCampaignEur).toBeCloseTo(0.4);
    expect(formatMetrics(m)).toContain("Exported campaigns (North Star): 2");

    const admin = modules.find((x) => x.name === "events")!.admin!;
    expect(await admin.metrics!.run([], pool)).toContain("North Star");
    await expect(admin.metrics!.run(["2026-13"], pool)).rejects.toThrow(/usage/);
  });

  it("sets caps from the admin command and refuses nonsense", async () => {
    const admin = modules.find((x) => x.name === "events")!.admin!;
    expect(await admin["set-ai-cap"]!.run(["global", "12.5"], pool)).toContain("12.50");
    expect(await admin["ai-caps"]!.run([], pool)).toContain("global: EUR 12.50");
    await expect(admin["set-ai-cap"]!.run(["nobody", "3"], pool)).rejects.toThrow(/no band/);
    await expect(admin["set-ai-cap"]!.run(["global", "-1"], pool)).rejects.toThrow(/usage/);
    await pool.query("UPDATE ai_caps SET limit_micros = 30000000 WHERE scope='global'");
  });

  it("deleting a band's account removes its events and cost entries", async () => {
    const { bandId } = await join("e9@example.com");
    await recordEvent(pool, { bandId, kind: "campaign_started" });
    await call(bandId);
    await pool.query("DELETE FROM bands WHERE id = $1", [bandId]);
    for (const t of ["events", "ai_cost_entries"])
      expect(
        (await pool.query(`SELECT 1 FROM ${t} WHERE band_id = $1`, [bandId])).rows,
      ).toHaveLength(0);
  });
});
