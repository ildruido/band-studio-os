// BS-017: export a ready-to-post folder (a zip) for one gig. The driver can always export, whatever
// bandmates answered (D-057): assets that are vetoed or not yet reviewed are marked "not approved"
// in the description file, and the page warns first. The bundle is the first connector (D-009).
import { Hono, type Context } from "hono";
import type pg from "pg";
import {
  buildTexts,
  flagOf,
  planFiles,
  slug,
  summarize,
  approvalOf,
  type Decision,
  type ExportAsset,
  type ExportGig,
  type Lang,
} from "../export/bundle.js";
import { buildBundleInWorker } from "../export/worker.js";
import type { AiSourceType } from "../marking.js";
import type { ModuleFactory, ResolveUser } from "../module-loader.js";
import { bandForUser, type Band } from "./bands.js";
import { recordEvent } from "./events.js";

const fail = (c: Context, status: 400 | 401 | 404 | 409 | 500, code: string, message: string) =>
  c.json({ error: { code, message } }, status);

interface GigRow {
  band: string;
  venue: string;
  city: string;
  gig_date: string;
  gig_time: string;
}

async function loadGig(
  pool: pg.Pool,
  bandId: string,
  campaignId: string,
): Promise<ExportGig | null> {
  const r = await pool.query(
    `SELECT b.name AS band, c.venue, c.city, to_char(c.gig_date, 'YYYY-MM-DD') AS gig_date,
            to_char(c.gig_time, 'HH24:MI') AS gig_time
       FROM campaigns c JOIN bands b ON b.id = c.band_id
      WHERE c.id = $1 AND c.band_id = $2`,
    [campaignId, bandId],
  );
  const g = r.rows[0] as GigRow | undefined;
  return g
    ? { band: g.band, venue: g.venue, city: g.city, date: g.gig_date, time: g.gig_time }
    : null;
}

export async function loadAssets(
  pool: pg.Pool,
  campaignId: string,
  withFiles: boolean,
  today: string,
): Promise<ExportAsset[]> {
  const [assets, decisions] = await Promise.all([
    pool.query(
      `SELECT id, kind, label, format, mime, caption, ai_source_type, ai_provider,
              to_char(made_on, 'YYYY-MM-DD') AS made_on,
              ${withFiles ? "file" : "(file IS NOT NULL) AS has_file"}
         FROM campaign_assets WHERE campaign_id = $1 ORDER BY created_at, id`,
      [campaignId],
    ),
    pool.query(
      "SELECT asset_id, reviewer, decision, reason FROM review_decisions WHERE campaign_id = $1 ORDER BY decided_at",
      [campaignId],
    ),
  ]);
  const byAsset = new Map<string, Decision[]>();
  for (const d of decisions.rows) {
    const list = byAsset.get(d.asset_id as string) ?? [];
    list.push({
      reviewer: d.reviewer as string,
      decision: d.decision as "approve" | "veto",
      reason: d.reason as string,
    });
    byAsset.set(d.asset_id as string, list);
  }
  return assets.rows.map((a) => ({
    id: a.id as string,
    kind: a.kind as string,
    label: a.label as string,
    format: a.format as string,
    mime: a.mime as ExportAsset["mime"],
    // Without the bytes, a one-byte stand-in still tells the summary "there is a file".
    file: withFiles ? ((a.file as Buffer | null) ?? null) : a.has_file ? Buffer.alloc(0) : null,
    caption: a.caption as string,
    flag: flagOf(
      a.ai_source_type as AiSourceType,
      a.ai_provider as string,
      a.made_on as string | null,
      today,
    ),
    decisions: byAsset.get(a.id as string) ?? [],
  }));
}

/** One export at a time per process: signing and zipping hold whole files in memory (BS-033). */
let queue: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(job: () => Promise<T>): Promise<T> => {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
};

const factory: ModuleFactory = ({ pool }) => ({
  name: "exports",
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
      c.header("Cache-Control", "no-store");
      await next();
    });

    // What the page shows before exporting: each asset's approval and the counts for the warning.
    app.get("/campaigns/:campaignId", async (c) => {
      const id = c.req.param("campaignId");
      const gig = await loadGig(pool, c.var.band.id, id);
      if (!gig) return fail(c, 404, "not_found", "no such gig");
      const assets = await loadAssets(pool, id, false, new Date().toISOString().slice(0, 10));
      return c.json({
        ...summarize(assets),
        items: assets.map((a) => {
          const ap = approvalOf(a.decisions);
          return {
            id: a.id,
            label: a.label,
            kind: a.kind,
            format: a.format,
            hasFile: a.file !== null,
            status: ap.status,
            approvedBy: ap.approvedBy,
            vetoes: ap.vetoes,
          };
        }),
      });
    });

    // The folder itself. Always works (D-057): only "no file to ship" stops it.
    app.get("/campaigns/:campaignId/download", async (c) => {
      const id = c.req.param("campaignId");
      const lang: Lang = c.req.query("lang") === "it" ? "it" : "en";
      const gig = await loadGig(pool, c.var.band.id, id);
      if (!gig) return fail(c, 404, "not_found", "no such gig");
      const today = new Date().toISOString().slice(0, 10);
      const folder = `${slug(gig.band || "band")}-${slug(gig.venue)}-${gig.date}`;
      let built: { zip: Buffer; shipped: number; vetoed: number; unreviewed: number } | null;
      try {
        // Load, plan and build all inside the queue, so a second tap waits before it reads any
        // file into memory (BS-033: the instance is small).
        built = await oneAtATime(async () => {
          const assets = await loadAssets(pool, id, true, today);
          const plan = planFiles(assets);
          if (!plan.length) return null;
          const texts = buildTexts(gig, assets, lang, today);
          const s = summarize(assets);
          const zip = await buildBundleInWorker({
            kind: "export-bundle",
            folder,
            files: plan.map(({ asset, path }) => ({
              path,
              mime: asset.mime,
              data: asset.file!,
              flag: asset.flag,
            })),
            texts: [
              { path: "captions.txt", text: texts.captions },
              { path: "schedule.txt", text: texts.schedule },
              { path: "description.txt", text: texts.description },
            ],
          });
          return { zip, shipped: plan.length, vetoed: s.vetoed, unreviewed: s.notReviewed };
        });
      } catch (err) {
        console.error("export failed", String(err));
        return fail(c, 500, "export_failed", "the export could not be made, try again");
      }
      if (!built) return fail(c, 409, "nothing_to_export", "this gig has no files to export yet");
      const { zip } = built;
      await recordEvent(pool, {
        bandId: c.var.band.id,
        campaignId: id,
        kind: "campaign_exported",
        props: { assets: built.shipped, vetoed: built.vetoed, unreviewed: built.unreviewed },
      });
      return new Response(new Uint8Array(zip.buffer as ArrayBuffer, zip.byteOffset, zip.length), {
        headers: {
          "content-type": "application/zip",
          "content-length": String(zip.length),
          "content-disposition": `attachment; filename="${folder}.zip"`,
          "cache-control": "no-store",
        },
      });
    });
    return app as unknown as Hono;
  },
});

export default factory;
