import { describe, expect, it } from "vitest";
import { downloadUrl, loadExportSummary } from "../../src/export/api";

const reply = (status: number, body: unknown = {}) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("export calls", () => {
  it("builds a download address that follows the language", () => {
    expect(downloadUrl("abc", "it")).toBe("/api/exports/campaigns/abc/download?lang=it");
    expect(downloadUrl("a/b", "en")).toBe("/api/exports/campaigns/a%2Fb/download?lang=en");
  });
  it("returns the summary, or null on any failure", async () => {
    expect(await loadExportSummary("x", reply(200, { assets: 1 }))).toMatchObject({ assets: 1 });
    expect(await loadExportSummary("x", reply(404))).toBeNull();
    const down = (async () => {
      throw new Error("x");
    }) as unknown as typeof fetch;
    expect(await loadExportSummary("x", down)).toBeNull();
  });
});

import { fetchExport, filenameFrom } from "../../src/export/api";

describe("export download (BS-053)", () => {
  it("reads the suggested file name, with a safe fallback", () => {
    expect(filenameFrom('attachment; filename="band-venue-2099-05-01.zip"')).toBe(
      "band-venue-2099-05-01.zip",
    );
    expect(filenameFrom(null)).toBe("band-export.zip");
    expect(filenameFrom('attachment; filename="../x.zip"')).toBe("band-export.zip");
  });
  it("returns the file, and ok:false on a server error or a lost connection", async () => {
    const good = (async () =>
      new Response("zip", {
        headers: { "content-disposition": 'attachment; filename="a.zip"' },
      })) as unknown as typeof fetch;
    const r = await fetchExport("c1", "en", good);
    expect(r).toMatchObject({ ok: true, filename: "a.zip" });
    expect(await fetchExport("c1", "en", reply(500))).toEqual({ ok: false });
    const down = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await fetchExport("c1", "it", down)).toEqual({ ok: false });
  });
});
