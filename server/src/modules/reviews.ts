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
import { recordEvent } from "./events.js";

export const LINK_DAYS = 30;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** A reviewer is told apart by first name, ignoring case and spacing: one answer each per asset. */
export const reviewerKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const cleanName = (v: unknown) => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  // eslint-disable-next-line no-control-regex
  return s.length >= 1 && s.length <= 40 && !/[\u0000-\u001f\u007f<>]/.test(s) ? s : null;
};
export const MAX_REASON = 140;
const cleanReason = (v: unknown) =>
  typeof v === "string"
    ? v
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f]+/g, " ")
        .trim()
        .slice(0, MAX_REASON)
    : "";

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
      const body = (await c.req.json().catch(() => null)) as {
        token?: unknown;
        reviewer?: unknown;
      } | null;
      const token = typeof body?.token === "string" ? body.token : "";
      const gone = () => fail(c, 410, "link_unavailable", "this link does not work");
      if (!TOKEN.test(token)) return gone();
      const r = await pool.query(
        `SELECT c.id AS campaign_id, c.venue, c.city, to_char(c.gig_date, 'YYYY-MM-DD') AS gig_date,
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
        | {
            campaign_id: string;
            venue: string;
            city: string;
            gig_date: string;
            gig_time: string;
            band: string;
          }
        | undefined;
      if (!g) return gone();
      const name = cleanName(body?.reviewer);
      const [assets, mine] = await Promise.all([
        pool.query(
          "SELECT id, kind, label FROM campaign_assets WHERE campaign_id = $1 ORDER BY created_at, id",
          [g.campaign_id],
        ),
        name
          ? pool.query(
              "SELECT asset_id, decision FROM review_decisions WHERE campaign_id = $1 AND reviewer_key = $2",
              [g.campaign_id, reviewerKey(name)],
            )
          : Promise.resolve({ rows: [] }),
      ]);
      return c.json({
        band: g.band,
        gig: { venue: g.venue, city: g.city, date: g.gig_date, time: g.gig_time },
        assets: assets.rows.map((a) => ({
          id: a.id as string,
          kind: a.kind as string,
          label: a.label as string,
        })),
        mine: Object.fromEntries(
          mine.rows.map((d) => [d.asset_id as string, d.decision as string]),
        ),
      });
    });

    // One answer on one asset. Same checks as /open: any dead link is the same 410. The newest
    // answer of a reviewer on an asset wins. It never blocks the driver (D-057).
    app.post("/decide", async (c) => {
      c.header("Cache-Control", "no-store");
      if (!byIp.reserve(ipOf(c, env.TRUST_PROXY === "1")))
        return fail(c, 429, "rate_limited", "too many requests, slow down");
      const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
      const token = typeof b?.token === "string" ? b.token : "";
      if (!TOKEN.test(token)) return fail(c, 410, "link_unavailable", "this link does not work");
      const name = cleanName(b?.reviewer);
      const decision = b?.decision;
      if (
        !name ||
        (decision !== "approve" && decision !== "veto") ||
        typeof b?.assetId !== "string"
      )
        return fail(c, 400, "invalid_argument", "name, assetId and decision are needed");
      const reason = decision === "veto" ? cleanReason(b?.reason) : "";
      const link = await pool.query(
        `SELECT l.id AS link_id, c.id AS campaign_id, c.band_id
           FROM review_links l
           JOIN campaigns c ON c.id = l.campaign_id
           JOIN bands bd ON bd.id = c.band_id
           JOIN users u ON u.id = bd.owner_id
          WHERE l.token_hash = $1 AND l.revoked_at IS NULL AND l.expires_at > now()
            AND u.disabled_at IS NULL`,
        [hashToken(token)],
      );
      const l = link.rows[0] as
        { link_id: string; campaign_id: string; band_id: string } | undefined;
      if (!l) return fail(c, 410, "link_unavailable", "this link does not work");
      const asset = await pool.query(
        "SELECT kind FROM campaign_assets WHERE id = $1 AND campaign_id = $2",
        [b.assetId, l.campaign_id],
      );
      if (!asset.rows[0]) return fail(c, 404, "not_found", "no such asset");
      const key = reviewerKey(name);
      // Read, save and event in one transaction under a lock per reviewer and asset, so a double
      // tap records one event.
      const db = await pool.connect();
      try {
        await db.query("BEGIN");
        await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          `${l.campaign_id}|${key}|${b.assetId}`,
        ]);
        const prev = await db.query(
          "SELECT decision FROM review_decisions WHERE campaign_id = $1 AND reviewer_key = $2 AND asset_id = $3",
          [l.campaign_id, key, b.assetId],
        );
        await db.query(
          `INSERT INTO review_decisions (id, campaign_id, link_id, reviewer, reviewer_key, asset_id, decision, reason)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (campaign_id, reviewer_key, asset_id)
           DO UPDATE SET link_id = EXCLUDED.link_id, reviewer = EXCLUDED.reviewer,
                         decision = EXCLUDED.decision, reason = EXCLUDED.reason, decided_at = now()`,
          [randomUUID(), l.campaign_id, l.link_id, name, key, b.assetId, decision, reason],
        );
        // Only a changed answer is an event. No name and no reason go in an event.
        if (prev.rows[0]?.decision !== decision)
          await recordEvent(db, {
            bandId: l.band_id,
            campaignId: l.campaign_id,
            kind: decision === "approve" ? "asset_approved" : "asset_vetoed",
            props: { assetId: b.assetId, assetKind: asset.rows[0].kind },
          });
        await db.query("COMMIT");
      } catch (err) {
        await db.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        db.release();
      }
      return c.json({ ok: true, decision });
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
          `SELECT d.reviewer, d.asset_id, a.label AS asset_label, d.decision, d.reason, d.decided_at
             FROM review_decisions d JOIN campaign_assets a ON a.id = d.asset_id
            WHERE d.campaign_id = $1 ORDER BY d.decided_at DESC`,
          [id],
        ),
      ]);
      return c.json({
        links: links.rows.map((r) => presentLink(r)),
        decisions: decisions.rows.map((d) => ({
          reviewer: d.reviewer as string,
          assetId: d.asset_id as string,
          assetLabel: d.asset_label as string,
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
