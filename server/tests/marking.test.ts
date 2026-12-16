// BS-020: exported AI images carry the XMP/IPTC mark and a signed C2PA mark, and the description lists them.
import { deflateSync, crc32 } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import {
  aiFlagFor,
  checkMarks,
  descriptionBlock,
  descriptionLine,
  loadSigner,
  markFile,
  type Signer,
} from "../src/marking.js";

function png(w = 64, h = 48): Buffer {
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
  ihdr[9] = 2; // 8-bit RGB
  const row = Buffer.alloc(1 + w * 3, 0x80);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A 16x16 JPEG.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDz+iiiuM+kP//Z",
  "base64",
);

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n" +
    "trailer<</Size 4/Root 1 0 R>>\nstartxref\n170\n%%EOF\n",
);

describe("AI content marking on export", () => {
  let signer: Signer;
  beforeAll(async () => {
    signer = await loadSigner({ NODE_ENV: "test" });
  });

  it("marks art as trainedAlgorithmicMedia in both XMP and a signed C2PA manifest", async () => {
    const flag = aiFlagFor("art", "provider-x", new Date("2026-12-16T10:00:00Z"));
    const out = await markFile(png(), "image/png", flag, signer);
    const c = await checkMarks(out, "image/png", "trainedAlgorithmicMedia");
    expect(c).toMatchObject({ xmp: true, c2pa: true, c2paState: "Valid" });
  });

  it("marks a composed poster (PNG and JPEG) as compositeWithTrainedAlgorithmicMedia", async () => {
    const flag = aiFlagFor("composed", "provider-x");
    for (const [file, mime] of [
      [png(), "image/png"],
      [JPEG, "image/jpeg"],
    ] as const) {
      const out = await markFile(file, mime, flag, signer);
      const c = await checkMarks(out, mime, "compositeWithTrainedAlgorithmicMedia");
      expect(c, mime).toMatchObject({ xmp: true, c2pa: true, c2paState: "Valid" });
    }
  });

  it("signs a PDF with C2PA", async () => {
    const out = await markFile(PDF, "application/pdf", aiFlagFor("composed", "p"), signer);
    const c = await checkMarks(out, "application/pdf", "compositeWithTrainedAlgorithmicMedia");
    expect(c.c2pa).toBe(true);
  });

  it("detects a changed byte after signing (marking must be the last step)", async () => {
    const out = await markFile(png(), "image/png", aiFlagFor("art", "p"), signer);
    const bad = Buffer.from(out);
    bad[bad.length - 40] = (bad[bad.length - 40] ?? 0) ^ 0xff; // inside the signed data
    const c = await checkMarks(bad, "image/png", "trainedAlgorithmicMedia");
    expect(c.c2paState === "Valid" || c.c2paState === "Trusted").toBe(false);
  });

  it("refuses a flag that contradicts itself", async () => {
    const bad = { ...aiFlagFor("art", "p"), aiGenerated: false };
    await expect(markFile(png(), "image/png", bad, signer)).rejects.toThrow(/inconsistent/);
    expect(() => descriptionLine("a.png", bad)).toThrow(/inconsistent/);
  });

  it("puts the JPEG XMP segment after the JFIF header", async () => {
    const out = await markFile(JPEG, "image/jpeg", aiFlagFor("art", "p"), signer);
    expect(out.subarray(2, 4).toString("hex")).toBe("ffe0");
  });

  it("leaves a band photo with no AI step untouched", async () => {
    const photo = png();
    const out = await markFile(photo, "image/png", aiFlagFor("band_photo", "x"), signer);
    expect(out.equals(photo)).toBe(true);
    expect(aiFlagFor("band_photo", "x")).toMatchObject({
      aiGenerated: false,
      aiSourceType: "none",
      provider: "",
    });
  });

  it("refuses to run in production without a signing certificate (fail closed)", async () => {
    await expect(loadSigner({ NODE_ENV: "production" })).rejects.toThrow(/certificate/);
  });

  it("lists the flag in the export description, in English and Italian", () => {
    const art = aiFlagFor("composed", "provider-x", new Date("2026-12-16T10:00:00Z"));
    expect(descriptionLine("poster-a4.pdf", art)).toBe(
      "poster-a4.pdf: Made with AI (art: provider-x, composed by Band Studio OS), 16 Dec 2026",
    );
    expect(descriptionLine("poster-a4.pdf", art, "it")).toContain("Creato con l'IA");
    const block = descriptionBlock(
      [
        { fileName: "poster-a4.pdf", flag: art },
        { fileName: "band.jpg", flag: aiFlagFor("band_photo", "") },
      ],
      "en",
    );
    expect(block).toContain("poster-a4.pdf: Made with AI");
    expect(block).not.toContain("band.jpg");
    expect(block).toContain("If this shows a realistic person or event, say so when you post.");
    expect(descriptionBlock([{ fileName: "band.jpg", flag: aiFlagFor("band_photo", "") }])).toBe(
      "",
    );
  });
});

describe("export description words live in the i18n files (BS-050)", () => {
  it("has the same keys and {holes} in English and Italian", async () => {
    const { keysOf, tx } = await import("../src/i18n/index.js");
    expect(keysOf("it").sort()).toEqual(keysOf("en").sort());
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of keysOf("en") as Parameters<typeof tx>[1][])
      expect(holes(tx("it", k))).toEqual(holes(tx("en", k)));
  });
});
