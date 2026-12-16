// BS-015: review links. Long random token stored only as a hash, 30 days, one campaign, revocable.
import { createHash } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import { loadModules } from "../src/module-loader.js";
import { buildApp } from "../src/wire.js";

const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";
const tomorrow = new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10);
const gig = {
  venue: "Circolo Magnolia",
  city: "Milan",
  date: tomorrow,
  time: "21:30",
  ticketUrl: "https://tickets.example/magnolia",
  ticketPrice: "",
  supportActs: [],
  message: "Our loudest night yet.",
};

describe.skipIf(!url)("reviews api", () => {
  const schema = `t_${Math.random().toString(36).slice(2, 10)}`;
  let pool: pg.Pool;
  let app: ReturnType<typeof buildApp>;

  const call = (path: string, init: RequestInit = {}, cookie?: string) =>
    app.request(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        host: "x.test",
        ...(cookie && { cookie: `band-studio-os-session=${cookie}` }),
      },
    });
  const json = (method: string, body?: unknown) => ({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  async function join(email: string): Promise<string> {
    const { token } = await createInvite(pool, email);
    const r = await call("/api/auth/signup", json("POST", { invite: token, email, password: PW }));
    return /band-studio-os-session=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1] ?? "";
  }
  const gigFor = async (cookie: string) =>
    (await (await call("/api/campaigns", json("POST", gig), cookie)).json()).id as string;
  const mint = async (cid: string, cookie: string) =>
    (await call(`/api/reviews/campaigns/${cid}/links`, json("POST"), cookie)).json();
  const open = (token: string, ip = "9.9.9.9") =>
    app.request("/api/reviews/open", {
      method: "POST",
      headers: { "content-type": "application/json", host: "x.test", "x-forwarded-for": ip },
      body: JSON.stringify({ token }),
    });

  beforeAll(async () => {
    const admin = new pg.Pool({ connectionString: url });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
    await migrate(pool);
    const modules = await loadModules({ pool, env: { TRUST_PROXY: "1" } });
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

  it("makes a long random link, valid 30 days, stored only as a hash", async () => {
    const a = await join("a@example.com");
    const cid = await gigFor(a);
    const l = await mint(cid, a);
    expect(l.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const days = (Date.parse(l.expiresAt) - Date.parse(l.createdAt)) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    const rows = (await pool.query("SELECT * FROM review_links")).rows;
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain(l.token);
    expect(rows[0].token_hash).toBe(createHash("sha256").update(l.token).digest("hex"));
    expect(rows[0].campaign_id).toBe(cid);
    // two links are never the same
    expect((await mint(cid, a)).token).not.toBe(l.token);
  });

  it("opens with no sign-in and shows only that gig, without caching", async () => {
    const a = await join("b@example.com");
    const cid = await gigFor(a);
    const { token } = await mint(cid, a);
    const r = await open(token);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(await r.json()).toEqual({
      band: "",
      gig: { venue: gig.venue, city: gig.city, date: tomorrow, time: "21:30" },
      assets: [],
      mine: {},
    });
  });

  it("answers unknown, malformed, expired and revoked the same way, with no data", async () => {
    const a = await join("c@example.com");
    const cid = await gigFor(a);
    const live = await mint(cid, a);
    const expired = await mint(cid, a);
    await pool.query(
      "UPDATE review_links SET expires_at = now() - interval '1 second' WHERE id = $1",
      [expired.id],
    );
    const revoked = await mint(cid, a);
    await call(`/api/reviews/links/${revoked.id}/revoke`, json("POST"), a);
    const bodies = new Set<string>();
    for (const t of ["x".repeat(43), "short", expired.token, revoked.token, ""]) {
      const r = await open(t, `5.5.5.${bodies.size}`);
      expect(r.status).toBe(410);
      bodies.add(await r.text());
    }
    expect(bodies.size).toBe(1);
    expect([...bodies][0]).not.toContain(gig.venue);
    expect((await open(live.token, "6.6.6.6")).status).toBe(200);
  });

  it("stops working at once when the driver revokes it", async () => {
    const a = await join("d@example.com");
    const cid = await gigFor(a);
    const l = await mint(cid, a);
    expect((await open(l.token)).status).toBe(200);
    const rv = await call(`/api/reviews/links/${l.id}/revoke`, json("POST"), a);
    expect(rv.status).toBe(200);
    expect((await rv.json()).status).toBe("revoked");
    expect((await open(l.token)).status).toBe(410);
    const list = await (await call(`/api/reviews/campaigns/${cid}`, {}, a)).json();
    expect(list.links[0]).toMatchObject({ id: l.id, status: "revoked" });
    expect(JSON.stringify(list)).not.toContain(l.token);
  });

  it("keeps links to the owning band: no sign-in, no other band", async () => {
    const a = await join("e@example.com");
    const b = await join("f@example.com");
    const cid = await gigFor(a);
    const l = await mint(cid, a);
    expect((await call(`/api/reviews/campaigns/${cid}`)).status).toBe(401);
    expect((await call(`/api/reviews/campaigns/${cid}/links`, json("POST"))).status).toBe(401);
    expect((await call(`/api/reviews/campaigns/${cid}`, {}, b)).status).toBe(404);
    expect((await call(`/api/reviews/campaigns/${cid}/links`, json("POST"), b)).status).toBe(404);
    expect((await call(`/api/reviews/links/${l.id}/revoke`, json("POST"), b)).status).toBe(404);
    expect((await open(l.token)).status).toBe(200); // b's attempt changed nothing
  });

  it("shows the driver who approved or vetoed, and when", async () => {
    const a = await join("g@example.com");
    const cid = await gigFor(a);
    const l = await mint(cid, a);
    await pool.query(
      "INSERT INTO campaign_assets (id, campaign_id, kind, label, ai_source_type) VALUES ('flyer', $1, 'flyer', 'Flyer', 'none')",
      [cid],
    );
    await pool.query(
      `INSERT INTO review_decisions (id, campaign_id, link_id, reviewer, reviewer_key, asset_id, decision, reason)
       VALUES ('d1', $1, $2, 'Marta', 'marta', 'flyer', 'approve', ''),
              ('d2', $1, $2, 'Luca', 'luca', 'flyer', 'veto', 'Wrong info')`,
      [cid, l.id],
    );
    const list = await (await call(`/api/reviews/campaigns/${cid}`, {}, a)).json();
    expect(
      list.decisions
        .map((d: { reviewer: string; decision: string }) => `${d.reviewer}:${d.decision}`)
        .sort(),
    ).toEqual(["Luca:veto", "Marta:approve"]);
    expect(list.decisions[0].decidedAt).toMatch(/T/);
  });

  it("rate-limits the public route and refuses a large body", async () => {
    let last = 0;
    for (let i = 0; i < 62; i++) last = (await open("x".repeat(43), "7.7.7.7")).status;
    expect(last).toBe(429);
    const big = await app.request("/api/reviews/open", {
      method: "POST",
      headers: { "content-type": "application/json", host: "x.test", "x-forwarded-for": "8.8.8.8" },
      body: JSON.stringify({ token: "x".repeat(3000) }),
    });
    expect(big.status).toBe(413);
  });

  it("stops opening when the owner's account is disabled", async () => {
    const a = await join("i@example.com");
    const cid = await gigFor(a);
    const l = await mint(cid, a);
    expect((await open(l.token, "4.4.4.1")).status).toBe(200);
    await pool.query("UPDATE users SET disabled_at = now() WHERE email = 'i@example.com'");
    expect((await open(l.token, "4.4.4.2")).status).toBe(410);
  });

  it("goes with the campaign", async () => {
    const a = await join("h@example.com");
    const cid = await gigFor(a);
    await mint(cid, a);
    await pool.query("DELETE FROM campaigns WHERE id = $1", [cid]);
    expect(
      (await pool.query("SELECT 1 FROM review_links WHERE campaign_id = $1", [cid])).rowCount,
    ).toBe(0);
  });

  describe("answers (BS-016)", () => {
    const addAsset = async (cid: string, id: string, label = "Flyer") =>
      pool.query(
        "INSERT INTO campaign_assets (id, campaign_id, kind, label, ai_source_type) VALUES ($1,$2,'flyer',$3,'none')",
        [id, cid, label],
      );
    let n = 0;
    const decide = (b: Record<string, unknown>, ip = `7.7.${Math.floor(++n / 250)}.${n % 250}`) =>
      app.request("/api/reviews/decide", {
        method: "POST",
        headers: { "content-type": "application/json", host: "x.test", "x-forwarded-for": ip },
        body: JSON.stringify(b),
      });
    async function setup(email: string) {
      const a = await join(email);
      const cid = await gigFor(a);
      const { token } = await mint(cid, a);
      await addAsset(cid, `${cid}-1`);
      await addAsset(cid, `${cid}-2`, "Story");
      return { a, cid, token, f: `${cid}-1`, s: `${cid}-2` };
    }

    it("shows the assets, saves an approval with name and time, and logs one event", async () => {
      const { a, cid, token, f } = await setup("e1@example.com");
      const o = await (await open(token)).json();
      expect(o.assets.map((x: { label: string }) => x.label)).toEqual(["Flyer", "Story"]);
      const r = await decide({ token, reviewer: "  Gio ", assetId: f, decision: "approve" });
      expect(r.status).toBe(200);
      const list = await (await call(`/api/reviews/campaigns/${cid}`, {}, a)).json();
      expect(list.decisions[0]).toMatchObject({
        reviewer: "Gio",
        assetId: f,
        assetLabel: "Flyer",
        decision: "approve",
        reason: "",
      });
      expect(Date.parse(list.decisions[0].decidedAt)).toBeGreaterThan(Date.now() - 60_000);
      // the same answer again is no new event
      await decide({ token, reviewer: "gio", assetId: f, decision: "approve" });
      const ev = await pool.query(
        "SELECT props FROM events WHERE campaign_id=$1 AND kind='asset_approved'",
        [cid],
      );
      expect(ev.rows).toHaveLength(1);
      expect(JSON.stringify(ev.rows)).not.toContain("Gio");
      // coming back with the name returns own answers
      const again = await (
        await app.request("/api/reviews/open", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "x.test",
            "x-forwarded-for": "8.8.8.1",
          },
          body: JSON.stringify({ token, reviewer: "GIO" }),
        })
      ).json();
      expect(again.mine).toEqual({ [f]: "approve" });
    });

    it("keeps the veto reason optional, the newest answer wins, and a veto blocks nothing", async () => {
      const { a, cid, token, f } = await setup("e2@example.com");
      const v1 = await decide({ token, reviewer: "Gio", assetId: f, decision: "veto" });
      expect(v1.status).toBe(200); // no reason is fine (D-061)
      await decide({
        token,
        reviewer: "Gio",
        assetId: f,
        decision: "veto",
        reason: "Wrong info\u0000",
      });
      await decide({ token, reviewer: "Luca", assetId: f, decision: "approve", reason: "ignored" });
      let list = await (await call(`/api/reviews/campaigns/${cid}`, {}, a)).json();
      expect(list.decisions).toHaveLength(2);
      const gio = list.decisions.find((d: { reviewer: string }) => d.reviewer === "Gio");
      expect(gio).toMatchObject({ decision: "veto", reason: "Wrong info" });
      expect(list.decisions.find((d: { reviewer: string }) => d.reviewer === "Luca").reason).toBe(
        "",
      );
      await decide({ token, reviewer: "Gio", assetId: f, decision: "approve" });
      list = await (await call(`/api/reviews/campaigns/${cid}`, {}, a)).json();
      expect(list.decisions.find((d: { reviewer: string }) => d.reviewer === "Gio")).toMatchObject({
        decision: "approve",
        reason: "",
      });
      const kinds = await pool.query("SELECT kind FROM events WHERE campaign_id=$1 ORDER BY id", [
        cid,
      ]);
      expect(kinds.rows.map((r) => r.kind)).toEqual([
        "asset_vetoed",
        "asset_approved",
        "asset_approved",
      ]);
      // the driver can still make links and see the gig: nothing is blocked
      expect((await call(`/api/reviews/campaigns/${cid}/links`, json("POST"), a)).status).toBe(201);
    });

    it("refuses bad input, other gigs' assets and dead links without saving anything", async () => {
      const { cid, token, f } = await setup("e3@example.com");
      const other = await setup("e4@example.com");
      const bad = [
        { token, reviewer: "", assetId: f, decision: "approve" },
        { token, reviewer: "x".repeat(41), assetId: f, decision: "approve" },
        { token, reviewer: "<b>", assetId: f, decision: "approve" },
        { token, reviewer: "Gio", assetId: f, decision: "maybe" },
        { token, reviewer: "Gio", decision: "approve" },
      ];
      for (const b of bad) expect((await decide(b, "4.4.4.4")).status).toBe(400);
      expect(
        (await decide({ token, reviewer: "Gio", assetId: other.f, decision: "approve" })).status,
      ).toBe(404);
      expect(
        (await decide({ token: "z".repeat(43), reviewer: "Gio", assetId: f, decision: "approve" }))
          .status,
      ).toBe(410);
      const l = await pool.query("SELECT id FROM review_links WHERE campaign_id=$1", [cid]);
      await pool.query("UPDATE review_links SET revoked_at = now() WHERE id=$1", [l.rows[0].id]);
      expect(
        (await decide({ token, reviewer: "Gio", assetId: f, decision: "approve" })).status,
      ).toBe(410);
      const n = await pool.query(
        "SELECT count(*)::int AS n FROM review_decisions WHERE campaign_id IN ($1,$2)",
        [cid, other.cid],
      );
      expect(n.rows[0].n).toBe(0);
    });

    it("records one event when the same answer arrives twice at once", async () => {
      const { cid, token, f } = await setup("e6@example.com");
      await Promise.all(
        [1, 2, 3].map(() => decide({ token, reviewer: "Gio", assetId: f, decision: "approve" })),
      );
      const ev = await pool.query(
        "SELECT 1 FROM events WHERE campaign_id=$1 AND kind='asset_approved'",
        [cid],
      );
      expect(ev.rows).toHaveLength(1);
    });

    it("lets a reason be at most 140 characters", async () => {
      const { cid, token, f } = await setup("e5@example.com");
      await decide({
        token,
        reviewer: "Gio",
        assetId: f,
        decision: "veto",
        reason: "a".repeat(500),
      });
      const r = await pool.query("SELECT reason FROM review_decisions WHERE campaign_id=$1", [cid]);
      expect(r.rows[0].reason).toHaveLength(140);
    });
  });
});
