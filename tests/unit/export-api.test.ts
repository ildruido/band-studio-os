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
