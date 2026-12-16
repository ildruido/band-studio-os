// Turns a gig's text and a piece of art into the pack's flyer files: feed and story PNGs, and
// vector A4 and A3 PDFs (Satori SVG into pdfkit, D-060). Pure functions, no I/O besides fonts.
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { loadFonts } from "./fonts.js";
import { layoutFlyer, PAGE_MM, type Format, type GigText, type Layout } from "./layout.js";

const FAMILY = "Liberation Sans";

export class ArtError extends Error {}

/** Only PNG and JPEG: the renderers cannot read anything else (WebP would vanish silently). */
function sniffMime(art: Buffer): string {
  if (art.length > 8 && art.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
    return "image/png";
  if (art.length > 3 && art[0] === 0xff && art[1] === 0xd8 && art[2] === 0xff) return "image/jpeg";
  throw new ArtError("flyer art must be a PNG or JPEG image");
}

type Layers = "all" | "art" | "text";

const abs = { position: "absolute", display: "flex" } as const;

function element(layout: Layout, art: Buffer, layers: Layers) {
  const { width, height } = layout;
  const mime = layers === "text" ? "" : sniffMime(art);
  const artNode = () => ({
    type: "img",
    props: {
      src: `data:${mime};base64,${art.toString("base64")}`,
      style: { ...abs, left: 0, top: 0, width, height, objectFit: "cover" },
    },
  });
  // Darkens the lower part so the text stays readable on any art (PNG route; the PDF route draws
  // the same shade natively, because SVG gradients with transparency print badly).
  const shadeNode = {
    type: "div",
    props: {
      style: {
        ...abs,
        left: 0,
        top: 0,
        width,
        height,
        background: `linear-gradient(180deg, rgba(0,0,0,0) ${shadeStart(layout)}%, rgba(0,0,0,${SHADE}) 100%)`,
      },
    },
  };
  const textNodes = layout.lines.map((l) => ({
    type: "div",
    props: {
      style: {
        ...abs,
        left: l.x,
        top: l.y,
        fontSize: l.size,
        fontWeight: l.weight,
        lineHeight: 1.08,
        color: "#fff",
        whiteSpace: "nowrap",
      },
      children: l.text,
    },
  }));
  const children =
    layers === "art"
      ? [artNode()]
      : layers === "text"
        ? textNodes
        : [artNode(), shadeNode, ...textNodes];
  return {
    type: "div",
    props: { style: { ...abs, left: 0, top: 0, width, height, fontFamily: FAMILY }, children },
  };
}

const SHADE = 0.82;

/** Where (in % of page height) the darkening starts: a quarter page-width above the text block. */
function shadeStart(layout: Layout): number {
  const y = layout.blockTop - layout.width * 0.25;
  return Math.max(0, Math.round((y / layout.height) * 1000) / 10);
}

/** The flyer as SVG (text is turned into outlines, so no font is needed to view it). */
export async function flyerSvg(
  gig: GigText,
  art: Buffer,
  format: Format,
  layers: Layers = "all",
): Promise<string> {
  const layout = layoutFlyer(gig, format);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return satori(element(layout, art, layers) as any, {
    width: layout.width,
    height: layout.height,
    fonts: loadFonts().fonts,
  });
}

export async function flyerPng(
  gig: GigText,
  art: Buffer,
  format: "feed" | "story",
): Promise<Buffer> {
  const svg = await flyerSvg(gig, art, format);
  const { width } = layoutFlyer(gig, format);
  return new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
}

export async function flyerPdf(gig: GigText, art: Buffer, format: "a4" | "a3"): Promise<Buffer> {
  const layout = layoutFlyer(gig, format);
  const [artSvg, textSvg] = await Promise.all([
    flyerSvg(gig, art, format, "art"),
    flyerSvg(gig, art, format, "text"),
  ]);
  const pt = (mm: number) => (mm / 25.4) * 72;
  const [mmW, mmH] = PAGE_MM[format];
  const [W, H] = [pt(mmW), pt(mmH)];
  const doc = new PDFDocument({ size: [W, H], margin: 0 });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve) => doc.on("end", () => resolve()));
  const place = { width: W, height: H, preserveAspectRatio: "xMidYMid slice" };
  SVGtoPDF(doc, artSvg, 0, 0, place);
  const top = (shadeStart(layout) / 100) * H;
  const shade = doc.linearGradient(0, top, 0, H);
  shade.stop(0, "black", 0).stop(1, "black", SHADE);
  doc.rect(0, top, W, H - top).fill(shade);
  SVGtoPDF(doc, textSvg, 0, 0, place);
  doc.end();
  await done;
  return Buffer.concat(chunks);
}

export type FlyerFiles = {
  feed: Buffer;
  story: Buffer;
  a4: Buffer;
  a3: Buffer;
};

/** All four files for one gig, from one layout. */
export async function renderFlyerPack(gig: GigText, art: Buffer): Promise<FlyerFiles> {
  // One after another: peak memory matters more than speed on a small instance (D-060).
  const feed = await flyerPng(gig, art, "feed");
  const story = await flyerPng(gig, art, "story");
  const a4 = await flyerPdf(gig, art, "a4");
  const a3 = await flyerPdf(gig, art, "a3");
  return { feed, story, a4, a3 };
}

/** Stand-in art for tests and for work before the image provider is chosen (D-060). */
export function fixtureArt(size = 2048): Buffer {
  const lines = Array.from(
    { length: 40 },
    (_, i) =>
      `<line x1="${(i * 97) % size}" y1="0" x2="${(i * 53) % size}" y2="${size}" stroke="#fff" stroke-width="${size / 400}" opacity=".25"/>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d2e"/><stop offset="1" stop-color="#1b1464"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${size * 0.6}" cy="${size * 0.4}" r="${size * 0.25}" fill="#ffd23f" opacity=".8"/>${lines}</svg>`;
  return new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
}
