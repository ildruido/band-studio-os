// BS-017: the export folder. Never blocks (D-057), marks not-approved assets, marks AI files last.
import { crc32, deflateSync } from "node:zlib";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createInvite } from "../src/accounts.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db.js";
import {
  approvalOf,
  buildTexts,
  planFiles,
  slug,
  suggestSlot,
  summarize,
  type ExportAsset,
} from "../src/export/bundle.js";
import { makeZip, readZip } from "../src/export/zip.js";
import { checkMarks } from "../src/marking.js";
import { loadModules } from "../src/module-loader.js";
import { buildApp } from "../src/wire.js";

function png(w = 32, h = 24): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, "latin1");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3, 0x80);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n" +
    "trailer<</Size 4/Root 1 0 R>>\nstartxref\n170\n%%EOF\n",
);

const flag = (t: "trainedAlgorithmicMedia" | "compositeWithTrainedAlgorithmicMedia" | "none") => ({
  aiGenerated: t !== "none",
  aiSourceType: t,
  provider: t === "none" ? "" : "provider-x",
  madeOn: "2026-12-16",
});
const asset = (id: string, over: Partial<ExportAsset> = {}): ExportAsset => ({
  id,
  kind: "flyer",
  label: `Asset ${id}`,
  format: "feed",
  mime: "image/png",
  file: Buffer.from("x"),
  caption: "",
  flag: flag("compositeWithTrainedAlgorithmicMedia"),
  decisions: [],
  ...over,
});

describe("approval status (never blocks)", () => {
  it("is vetoed if anyone vetoed, approved if someone approved, else not reviewed", () => {
    expect(approvalOf([]).status).toBe("not_reviewed");
    expect(approvalOf([{ reviewer: "Ana", decision: "approve", reason: "" }]).status).toBe(
      "approved",
    );
    const mixed = approvalOf([
      { reviewer: "Ana", decision: "approve", reason: "" },
      { reviewer: "Bo", decision: "veto", reason: "too clean" },
    ]);
    expect(mixed.status).toBe("vetoed");
    expect(mixed.vetoes).toEqual([{ reviewer: "Bo", reason: "too clean" }]);
  });

  it("counts and asks for a warning only when something is not approved", () => {
    const ok = asset("a", { decisions: [{ reviewer: "Ana", decision: "approve", reason: "" }] });
    expect(summarize([ok]).needsWarning).toBe(false);
    const s = summarize([
      ok,
      asset("b"),
      asset("c", { decisions: [{ reviewer: "Bo", decision: "veto", reason: "" }] }),
    ]);
    expect(s).toMatchObject({ approved: 1, vetoed: 1, notReviewed: 1, needsWarning: true });
  });
});

describe("suggested schedule", () => {
  it("spreads posts before the gig and never suggests the past", () => {
    expect(suggestSlot("feed", 0, "2026-12-30", "2026-12-16")).toMatchObject({
      date: "2026-12-16",
    });
    expect(suggestSlot("feed", 1, "2026-12-30", "2026-12-16")).toMatchObject({
      date: "2026-12-28",
    });
    expect(suggestSlot("story", 0, "2026-12-30", "2026-12-16").date).toBe("2026-12-23");
    expect(suggestSlot("story", 9, "2026-12-30", "2026-12-16")).toMatchObject({
      date: "2026-12-30",
      note: "day_of",
    });
    // a gig tomorrow: everything is today
    expect(suggestSlot("a4", 0, "2026-12-17", "2026-12-16").date).toBe("2026-12-16");
  });
});

describe("files and texts", () => {
  const gig = {
    band: "Les Gris",
    venue: "Circolo Magnolia",
    city: "Milan",
    date: "2027-01-20",
    time: "21:30",
  };
  it("puts pictures in images/ and PDFs in print/, numbered, skipping assets with no file", () => {
    const plan = planFiles([
      asset("1"),
      asset("2", { format: "story" }),
      asset("3", { format: "a4", mime: "application/pdf" }),
      asset("4", { file: null }),
      asset("5", { format: "story" }),
    ]);
    expect(plan.map((p) => p.path)).toEqual([
      "images/01-feed.png",
      "images/02-story.png",
      "print/03-a4.pdf",
      "images/04-story-2.png",
    ]);
  });

  it("writes every asset into the description, marks not approved, and lists the AI flag", () => {
    const assets = [
      asset("1", {
        caption: "Loud night #magnolia",
        decisions: [{ reviewer: "Ana", decision: "approve", reason: "" }],
      }),
      asset("2", {
        format: "story",
        decisions: [{ reviewer: "Bo", decision: "veto", reason: "too clean" }],
      }),
      asset("3", { format: "photo", kind: "photo", flag: flag("none") }),
      asset("4", { file: null, format: "a3" }),
    ];
    const t = buildTexts(gig, assets, "en", "2027-01-01");
    expect(t.description).toContain("Approval: Approved by Ana");
    expect(t.description).toContain("Approval: NOT APPROVED: vetoed by Bo (too clean)");
    expect(t.description).toContain("Approval: NOT APPROVED: not reviewed yet");
    expect(t.description).toContain("Made with AI: yes");
    expect(t.description).toContain("Made with AI: no");
    expect(t.description).toContain("File: No file yet: not in this folder");
    expect(t.description).toContain(
      "images/01-feed.png: Made with AI (art: provider-x, composed by Band Studio OS)",
    );
    expect(t.description).not.toContain("images/03-photo.png: Made with AI");
    expect(t.captions).toContain("images/01-feed.png\nLoud night #magnolia");
    expect(t.schedule).toMatch(/2027-01-06 at 18:00 {2}images\/01-feed\.png/);
    expect(buildTexts(gig, assets, "it", "2027-01-01").description).toContain(
      "NON APPROVATO: non ancora visto",
    );
  });

  it("makes safe archive names", () => {
    expect(slug("Circolo Magnolia, Milano!")).toBe("circolo-magnolia-milano");
    expect(slug("../../etc")).toBe("etc");
    expect(slug("???")).toBe("gig");
  });
});

