// BS-011: the driver enters a gig once; it is saved as a pre-gig campaign, editable until the pack.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import { loadModules } from "../src/module-loader.js";
import { validateGig } from "../src/modules/campaigns.js";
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
  supportActs: ["The Lamps", " "],
  message: "Our loudest night yet.",
};

describe("validateGig", () => {
  it("accepts a full gig and tidies support acts", () => {
    const v = validateGig(gig);
    expect(v.ok && v.gig.supportActs).toEqual(["The Lamps"]);
  });
  it("names every missing required field", () => {
    const v = validateGig({});
    expect(v.ok).toBe(false);
    if (!v.ok)
      expect(v.errors.map((e) => e.field).sort()).toEqual(
        ["city", "date", "message", "ticket", "time", "venue"].sort(),
      );
  });
  it("takes a price instead of a link, and support acts are optional", () => {
    expect(validateGig({ ...gig, ticketUrl: "", ticketPrice: "free", supportActs: [] }).ok).toBe(
      true,
    );
  });
  it("rejects a bad link, a bad time, an impossible or past date", () => {
    const bad = (o: object) => {
      const v = validateGig({ ...gig, ...o });
      return v.ok ? [] : v.errors.map((e) => `${e.field}:${e.code}`);
    };
    expect(bad({ ticketUrl: "javascript:alert(1)" })).toEqual(["ticketUrl:invalid"]);
    expect(bad({ time: "25:00" })).toEqual(["time:invalid"]);
    expect(bad({ date: "2099-13-01" })).toEqual(["date:invalid"]);
    expect(bad({ date: "2027-02-30" })).toEqual(["date:invalid"]);
    expect(bad({ date: "2020-01-01" })).toEqual(["date:past"]);
  });
});

describe.skipIf(!url)("campaigns api", () => {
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
  const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });
  async function join(email: string): Promise<string> {
    const { token } = await createInvite(pool, email);
    const r = await call("/api/auth/signup", json("POST", { invite: token, email, password: PW }));
    return /band-studio-os-session=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1] ?? "";
  }

  beforeAll(async () => {
    const admin = new pg.Pool({ connectionString: url });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
    await migrate(pool);
    const modules = await loadModules({ pool, env: {} });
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

  it("needs sign-in", async () => {
    expect((await call("/api/campaigns")).status).toBe(401);
  });

  it("saves a gig as a pre-gig campaign and lists it", async () => {
    const a = await join("a@example.com");
    const r = await call("/api/campaigns", json("POST", gig), a);
    expect(r.status).toBe(201);
    const made = await r.json();
    expect(made).toMatchObject({
      stage: "pre-gig",
      venue: gig.venue,
      date: tomorrow,
      time: "21:30",
      supportActs: ["The Lamps"],
      locked: false,
    });
    const list = await (await call("/api/campaigns", {}, a)).json();
    expect(list.campaigns.map((c: { id: string }) => c.id)).toEqual([made.id]);
  });

  it("saves nothing when a required field is missing, and says which", async () => {
    const a = await join("b@example.com");
    const r = await call("/api/campaigns", json("POST", { ...gig, city: "  ", message: "" }), a);
    expect(r.status).toBe(400);
    const body = await r.json();
    expect(body.error.fields).toEqual([
      { field: "city", code: "missing" },
      { field: "message", code: "missing" },
    ]);
    expect((await (await call("/api/campaigns", {}, a)).json()).campaigns).toEqual([]);
  });

  it("edits a gig before the pack, and refuses once the pack has started", async () => {
    const a = await join("c@example.com");
    const made = await (await call("/api/campaigns", json("POST", gig), a)).json();
    const edit = await call(
      `/api/campaigns/${made.id}`,
      json("PUT", { ...gig, venue: "Alcatraz" }),
      a,
    );
    expect(edit.status).toBe(200);
    expect((await edit.json()).venue).toBe("Alcatraz");

    const bad = await call(`/api/campaigns/${made.id}`, json("PUT", { ...gig, venue: "" }), a);
    expect(bad.status).toBe(400);
    expect((await (await call(`/api/campaigns/${made.id}`, {}, a)).json()).venue).toBe("Alcatraz");

    await pool.query("UPDATE campaigns SET pack_started_at = now() WHERE id = $1", [made.id]);
    const locked = await call(
      `/api/campaigns/${made.id}`,
      json("PUT", { ...gig, venue: "Late" }),
      a,
    );
    expect(locked.status).toBe(409);
    expect((await locked.json()).error.code).toBe("gig_locked");
    expect((await (await call(`/api/campaigns/${made.id}`, {}, a)).json()).venue).toBe("Alcatraz");
  });

  it("lets a saved gig whose date has passed still be edited, but not moved to a past date", async () => {
    const a = await join("f@example.com");
    const made = await (await call("/api/campaigns", json("POST", gig), a)).json();
    await pool.query("UPDATE campaigns SET gig_date = '2020-01-01' WHERE id = $1", [made.id]);
    const keep = await call(
      `/api/campaigns/${made.id}`,
      json("PUT", { ...gig, date: "2020-01-01", venue: "Old" }),
      a,
    );
    expect(keep.status).toBe(200);
    const move = await call(
      `/api/campaigns/${made.id}`,
      json("PUT", { ...gig, date: "2021-01-01" }),
      a,
    );
    expect(move.status).toBe(400);
  });

  it("keeps one band's gigs from another band", async () => {
    const a = await join("d@example.com");
    const b = await join("e@example.com");
    const made = await (await call("/api/campaigns", json("POST", gig), a)).json();
    expect((await call(`/api/campaigns/${made.id}`, {}, b)).status).toBe(404);
    expect((await call(`/api/campaigns/${made.id}`, json("PUT", gig), b)).status).toBe(404);
    expect((await (await call("/api/campaigns", {}, b)).json()).campaigns).toEqual([]);
  });
});
