import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ArtError,
  canRender,
  fixtureArt,
  layoutFlyer,
  renderFlyerPack,
  renderFlyerPackInWorker,
  wrap,
  type Format,
  type GigText,
} from "../src/flyer/index.js";
import { textWidth } from "../src/flyer/fonts.js";

const FORMATS: Format[] = ["feed", "story", "a4", "a3"];
const normal: GigText = {
  band: "Perché Nò Più",
  title: "Città Sull’Onda — Live",
  date: "Sab 14 Febbraio · ore 21:30",
  venue: "Circolo degli Artisti, Roma",
  extra: "Ingresso €10 · più tardi: Fratelli Maré",
};
const long: GigText = {
  band: "Le Sorelle Marinetti e la Grande Orchestra Pneumatica dei Fratelli Maré di Città Vecchia",
  title: "Il tour dell’estate più lunga che si ricordi nella storia del rock italiano",
  date: "Sabato 14 Febbraio 2026 · porte ore 20:30 · inizio ore 21:30",
  venue: "Circolo degli Artisti Associazione Culturale Roma Capitale Quartiere Pigneto",
  extra: "Ingresso €10 con tessera ARCI · ospiti: Fratelli Maré, Pneumatica, e molti altri",
};
const oneWord: GigText = {
  band: "Supercalifragilistichespiralidosissimoelerockdelleperiferie",
  venue: "Bar",
};

describe("flyer layout", () => {
  for (const [name, gig] of Object.entries({ normal, long, oneWord })) {
    for (const format of FORMATS) {
      it(`keeps every line inside the page: ${name}, ${format}`, () => {
        const l = layoutFlyer(gig, format);
        expect(l.lines.length).toBeGreaterThan(0);
        for (const line of l.lines) {
          expect(line.x).toBeGreaterThan(0);
          expect(line.x + textWidth(line.text, line.size, line.weight)).toBeLessThanOrEqual(
            l.width - line.x,
          );
          expect(line.y).toBeGreaterThanOrEqual(0);
          expect(line.y + line.size * 1.08).toBeLessThanOrEqual(l.height);
        }
      });
    }
  }

  it("shrinks a very long band name instead of overflowing", () => {
    const short = layoutFlyer(normal, "feed").lines[0]!;
    const big = layoutFlyer(long, "feed").lines[0]!;
    expect(big.size).toBeLessThan(short.size);
    expect(
      layoutFlyer(long, "feed").lines.filter((l) => l.size === big.size).length,
    ).toBeGreaterThan(1);
  });

  it("cuts a single word that is wider than the page", () => {
    expect(wrap("Supercalifragilistichespiralidosissimo", 100, 700, 500).length).toBeGreaterThan(1);
  });

  it("ends a text that cannot fit even at the smallest size with an ellipsis", () => {
    const l = layoutFlyer({ band: "Parola ".repeat(200) }, "feed");
    expect(l.lines.at(-1)!.text.endsWith("…")).toBe(true);
  });

  it("uses proportions: the same text has the same sizes on feed and story", () => {
    const feed = layoutFlyer(normal, "feed").lines.map((l) => l.size);
    const story = layoutFlyer(normal, "story").lines.map((l) => l.size);
    const a4 = layoutFlyer(normal, "a4").lines.map((l) => l.size);
    expect(story).toEqual(feed);
    expect(a4).toEqual(feed);
  });

  it("skips empty optional fields", () => {
    expect(layoutFlyer({ band: "Solo", venue: " " }, "feed").lines).toHaveLength(1);
  });
});

describe("flyer fonts", () => {
  it("renders Italian accents, the euro sign and the typographic apostrophe", () => {
    expect(canRender("àèéìòù ÀÈÉÌÒÙ € ’ — ·")).toBe(true);
    expect(canRender("àèé€’", 700)).toBe(true);
  });

  it("bundles TrueType fonts", () => {
    for (const f of ["LiberationSans-Regular.ttf", "LiberationSans-Bold.ttf"]) {
      const head = fs.readFileSync(new URL(`../assets/fonts/${f}`, import.meta.url)).subarray(0, 4);
      expect([...head]).toEqual([0, 1, 0, 0]); // 0x00010000 = TrueType outlines, not CFF
    }
  });
});

function pngSize(b: Buffer) {
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
function mediaBox(b: Buffer) {
  const m = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(b.toString("latin1"));
  expect(m).not.toBeNull();
  return [Number(m![1]), Number(m![2])];
}

describe("flyer pack", () => {
  it("makes feed, story, A4 and A3 from one gig", async () => {
    const files = await renderFlyerPack(long, fixtureArt(1024));
    expect(pngSize(files.feed)).toEqual([1080, 1350]);
    expect(pngSize(files.story)).toEqual([1080, 1920]);
    for (const [k, w, h] of [
      ["a4", 595.28, 841.89],
      ["a3", 841.89, 1190.55],
    ] as const) {
      const pdf = files[k];
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      const [bw, bh] = mediaBox(pdf);
      expect(bw).toBeCloseTo(w, 1);
      expect(bh).toBeCloseTo(h, 1);
    }
  }, 30_000);

  it("renders the same pack off the main thread", async () => {
    const files = await renderFlyerPackInWorker(normal, fixtureArt(1024));
    expect(pngSize(files.feed)).toEqual([1080, 1350]);
    expect(files.a3.subarray(0, 5).toString()).toBe("%PDF-");
  }, 30_000);

  it("refuses art that is not PNG or JPEG instead of printing a blank flyer", async () => {
    const webp = Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8 "), Buffer.alloc(32)]);
    await expect(renderFlyerPack(normal, webp)).rejects.toBeInstanceOf(ArtError);
    await expect(renderFlyerPack(normal, Buffer.alloc(0))).rejects.toBeInstanceOf(ArtError);
  });

  it("drops emoji and control characters rather than printing empty boxes", () => {
    const l = layoutFlyer({ band: "🔥 Fuoco\u0000 🎸 Live" }, "feed");
    expect(l.lines.map((x) => x.text).join(" ")).toBe("Fuoco Live");
  });
});
