import { randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type pg from "pg";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";
import { bandForUser, MAX_BAND_NAME, type Band } from "./bands.js";

export const MAX_IMAGES = 5;
/** The phone shrinks to about 0.3 MB; this is the hard ceiling the server enforces (D-059). */
export const MAX_IMAGE_BYTES = 1_500_000;
export const MAX_GENRES = 8;
export const MAX_NEVER = 12;
const MAX_TAG = 40;
const MAX_NEVER_ITEM = 100;
const MAX_CREDIT = 100;

const fail = (
  c: Context,
  status: 400 | 401 | 404 | 409 | 413 | 415,
  code: string,
  message: string,
) => c.json({ error: { code, message } }, status);

/** The kind of image the bytes really are (not what the caller says), or null. */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v))
    return "image/png";
  const ascii = (from: number, s: string) =>
    [...s].every((ch, i) => b[from + i] === ch.charCodeAt(0));
  if (b.length > 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  return null;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

/** Trimmed, de-duplicated (ignoring case) list of short strings, or null when the input is bad. */
export function cleanList(v: unknown, max: number, maxLen: number): string[] | null {
  if (!Array.isArray(v) || v.length > max * 4) return null;
  const out: string[] = [];
  for (const raw of v) {
    if (typeof raw !== "string") return null;
    const s = raw.trim().replace(/\s+/g, " ");
    if (!s) continue;
    if (s.length > maxLen || CONTROL.test(s)) return null;
    if (!out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.length > max ? null : out;
}

export interface IdentitySnapshot {
  name: string;
  genres: string[];
  grit: number;
  never: string[];
  images: { id: string; credit: string }[];
}

/** JSON with sorted keys: Postgres jsonb does not keep key order, so compare in this form. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => (a < b ? -1 : 1)))
      : val,
  );
}

type Db = pg.Pool | pg.PoolClient;

async function snapshotOf(db: Db, band: { id: string }): Promise<IdentitySnapshot> {
  // One after another: a transaction's client runs one query at a time.
  const b = await db.query("SELECT name FROM bands WHERE id = $1", [band.id]);
  const i = await db.query("SELECT genres, grit, never FROM band_identities WHERE band_id = $1", [
    band.id,
  ]);
  const imgs = await db.query(
    "SELECT id, credit FROM band_reference_images WHERE band_id = $1 ORDER BY created_at, id",
    [band.id],
  );
  const row = i.rows[0] as { genres: string[]; grit: number; never: string[] } | undefined;
  return {
    name: (b.rows[0]?.name as string) ?? "",
    genres: row?.genres ?? [],
    grit: row?.grit ?? 3,
    never: row?.never ?? [],
    images: imgs.rows as { id: string; credit: string }[],
  };
}

/**
 * The band's current identity version (0 until the driver has saved one) and the inputs of that
 * version, read in one query so the two always belong together.
 */
export async function currentIdentity(
  pool: pg.Pool,
  bandId: string,
): Promise<{ version: number } & IdentitySnapshot> {
  const r = await pool.query(
    `SELECT i.version, v.snapshot FROM band_identities i
     LEFT JOIN band_identity_versions v ON v.band_id = i.band_id AND v.version = i.version
     WHERE i.band_id = $1`,
    [bandId],
  );
  const row = r.rows[0] as { version: number; snapshot: IdentitySnapshot | null } | undefined;
  if (row?.snapshot) return { version: row.version, ...row.snapshot };
  return { version: 0, ...(await snapshotOf(pool, { id: bandId })) };
}

/**
 * Call inside the band's transaction after any change to the inputs: when the snapshot differs
 * from the last one, it becomes the next version. An unchanged save keeps the version.
 */
async function commit(client: pg.PoolClient, bandId: string): Promise<number> {
  await client.query("INSERT INTO band_identities (band_id) VALUES ($1) ON CONFLICT DO NOTHING", [
    bandId,
  ]);
  const cur = await client.query(
    "SELECT version FROM band_identities WHERE band_id = $1 FOR UPDATE",
    [bandId],
  );
  const version = cur.rows[0].version as number;
  const snap = await snapshotOf(client, { id: bandId });
  const last = await client.query(
    "SELECT snapshot FROM band_identity_versions WHERE band_id = $1 AND version = $2",
    [bandId, version],
  );
  if (version > 0 && canonical(last.rows[0]?.snapshot) === canonical(snap)) return version;
  const next = version + 1;
  await client.query(
    "INSERT INTO band_identity_versions (band_id, version, snapshot) VALUES ($1, $2, $3)",
    [bandId, next, JSON.stringify(snap)],
  );
  await client.query(
    "UPDATE band_identities SET version = $2, updated_at = now() WHERE band_id = $1",
    [bandId, next],
  );
  return next;
}

async function inBandTransaction<T>(
  pool: pg.Pool,
  bandId: string,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // One writer per band at a time, so the image count and the version number cannot race.
    await client.query("SELECT 1 FROM bands WHERE id = $1 FOR UPDATE", [bandId]);
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

const factory: ModuleFactory = ({ pool }) => ({
  name: "identity",
  routes(resolveUser: ResolveUser) {
    const app = new Hono<{ Variables: { band: Band } }>();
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

    const view = async (band: Band) => {
      const v = await pool.query("SELECT version FROM band_identities WHERE band_id = $1", [
        band.id,
      ]);
      const cur = await snapshotOf(pool, band);
      return {
        version: (v.rows[0]?.version as number) ?? 0,
        name: cur.name,
        genres: cur.genres,
        grit: cur.grit,
        never: cur.never,
        images: cur.images.map((i) => ({
          id: i.id,
          credit: i.credit,
          url: `/api/identity/images/${i.id}`,
        })),
        limits: { images: MAX_IMAGES, imageBytes: MAX_IMAGE_BYTES },
      };
    };

    app.get("/", async (c) => c.json(await view(c.get("band"))));

    app.put(
      "/",
      bodyLimit({
        maxSize: 16 * 1024,
        onError: (c) => fail(c, 413, "invalid_argument", "request too large"),
      }),
      async (c) => {
        const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
        const name = typeof body?.name === "string" ? body.name.trim() : "";
        if (!name || name.length > MAX_BAND_NAME || CONTROL.test(name))
          return fail(c, 400, "invalid_name", `name must be 1 to ${MAX_BAND_NAME} characters`);
        const genres = cleanList(body?.genres, MAX_GENRES, MAX_TAG);
        if (!genres)
          return fail(
            c,
            400,
            "invalid_genres",
            `genres: up to ${MAX_GENRES}, ${MAX_TAG} characters each`,
          );
        const never = cleanList(body?.never, MAX_NEVER, MAX_NEVER_ITEM);
        if (!never)
          return fail(
            c,
            400,
            "invalid_never",
            `never list: up to ${MAX_NEVER}, ${MAX_NEVER_ITEM} characters each`,
          );
        const grit = body?.grit;
        if (typeof grit !== "number" || !Number.isInteger(grit) || grit < 1 || grit > 5)
          return fail(c, 400, "invalid_grit", "grit must be a whole number from 1 to 5");
        const band = c.get("band");
        await inBandTransaction(pool, band.id, async (client) => {
          await client.query("UPDATE bands SET name = $2, updated_at = now() WHERE id = $1", [
            band.id,
            name,
          ]);
          await client.query(
            `INSERT INTO band_identities (band_id, genres, grit, never) VALUES ($1, $2, $3, $4)
             ON CONFLICT (band_id) DO UPDATE SET genres = $2, grit = $3, never = $4`,
            [band.id, JSON.stringify(genres), grit, JSON.stringify(never)],
          );
          await commit(client, band.id);
        });
        return c.json(await view(band));
      },
    );

    // Reference images go up through this server first (D-059). The body is the image itself; the
    // phone has already shrunk it. The rights sentence must have been confirmed (D-044).
    app.post(
      "/images",
      bodyLimit({
        maxSize: MAX_IMAGE_BYTES,
        onError: (c) => fail(c, 413, "too_large", "that image is too large"),
      }),
      async (c) => {
        if (c.req.header("x-rights-confirmed") !== "yes")
          return fail(c, 400, "rights_required", "confirm you have the right to use this image");
        let credit = "";
        try {
          credit = decodeURIComponent(c.req.header("x-credit") ?? "").trim();
        } catch {
          return fail(c, 400, "invalid_argument", "bad credit");
        }
        if (credit.length > MAX_CREDIT || CONTROL.test(credit))
          return fail(c, 400, "invalid_argument", `credit is up to ${MAX_CREDIT} characters`);
        const bytes = new Uint8Array(await c.req.arrayBuffer());
        // The real size and type are checked here, whatever the phone said.
        if (bytes.length > MAX_IMAGE_BYTES)
          return fail(c, 413, "too_large", "that image is too large");
        const type = sniffImage(bytes);
        if (!type) return fail(c, 415, "unsupported_type", "use a JPEG, PNG or WebP image");
        const band = c.get("band");
        const id = randomUUID();
        const added = await inBandTransaction(pool, band.id, async (client) => {
          const n = await client.query(
            "SELECT count(*)::int AS n FROM band_reference_images WHERE band_id = $1",
            [band.id],
          );
          if ((n.rows[0].n as number) >= MAX_IMAGES) return false;
          await client.query(
            "INSERT INTO band_reference_images (id, band_id, content_type, size, credit, data) VALUES ($1,$2,$3,$4,$5,$6)",
            [id, band.id, type, bytes.length, credit, Buffer.from(bytes)],
          );
          await commit(client, band.id);
          return true;
        });
        if (!added) return fail(c, 409, "limit_reached", `up to ${MAX_IMAGES} reference images`);
        return c.json(await view(band), 201);
      },
    );

    // Only the caller's own band's images; any other id is "not found".
    app.get("/images/:id", async (c) => {
      const r = await pool.query(
        "SELECT content_type, data FROM band_reference_images WHERE id = $1 AND band_id = $2",
        [c.req.param("id"), c.get("band").id],
      );
      if (!r.rows[0]) return fail(c, 404, "not_found", "no such image");
      c.header("content-type", r.rows[0].content_type as string);
      c.header("cache-control", "private, max-age=300");
      c.header("x-content-type-options", "nosniff");
      return c.body(new Uint8Array(r.rows[0].data as Buffer));
    });

    app.delete("/images/:id", async (c) => {
      const band = c.get("band");
      const removed = await inBandTransaction(pool, band.id, async (client) => {
        const r = await client.query(
          "DELETE FROM band_reference_images WHERE id = $1 AND band_id = $2",
          [c.req.param("id"), band.id],
        );
        if (!r.rowCount) return false;
        await commit(client, band.id);
        return true;
      });
      if (!removed) return fail(c, 404, "not_found", "no such image");
      return c.json(await view(band));
    });
    return app as unknown as Hono;
  },
  // band_identities, their versions and images go with the band (ON DELETE CASCADE).
});

export default factory;
