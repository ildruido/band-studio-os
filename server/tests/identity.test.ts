// BS-010: a driver saves the band's identity; versions, reference images and band isolation.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import { loadModules } from "../src/module-loader.js";
import {
  cleanList,
  currentIdentity,
  IDENTITY_REQUESTS_PER_MINUTE,
  sniffImage,
} from "../src/modules/identity.js";
import { buildApp } from "../src/wire.js";

const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";
// Smallest valid-looking headers: the server checks the real bytes, not the claimed type.
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 2]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72]);

describe("identity helpers", () => {
  it("recognises images by their bytes", () => {
    expect(sniffImage(JPEG)).toBe("image/jpeg");
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(new TextEncoder().encode("<svg xmlns='x'></svg> not an image"))).toBeNull();
  });
  it("cleans lists", () => {
    expect(cleanList([" Punk ", "punk", "", "Post  rock"], 8, 40)).toEqual(["Punk", "Post rock"]);
    expect(cleanList(["a", 5], 8, 40)).toBeNull();
    expect(cleanList(["x".repeat(41)], 8, 40)).toBeNull();
    expect(cleanList(["1", "2", "3"], 2, 40)).toBeNull();
  });
});

describe.skipIf(!url)("identity", () => {
  const schema = `t_${Math.random().toString(36).slice(2, 10)}`;
  let pool: pg.Pool;
  let app: ReturnType<typeof buildApp>;

  const call = (path: string, init: RequestInit = {}, cookie?: string, headers = {}) =>
    app.request(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        host: "x.test",
        ...headers,
        ...(cookie && { cookie: `band-studio-os-session=${cookie}` }),
      },
    });
  const put = (cookie: string, body: unknown) =>
    call("/api/identity", { method: "PUT", body: JSON.stringify(body) }, cookie);
  const upload = (cookie: string, bytes: Uint8Array, headers: Record<string, string> = {}) =>
    call("/api/identity/images", { method: "POST", body: Buffer.from(bytes) }, cookie, {
      "content-type": "image/jpeg",
      "x-rights-confirmed": "yes",
      ...headers,
    });
  async function join(email: string): Promise<string> {
    const { token } = await createInvite(pool, email);
    const r = await call("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ invite: token, email, password: PW }),
    });
    return /band-studio-os-session=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1] ?? "";
  }
  const good = { name: "The Wrecks", genres: ["Punk", "Garage"], grit: 4, never: ["Stock photos"] };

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

  it("counts a band rename as a new identity version", async () => {
    const c = await join("rename@x.test");
    // Before any identity is saved, a rename leaves version 0.
    await call("/api/bands/me", { method: "PUT", body: JSON.stringify({ name: "Early" }) }, c);
    expect((await (await call("/api/identity", {}, c)).json()).version).toBe(0);
    expect((await (await put(c, good)).json()).version).toBe(1);
    const r = await call(
      "/api/bands/me",
      { method: "PUT", body: JSON.stringify({ name: "Wrecks 2" }) },
      c,
    );
    expect(r.status).toBe(200);
    expect(await (await call("/api/identity", {}, c)).json()).toMatchObject({
      version: 2,
      name: "Wrecks 2",
    });
    // Same name again changes nothing.
    await call("/api/bands/me", { method: "PUT", body: JSON.stringify({ name: "Wrecks 2" }) }, c);
    expect((await (await call("/api/identity", {}, c)).json()).version).toBe(2);
  });

  it("rate limits the identity routes per band", async () => {
    const c = await join("limit@x.test");
    const codes: number[] = [];
    for (let i = 0; i < IDENTITY_REQUESTS_PER_MINUTE + 1; i++)
      codes.push((await put(c, good)).status);
    // Reading is never limited.
    expect((await call("/api/identity", {}, c)).status).toBe(200);
    expect(codes.slice(0, IDENTITY_REQUESTS_PER_MINUTE).every((x) => x === 200)).toBe(true);
    expect(codes.at(-1)).toBe(429);
    // Another band is not affected.
    expect((await put(await join("limit2@x.test"), good)).status).toBe(200);
  });

  it("needs sign-in", async () => {
    expect((await call("/api/identity")).status).toBe(401);
  });

  it("saves the identity, edits it later, and counts versions only when something changed", async () => {
    const c = await join("id1@x.test");
    const empty = await (await call("/api/identity", {}, c)).json();
    expect(empty).toMatchObject({ version: 0, grit: 3, genres: [], never: [] });

    const first = await (await put(c, good)).json();
    expect(first).toMatchObject({
      version: 1,
      name: "The Wrecks",
      grit: 4,
      genres: ["Punk", "Garage"],
    });
    // Saving the same thing again keeps version 1.
    expect((await (await put(c, good)).json()).version).toBe(1);
    // An edit makes version 2; the band name also lives on the band.
    const edited = await (await put(c, { ...good, grit: 5, name: "Wrecks" })).json();
    expect(edited).toMatchObject({ version: 2, grit: 5, name: "Wrecks" });
    expect((await (await call("/api/bands/me", {}, c)).json()).name).toBe("Wrecks");

    const band = await (await call("/api/bands/me", {}, c)).json();
    const cur = await currentIdentity(pool, band.id);
    expect(cur.version).toBe(2);
    // Version 1 can still be read back with its original inputs.
    const v1 = await pool.query(
      "SELECT snapshot FROM band_identity_versions WHERE band_id = $1 AND version = 1",
      [band.id],
    );
    expect(v1.rows[0].snapshot).toMatchObject({ name: "The Wrecks", grit: 4 });
  });

  it("refuses bad input and saves nothing", async () => {
    const c = await join("id2@x.test");
    await put(c, good);
    for (const bad of [
      { ...good, name: "" },
      { ...good, grit: 0 },
      { ...good, grit: 2.5 },
      { ...good, grit: "4" },
      { ...good, genres: "punk" },
      { ...good, genres: Array.from({ length: 9 }, (_, i) => `g${i}`) },
      { ...good, never: [5] },
    ]) {
      const r = await put(c, bad);
      expect(r.status).toBe(400);
      // each rule has its own code, so the page can say which one
      expect((await r.json()).error.code).toMatch(/^invalid_(name|genres|grit|never)$/);
    }
    expect((await (await call("/api/identity", {}, c)).json()).version).toBe(1);
  });

  it("takes up to five reference images, refuses a sixth, and each change is a new version", async () => {
    const c = await join("id3@x.test");
    await put(c, good);
    for (let i = 0; i < 5; i++) {
      const r = await upload(c, JPEG, { "x-credit": encodeURIComponent(`Photo ${i}`) });
      expect(r.status).toBe(201);
    }
    const sixth = await upload(c, JPEG);
    expect(sixth.status).toBe(409);
    expect((await sixth.json()).error.code).toBe("limit_reached");
    const view = await (await call("/api/identity", {}, c)).json();
    expect(view.images).toHaveLength(5);
    expect(view.images[0].credit).toBe("Photo 0");
    expect(view.version).toBe(6); // 1 for the save, 1 per image

    const img = await call(view.images[0].url, {}, c);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/jpeg");

    const after = await (await call(view.images[0].url, { method: "DELETE" }, c)).json();
    expect(after.images).toHaveLength(4);
    expect(after.version).toBe(7);
    expect((await upload(c, PNG)).status).toBe(201);
  });

  it("requires the rights confirmation, a real image, and the size limit", async () => {
    const c = await join("id4@x.test");
    const noRights = await call(
      "/api/identity/images",
      { method: "POST", body: Buffer.from(JPEG) },
      c,
    );
    expect(noRights.status).toBe(400);
    expect((await noRights.json()).error.code).toBe("rights_required");
    const notImage = await upload(c, new TextEncoder().encode("<script>alert(1)</script> padding"));
    expect(notImage.status).toBe(415);
    const big = new Uint8Array(1_600_000);
    big.set(JPEG);
    expect((await upload(c, big)).status).toBe(413);
    expect((await (await call("/api/identity", {}, c)).json()).images).toHaveLength(0);
  });

  it("keeps one band's identity and images away from another", async () => {
    const ca = await join("ida@x.test");
    const cb = await join("idb@x.test");
    await put(ca, good);
    await upload(ca, JPEG);
    const a = await (await call("/api/identity", {}, ca)).json();
    expect((await call(a.images[0].url, {}, cb)).status).toBe(404);
    expect((await call(a.images[0].url, { method: "DELETE" }, cb)).status).toBe(404);
    expect((await (await call("/api/identity", {}, ca)).json()).images).toHaveLength(1);
    expect(await (await call("/api/identity", {}, cb)).json()).toMatchObject({
      version: 0,
      images: [],
    });
  });
});
