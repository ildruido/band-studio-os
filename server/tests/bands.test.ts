// BS-009: an invited driver signs in and owns one band; no band can reach another's data.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite, deleteUser } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import { loadModules, type ServerModule } from "../src/module-loader.js";
import { buildApp } from "../src/wire.js";

const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";

describe.skipIf(!url)("bands", () => {
  const schema = `t_${Math.random().toString(36).slice(2, 10)}`;
  let pool: pg.Pool;
  let modules: ServerModule[];
  let app: ReturnType<typeof buildApp>;

  const call = async (path: string, init: RequestInit = {}, cookie?: string): Promise<Response> =>
    app.request(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        host: "x.test",
        ...(cookie && { cookie: `band-studio-os-session=${cookie}` }),
      },
    });
  const cookieOf = (r: Response) =>
    /band-studio-os-session=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1] ?? "";

  /** Redeems a fresh invite the way a driver does, and returns the session cookie. */
  async function join(email: string): Promise<string> {
    const { token } = await createInvite(pool, email);
    const r = await call("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ invite: token, email, password: PW }),
    });
    expect(r.status).toBe(200);
    return cookieOf(r);
  }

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

  it("needs sign-in", async () => {
    expect((await call("/api/bands/me")).status).toBe(401);
  });

  it("gives an invited driver exactly one band, however often they ask", async () => {
    const cookie = await join("one@x.test");
    const [a, b] = await Promise.all([
      call("/api/bands/me", {}, cookie).then((r) => r.json()),
      call("/api/bands/me", {}, cookie).then((r) => r.json()),
    ]);
    expect(a.id).toBe(b.id);
    const rows = await pool.query(
      "SELECT 1 FROM bands b JOIN users u ON u.id = b.owner_id WHERE u.email = 'one@x.test'",
    );
    expect(rows.rowCount).toBe(1);
  });

  it("keeps the band after signing out and back in", async () => {
    const first = await join("again@x.test");
    const id = (await (await call("/api/bands/me", {}, first)).json()).id;
    await call("/api/auth/logout", { method: "POST" }, first);
    const r = await call("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "again@x.test", password: PW }),
    });
    const again = await (await call("/api/bands/me", {}, cookieOf(r))).json();
    expect(again.id).toBe(id);
  });

  it("never lets one band read or change another's data", async () => {
    const ca = await join("a@x.test");
    const cb = await join("b@x.test");
    const a = await (await call("/api/bands/me", {}, ca)).json();
    const b = await (await call("/api/bands/me", {}, cb)).json();
    expect(a.id).not.toBe(b.id);

    await call("/api/bands/me", { method: "PUT", body: JSON.stringify({ name: "Alpha" }) }, ca);
    await call("/api/bands/me", { method: "PUT", body: JSON.stringify({ name: "Beta" }) }, cb);
    expect((await (await call("/api/bands/me", {}, ca)).json()).name).toBe("Alpha");
    expect((await (await call("/api/bands/me", {}, cb)).json()).name).toBe("Beta");

    // B asks for A's band by id: not found, same answer as for an id that does not exist.
    const peek = await call(`/api/bands/${a.id}`, {}, cb);
    const nothing = await call("/api/bands/no-such-band", {}, cb);
    expect(peek.status).toBe(404);
    expect(await peek.json()).toEqual(await nothing.json());
    // A body naming A's id cannot redirect B's write.
    await call(
      "/api/bands/me",
      { method: "PUT", body: JSON.stringify({ name: "Hijack", id: a.id }) },
      cb,
    );
    expect((await (await call("/api/bands/me", {}, ca)).json()).name).toBe("Alpha");

    // The documents API stays per account too.
    const uid = (await (await call("/api/auth/me", {}, ca)).json()).userId;
    const doc = await call(`/api/db/doc?path=data/users/${uid}/x`, {}, cb);
    expect(doc.status).toBe(403);
  });

  it("checks the band name", async () => {
    const c = await join("name@x.test");
    for (const name of ["", "   ", "x".repeat(81), 5, "bad\u0000name"]) {
      const r = await call("/api/bands/me", { method: "PUT", body: JSON.stringify({ name }) }, c);
      expect(r.status).toBe(400);
    }
    const big = await call(
      "/api/bands/me",
      { method: "PUT", body: JSON.stringify({ name: "x".repeat(9000) }) },
      c,
    );
    expect(big.status).toBe(413);
  });

  it("removes the band and its jobs with the account", async () => {
    const c = await join("gone@x.test");
    const band = await (await call("/api/bands/me", {}, c)).json();
    await pool.query("INSERT INTO jobs (band_id, kind) VALUES ($1, 'test')", [band.id]);
    expect(await deleteUser(pool, "gone@x.test", modules)).toBe(true);
    expect((await pool.query("SELECT 1 FROM bands WHERE id = $1", [band.id])).rowCount).toBe(0);
    expect((await pool.query("SELECT 1 FROM jobs WHERE band_id = $1", [band.id])).rowCount).toBe(0);
  });
});