describe("zip", () => {
  it("round-trips bytes exactly, including UTF-8 names", () => {
    const entries = [
      { name: "a/è.txt", data: Buffer.from("ciao") },
      { name: "b.bin", data: png() },
    ];
    const back = readZip(makeZip(entries));
    expect(back.map((e) => e.name)).toEqual(["a/è.txt", "b.bin"]);
    expect(back[1]!.data.equals(entries[1]!.data)).toBe(true);
  });
});

const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";
const gigBody = {
  venue: "Circolo Magnolia",
  city: "Milan",
  date: new Date(Date.now() + 86_400_000 * 20).toISOString().slice(0, 10),
  time: "21:30",
  ticketUrl: "https://tickets.example/magnolia",
  ticketPrice: "",
  supportActs: [],
  message: "Our loudest night yet.",
};

describe.skipIf(!url)("export api", () => {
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
    (await (await call("/api/campaigns", json("POST", gigBody), cookie)).json()).id as string;
  const addAsset = (
    cid: string,
    id: string,
    o: { format: string; mime: string; file: Buffer | null; ai: string; caption?: string },
  ) =>
    pool.query(
      `INSERT INTO campaign_assets (id, campaign_id, kind, label, format, mime, file, caption, ai_source_type, ai_provider, made_on)
       VALUES ($1,$2,'flyer',$3,$4,$5,$6,$7,$8,$9,'2026-12-16')`,
      [
        id,
        cid,
        `Flyer ${id}`,
        o.format,
        o.mime,
        o.file,
        o.caption ?? "",
        o.ai,
        o.ai === "none" ? "" : "provider-x",
      ],
    );
  const decide = (cid: string, assetId: string, reviewer: string, decision: string, reason = "") =>
    pool.query(
      `INSERT INTO review_decisions (id, campaign_id, reviewer, reviewer_key, asset_id, decision, reason)
       VALUES (gen_random_uuid()::text,$1,$2,lower($2),$3,$4,$5)`,
      [cid, reviewer, assetId, decision, reason],
    );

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

  it("exports with no answers at all, marks AI files last, and leaves band photos alone", async () => {
    const a = await join("a@example.com");
    const cid = await gigFor(a);
    const photo = png(8, 8);
    await addAsset(cid, "f1", {
      format: "feed",
      mime: "image/png",
      file: png(),
      ai: "compositeWithTrainedAlgorithmicMedia",
      caption: "Loud night #magnolia",
    });
    await addAsset(cid, "p1", {
      format: "a4",
      mime: "application/pdf",
      file: PDF,
      ai: "compositeWithTrainedAlgorithmicMedia",
    });
    await addAsset(cid, "ph", { format: "photo", mime: "image/png", file: photo, ai: "none" });
    await addAsset(cid, "nofile", {
      format: "story",
      mime: "image/png",
      file: null,
      ai: "trainedAlgorithmicMedia",
    });

    const sum = await (await call(`/api/exports/campaigns/${cid}`, {}, a)).json();
    expect(sum).toMatchObject({ assets: 4, notReviewed: 3, needsWarning: true, shippable: 3 });

    const r = await call(`/api/exports/campaigns/${cid}/download`, {}, a);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/zip");
    expect(r.headers.get("content-disposition")).toMatch(
      /^attachment; filename="[a-z0-9-]+\.zip"$/,
    );
    const files = readZip(Buffer.from(await r.arrayBuffer()));
    const byName = new Map(files.map((f) => [f.name.replace(/^[^/]+\//, ""), f.data]));
    expect([...byName.keys()].sort()).toEqual([
      "captions.txt",
      "description.txt",
      "images/01-feed.png",
      "images/03-photo.png",
      "print/02-a4.pdf",
      "schedule.txt",
    ]);
    // The AI image carries both marks; the photo is byte-identical to what was stored.
    const feed = byName.get("images/01-feed.png")!;
    expect(
      await checkMarks(feed, "image/png", "compositeWithTrainedAlgorithmicMedia"),
    ).toMatchObject({ xmp: true, c2pa: true });
    expect(
      (
        await checkMarks(
          byName.get("print/02-a4.pdf")!,
          "application/pdf",
          "compositeWithTrainedAlgorithmicMedia",
        )
      ).c2pa,
    ).toBe(true);
    expect(byName.get("images/03-photo.png")!.equals(photo)).toBe(true);
    const desc = byName.get("description.txt")!.toString("utf8");
    expect(desc).toContain("NOT APPROVED: not reviewed yet");
    expect(desc).toContain("images/01-feed.png: Made with AI");
    expect(byName.get("captions.txt")!.toString()).toContain("Loud night #magnolia");

    const ev = await pool.query(
      "SELECT props FROM events WHERE campaign_id = $1 AND kind = 'campaign_exported'",
      [cid],
    );
    expect(ev.rows[0].props).toEqual({ assets: 3, vetoed: 0, unreviewed: 3 });
  });

  it("still exports a vetoed asset, marked as not approved with who and why", async () => {
    const a = await join("b@example.com");
    const cid = await gigFor(a);
    await addAsset(cid, "g1", {
      format: "feed",
      mime: "image/png",
      file: png(),
      ai: "trainedAlgorithmicMedia",
    });
    await addAsset(cid, "g2", {
      format: "story",
      mime: "image/png",
      file: png(),
      ai: "trainedAlgorithmicMedia",
    });
    await decide(cid, "g1", "Ana", "approve");
    await decide(cid, "g2", "Bo", "veto", "too clean");
    const sum = await (await call(`/api/exports/campaigns/${cid}`, {}, a)).json();
    expect(sum).toMatchObject({ approved: 1, vetoed: 1, notReviewed: 0, needsWarning: true });
    const r = await call(`/api/exports/campaigns/${cid}/download?lang=it`, {}, a);
    expect(r.status).toBe(200);
    const desc = readZip(Buffer.from(await r.arrayBuffer()))
      .find((f) => f.name.endsWith("description.txt"))!
      .data.toString();
    expect(desc).toContain("Approvazione: Approvato da Ana");
    expect(desc).toContain("NON APPROVATO: bocciato da Bo (too clean)");
  });

  it("builds two parallel downloads one after the other, both complete", async () => {
    const a = await join("par@example.com");
    const cid = await gigFor(a);
    await addAsset(cid, "q1", {
      format: "feed",
      mime: "image/png",
      file: png(),
      ai: "trainedAlgorithmicMedia",
    });
    const [x, y] = await Promise.all([
      call(`/api/exports/campaigns/${cid}/download`, {}, a),
      call(`/api/exports/campaigns/${cid}/download`, {}, a),
    ]);
    for (const r of [x, y]) {
      expect(r.status).toBe(200);
      expect(readZip(Buffer.from(await r.arrayBuffer())).length).toBe(4);
    }
  });

  it("shows no warning when everything is approved", async () => {
    const a = await join("c@example.com");
    const cid = await gigFor(a);
    await addAsset(cid, "h1", {
      format: "feed",
      mime: "image/png",
      file: png(),
      ai: "trainedAlgorithmicMedia",
    });
    await decide(cid, "h1", "Ana", "approve");
    const sum = await (await call(`/api/exports/campaigns/${cid}`, {}, a)).json();
    expect(sum.needsWarning).toBe(false);
  });

  it("says plainly when there is nothing to export, and keeps bands apart", async () => {
    const a = await join("d@example.com");
    const other = await join("e@example.com");
    const cid = await gigFor(a);
    expect((await call(`/api/exports/campaigns/${cid}/download`, {}, a)).status).toBe(409);
    await addAsset(cid, "i1", { format: "feed", mime: "image/png", file: png(), ai: "none" });
    expect((await call(`/api/exports/campaigns/${cid}`, {}, other)).status).toBe(404);
    expect((await call(`/api/exports/campaigns/${cid}/download`, {}, other)).status).toBe(404);
    expect((await call(`/api/exports/campaigns/${cid}`)).status).toBe(401);
    // a photo-only export needs no certificate
    expect((await call(`/api/exports/campaigns/${cid}/download`, {}, a)).status).toBe(200);
  });

  it("fails closed in production with no certificate: AI files never leave unmarked", async () => {
    const { buildBundle } = await import("../src/export/worker.js");
    const job = {
      kind: "export-bundle" as const,
      folder: "x",
      files: [
        {
          path: "a.png",
          mime: "image/png" as const,
          data: png(),
          flag: flag("trainedAlgorithmicMedia"),
        },
      ],
      texts: [],
    };
    await expect(buildBundle(job, { NODE_ENV: "production" })).rejects.toThrow(/certificate/);
  });
});
