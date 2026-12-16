import { randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";
import { bandForUser, type Band } from "./bands.js";

export const LIMITS = { venue: 120, city: 80, price: 60, url: 500, act: 80, acts: 8, message: 200 };

export interface GigInput {
  venue: string;
  city: string;
  date: string;
  time: string;
  ticketUrl: string;
  ticketPrice: string;
  supportActs: string[];
  message: string;
}

/** One problem with the form: which field, and why (`missing`, `invalid`, `too_long`, `past`). */
export interface FieldError {
  field: keyof GigInput | "ticket";
  code: "missing" | "invalid" | "too_long" | "past";
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Checks a gig as typed. Returns every problem at once, so the form can name them all. */
export function validateGig(
  raw: unknown,
  today = new Date(),
  opts: { allowPast?: boolean } = {},
): { ok: true; gig: GigInput } | { ok: false; errors: FieldError[] } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const gig: GigInput = {
    venue: str(b.venue),
    city: str(b.city),
    date: str(b.date),
    time: str(b.time),
    ticketUrl: str(b.ticketUrl),
    ticketPrice: str(b.ticketPrice),
    supportActs: Array.isArray(b.supportActs) ? b.supportActs.map(str).filter((a) => a !== "") : [],
    message: str(b.message),
  };
  const errors: FieldError[] = [];
  const text = (field: "venue" | "city" | "message", max: number) => {
    if (!gig[field]) errors.push({ field, code: "missing" });
    else if (gig[field].length > max) errors.push({ field, code: "too_long" });
    else if (CONTROL.test(gig[field])) errors.push({ field, code: "invalid" });
  };
  text("venue", LIMITS.venue);
  text("city", LIMITS.city);
  text("message", LIMITS.message);

  if (!gig.date) errors.push({ field: "date", code: "missing" });
  else {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(gig.date);
    const parsed = d ? new Date(`${gig.date}T00:00:00Z`) : null;
    const real =
      parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(gig.date);
    if (!real) errors.push({ field: "date", code: "invalid" });
    // Pre-gig: a date before yesterday (UTC) is a typo; one day of slack covers every time zone.
    else if (
      !opts.allowPast &&
      gig.date < new Date(today.getTime() - 86_400_000).toISOString().slice(0, 10)
    )
      errors.push({ field: "date", code: "past" });
  }
  if (!gig.time) errors.push({ field: "time", code: "missing" });
  else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(gig.time))
    errors.push({ field: "time", code: "invalid" });

  // A ticket link or a price (free entry is a price: "free"). At least one.
  if (!gig.ticketUrl && !gig.ticketPrice) errors.push({ field: "ticket", code: "missing" });
  if (gig.ticketUrl) {
    let ok = false;
    try {
      ok = ["http:", "https:"].includes(new URL(gig.ticketUrl).protocol);
    } catch {
      /* not a link */
    }
    if (gig.ticketUrl.length > LIMITS.url) errors.push({ field: "ticketUrl", code: "too_long" });
    else if (!ok || CONTROL.test(gig.ticketUrl))
      errors.push({ field: "ticketUrl", code: "invalid" });
  }
  if (gig.ticketPrice.length > LIMITS.price)
    errors.push({ field: "ticketPrice", code: "too_long" });
  else if (CONTROL.test(gig.ticketPrice)) errors.push({ field: "ticketPrice", code: "invalid" });
  if (
    gig.supportActs.length > LIMITS.acts ||
    gig.supportActs.some((a) => a.length > LIMITS.act || CONTROL.test(a))
  )
    errors.push({ field: "supportActs", code: "invalid" });

  return errors.length ? { ok: false, errors } : { ok: true, gig };
}

interface Row {
  id: string;
  stage: string;
  venue: string;
  city: string;
  gig_date: string;
  gig_time: string;
  ticket_url: string;
  ticket_price: string;
  support_acts: string[];
  message: string;
  pack_started_at: Date | null;
}

const COLUMNS = `id, stage, venue, city, to_char(gig_date, 'YYYY-MM-DD') AS gig_date,
  to_char(gig_time, 'HH24:MI') AS gig_time, ticket_url, ticket_price, support_acts, message,
  pack_started_at`;

