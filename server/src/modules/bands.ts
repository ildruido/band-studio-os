import { randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import type pg from "pg";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";

export interface Band {
  id: string;
  name: string;
}

export const MAX_BAND_NAME = 80;

/**
 * The signed-in account's band, made on first use. One account owns one band (unique owner_id),
 * so two calls racing for the first time still end with one row.
 */
export async function bandForUser(pool: pg.Pool, userId: string): Promise<Band> {
  await pool.query(
    "INSERT INTO bands (id, owner_id) VALUES ($1, $2) ON CONFLICT (owner_id) DO NOTHING",
    [randomUUID(), userId],
  );
  const r = await pool.query("SELECT id, name FROM bands WHERE owner_id = $1", [userId]);
  return r.rows[0] as Band;
}

const fail = (c: Context, status: 400 | 401 | 404, code: string, message: string) =>
  c.json({ error: { code, message } }, status);

const factory: ModuleFactory = ({ pool }) => ({
  name: "bands",
  routes(resolveUser: ResolveUser) {
    const app = new Hono<{ Variables: { band: Band } }>();
    // Every route below works on the caller's own band: it comes from the session, never from
    // the request. Later modules scope their rows the same way (WHERE band_id = band.id).
    app.use("*", async (c, next) => {
      const userId = await resolveUser(c);
      if (!userId) return fail(c, 401, "unauthenticated", "sign in first");
      c.set("band", await bandForUser(pool, userId));
      await next();
    });

    app.get("/me", (c) => c.json(c.get("band")));

    app.put("/me", async (c) => {
      const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      if (!name || name.length > MAX_BAND_NAME)
        return fail(c, 400, "invalid_argument", `name must be 1 to ${MAX_BAND_NAME} characters`);
      const band = c.get("band");
      await pool.query("UPDATE bands SET name = $2, updated_at = now() WHERE id = $1", [
        band.id,
        name,
      ]);
      return c.json({ id: band.id, name });
    });

    // A band id in the address is only ever the caller's own; any other is "not found", so the
    // answer does not reveal whether that band exists.
    app.get("/:id", (c) => {
      const band = c.get("band");
      return c.req.param("id") === band.id
        ? c.json(band)
        : fail(c, 404, "invalid_argument", "unknown route");
    });
    return app as unknown as Hono;
  },
  async onDeleteUser(client, userId) {
    await client.query("DELETE FROM bands WHERE owner_id = $1", [userId]);
  },
});

export default factory;
