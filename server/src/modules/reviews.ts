// BS-015: private review links. The driver makes a link per campaign, bandmates open it with no
// account, the driver can turn it off at once. The public route sits outside the stack's sign-in:
// the token is the only credential, so it is long, random and stored only as a hash.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ipOf } from "../auth.js";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";
import { FailureLimiter } from "../ratelimit.js";
import { bandForUser, type Band } from "./bands.js";

export const LINK_DAYS = 30;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const fail = (c: Context, status: 400 | 401 | 404 | 410 | 413 | 429, code: string, msg: string) =>
  c.json({ error: { code, message: msg } }, status);

interface LinkRow {
  id: string;
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}
const presentLink = (r: LinkRow, now = new Date()) => ({
  id: r.id,
  createdAt: r.created_at.toISOString(),
  expiresAt: r.expires_at.toISOString(),
  revokedAt: r.revoked_at?.toISOString() ?? null,
  status: r.revoked_at ? "revoked" : r.expires_at <= now ? "expired" : "active",
});

const factory: ModuleFactory = ({ pool, env }) => ({
  name: "reviews",
  routes(resolveUser: ResolveUser) {
    const app = new Hono<{ Variables: { band: Band } }>();
    // 2 KB is plenty for a token or a short answer.
    app.use(
      "*",
      bodyLimit({
        maxSize: 2 * 1024,
        onError: (c) => fail(c, 413, "invalid_argument", "request too large"),
      }),
    );

    // --- Public: no sign-in. Unknown, expired and revoked answer the same 410 with no data. ---
    const byIp = new FailureLimiter(60, 60_000);
    app.post("/open", async (c) => {
      c.header("Cache-Control", "no-store");
      c.header("X-Robots-Tag", "noindex, nofollow");
      if (!byIp.reserve(ipOf(c, env.TRUST_PROXY === "1")))
        return fail(c, 429, "rate_limited", "too many requests, slow down");
      const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
      const token = typeof body?.token === "string" ? body.token : "";
      const gone = () => fail(c, 410, "link_unavailable", "this link does not work");
      if (!TOKEN.test(token)) return gone();
      const r = await pool.query(
        `SELECT c.venue, c.city, to_char(c.gig_date, 'YYYY-MM-DD') AS gig_date,
                to_char(c.gig_time, 'HH24:MI') AS gig_time, b.name AS band
           FROM review_links l
           JOIN campaigns c ON c.id = l.campaign_id
           JOIN bands b ON b.id = c.band_id
           JOIN users u ON u.id = b.owner_id
          WHERE l.token_hash = $1 AND l.revoked_at IS NULL AND l.expires_at > now()
            AND u.disabled_at IS NULL`,
        [hashToken(token)],
      );
      const g = r.rows[0] as
        | { venue: string; city: string; gig_date: string; gig_time: string; band: string }
        | undefined;
      if (!g) return gone();
      return c.json({
        band: g.band,
        gig: { venue: g.venue, city: g.city, date: g.gig_date, time: g.gig_time },
      });
    });

    // --- Driver: signed in, and only for the band's own campaigns. ---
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

    const ownCampaign = async (c: Context<{ Variables: { band: Band } }>) => {
      const r = await pool.query("SELECT 1 FROM campaigns WHERE id = $1 AND band_id = $2", [
        c.req.param("campaignId"),
        c.get("band").id,
      ]);
      return r.rows.length > 0;
    };

    // The links of a campaign and what bandmates answered.
    app.get("/campaigns/:campaignId", async (c) => {
      if (!(await ownCampaign(c))) return fail(c, 404, "not_found", "no such gig");
      const id = c.req.param("campaignId");
      const [links, decisions] = await Promise.all([
        pool.query<LinkRow>(
          "SELECT id, created_at, expires_at, revoked_at FROM review_links WHERE campaign_id = $1 ORDER BY created_at DESC",
          [id],
        ),
        pool.query(
          `SELECT reviewer, asset_id, decision, reason, decided_at FROM review_decisions
            WHERE campaign_id = $1 ORDER BY decided_at DESC`,
          [id],
        ),
      ]);
      return c.json({
        links: links.rows.map((r) => presentLink(r)),
        decisions: decisions.rows.map((d) => ({
          reviewer: d.reviewer as string,
          assetId: d.asset_id as string,
          decision: d.decision as string,
          reason: d.reason as string,
          decidedAt: (d.decided_at as Date).toISOString(),
        })),
      });
    });

    // Makes a link. The token is in this answer only: it cannot be read back later.
    app.post("/campaigns/:campaignId/links", async (c) => {
      if (!(await ownCampaign(c))) return fail(c, 404, "not_found", "no such gig");
      const token = randomBytes(32).toString("base64url");
      const r = await pool.query<LinkRow>(
        `INSERT INTO review_links (id, campaign_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + make_interval(days => $4))
         RETURNING id, created_at, expires_at, revoked_at`,
        [randomUUID(), c.req.param("campaignId"), hashToken(token), LINK_DAYS],
      );
      return c.json({ ...presentLink(r.rows[0]!), token }, 201);
    });

    // Turns a link off at once. Another band's link id is "not found".
    app.post("/links/:linkId/revoke", async (c) => {
      const r = await pool.query<LinkRow>(
        `UPDATE review_links l SET revoked_at = COALESCE(l.revoked_at, now())
           FROM campaigns k
          WHERE l.id = $1 AND k.id = l.campaign_id AND k.band_id = $2
      RETURNING l.id, l.created_at, l.expires_at, l.revoked_at`,
        [c.req.param("linkId"), c.get("band").id],
      );
      return r.rows[0] ? c.json(presentLink(r.rows[0])) : fail(c, 404, "not_found", "no such link");
    });
    return app as unknown as Hono;
  },
});

export default factory;