const present = (r: Row) => ({
  id: r.id,
  stage: r.stage,
  venue: r.venue,
  city: r.city,
  date: r.gig_date,
  time: r.gig_time,
  ticketUrl: r.ticket_url,
  ticketPrice: r.ticket_price,
  supportActs: r.support_acts,
  message: r.message,
  locked: r.pack_started_at !== null,
});

const fail = (c: Context, status: 400 | 401 | 404 | 409 | 413, code: string, message: string) =>
  c.json({ error: { code, message } }, status);

const factory: ModuleFactory = ({ pool }) => ({
  name: "campaigns",
  routes(resolveUser: ResolveUser) {
    const app = new Hono<{ Variables: { band: Band } }>();
    app.use(
      "*",
      bodyLimit({
        maxSize: 8 * 1024,
        onError: (c) => fail(c, 413, "invalid_argument", "request too large"),
      }),
    );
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

    const invalid = (c: Context, errors: FieldError[]) =>
      c.json(
        { error: { code: "invalid_argument", message: "check the gig", fields: errors } },
        400,
      );

    app.get("/", async (c) => {
      const r = await pool.query<Row>(
        `SELECT ${COLUMNS} FROM campaigns WHERE band_id = $1 ORDER BY gig_date DESC, gig_time DESC`,
        [c.get("band").id],
      );
      return c.json({ campaigns: r.rows.map(present) });
    });

    app.post("/", async (c) => {
      const v = validateGig(await c.req.json().catch(() => null));
      if (!v.ok) return invalid(c, v.errors);
      const g = v.gig;
      const id = randomUUID();
      const r = await pool.query<Row>(
        `INSERT INTO campaigns (id, band_id, venue, city, gig_date, gig_time, ticket_url,
           ticket_price, support_acts, message)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10) RETURNING ${COLUMNS}`,
        [
          id,
          c.get("band").id,
          g.venue,
          g.city,
          g.date,
          g.time,
          g.ticketUrl,
          g.ticketPrice,
          JSON.stringify(g.supportActs),
          g.message,
        ],
      );
      return c.json(present(r.rows[0]!), 201);
    });

    // A campaign id that is not this band's is "not found", whether or not it exists.
    app.get("/:id", async (c) => {
      const r = await pool.query<Row>(
        `SELECT ${COLUMNS} FROM campaigns WHERE id = $1 AND band_id = $2`,
        [c.req.param("id"), c.get("band").id],
      );
      return r.rows[0] ? c.json(present(r.rows[0])) : fail(c, 404, "not_found", "no such gig");
    });

    app.put("/:id", async (c) => {
      const body = await c.req.json().catch(() => null);
      // A date already saved stays editable once it has passed (the pack may never have been made).
      const cur = await pool.query<{ d: string }>(
        "SELECT to_char(gig_date, 'YYYY-MM-DD') AS d FROM campaigns WHERE id = $1 AND band_id = $2",
        [c.req.param("id"), c.get("band").id],
      );
      const v = validateGig(body, new Date(), {
        allowPast: cur.rows[0]?.d === (body as { date?: unknown } | null)?.date,
      });
      if (!v.ok) return invalid(c, v.errors);
      const g = v.gig;
      // The lock is in the same statement as the write, so a pack starting at the same moment
      // cannot be edited under.
      const r = await pool.query<Row>(
        `UPDATE campaigns SET venue = $3, city = $4, gig_date = $5, gig_time = $6, ticket_url = $7,
           ticket_price = $8, support_acts = $9::jsonb, message = $10, updated_at = now()
         WHERE id = $1 AND band_id = $2 AND pack_started_at IS NULL RETURNING ${COLUMNS}`,
        [
          c.req.param("id"),
          c.get("band").id,
          g.venue,
          g.city,
          g.date,
          g.time,
          g.ticketUrl,
          g.ticketPrice,
          JSON.stringify(g.supportActs),
          g.message,
        ],
      );
      if (r.rows[0]) return c.json(present(r.rows[0]));
      const exists = await pool.query("SELECT 1 FROM campaigns WHERE id = $1 AND band_id = $2", [
        c.req.param("id"),
        c.get("band").id,
      ]);
      return exists.rows[0]
        ? fail(c, 409, "gig_locked", "the pack has been generated; the gig can no longer be edited")
        : fail(c, 404, "not_found", "no such gig");
    });
    return app as unknown as Hono;
  },
});

export default factory;
