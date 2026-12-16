/* eslint-disable -- throwaway spike code */
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { PDFDocument as PL, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "fs";
const inter = fs.readFileSync("/usr/share/fonts/opentype/inter/Inter-Regular.otf");
const lib = fs.readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"),
  libB = fs.readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf");
const interB = fs.readFileSync("/usr/share/fonts/opentype/inter/Inter-Bold.otf");
const fonts = [
  { name: "Inter", data: inter, weight: 400 },
  { name: "Inter", data: interB, weight: 700 },
];
export const gig = {
  band: "Perché Nò Più",
  title: "Città Sull’Onda — Live",
  date: "Sab 14 Febbraio · ore 21:30",
  venue: "Circolo degli Artisti, Roma",
  extra: "Ingresso €10 · più tardi: Fratelli Maré",
};
export async function makeArt(px) {
  // synthetic art: noisy gradient w/ shapes
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d2e"/><stop offset="1" stop-color="#1b1464"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${px * 0.6}" cy="${px * 0.4}" r="${px * 0.25}" fill="#ffd23f" opacity=".8"/>${Array.from({ length: 40 }, (_, i) => `<line x1="${(i * 97) % px}" y1="0" x2="${(i * 53) % px}" y2="${px}" stroke="#fff" stroke-width="${px / 400}" opacity=".25"/>`).join("")}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
function layout(w, h, artUri, scale = 1) {
  const s = (w / 1080) * scale;
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        width: w,
        height: h,
        position: "relative",
        fontFamily: "Inter",
        color: "#fff",
      },
      children: [
        {
          type: "img",
          props: {
            src: artUri,
            style: {
              position: "absolute",
              left: 0,
              top: 0,
              width: w,
              height: h,
              objectFit: "cover",
            },
          },
        },
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              position: "absolute",
              left: 0,
              top: 0,
              width: w,
              height: h,
              background: "linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.8) 100%)",
            },
          },
        },
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexDirection: "column",
              position: "absolute",
              left: 70 * s,
              bottom: 90 * s,
              right: 70 * s,
            },
            children: [
              {
                type: "div",
                props: {
                  style: { fontSize: 120 * s, fontWeight: 700, lineHeight: 1.05 },
                  children: gig.band,
                },
              },
              {
                type: "div",
                props: { style: { fontSize: 56 * s, marginTop: 20 * s }, children: gig.title },
              },
              {
                type: "div",
                props: {
                  style: { fontSize: 44 * s, marginTop: 30 * s, fontWeight: 700 },
                  children: gig.date,
                },
              },
              {
                type: "div",
                props: { style: { fontSize: 44 * s, marginTop: 8 * s }, children: gig.venue },
              },
              {
                type: "div",
                props: { style: { fontSize: 34 * s, marginTop: 8 * s }, children: gig.extra },
              },
            ],
          },
        },
      ],
    },
  };
}
export const svgOf = (w, h, art) =>
  satori(layout(w, h, "data:image/png;base64," + art.toString("base64")), {
    width: w,
    height: h,
    fonts,
  });
export async function png(w, h, art) {
  const svg = await svgOf(w, h, art);
  return new Resvg(svg, { fitTo: { mode: "width", value: w }, font: { loadSystemFonts: false } })
    .render()
    .asPng();
}
// print route A: satori SVG (text as vector paths) -> pdfkit
export async function pdfA(mmW, mmH, art) {
  const pt = (m) => (m / 25.4) * 72;
  const w = 1080,
    h = Math.round((1080 * mmH) / mmW);
  const svg = await svgOf(w, h, art);
  const d = new PDFDocument({ size: [pt(mmW), pt(mmH)], margin: 0 });
  const ch = [];
  d.on("data", (c) => ch.push(c));
  SVGtoPDF(d, svg, 0, 0, {
    width: pt(mmW),
    height: pt(mmH),
    preserveAspectRatio: "xMidYMid slice",
  });
  d.end();
  await new Promise((r) => d.on("end", r));
  return Buffer.concat(ch);
}
// print route B: pdf-lib, art as image + real embedded-font text
export async function pdfB(mmW, mmH, art) {
  const pt = (m) => (m / 25.4) * 72;
  const W = pt(mmW),
    H = pt(mmH);
  const doc = await PL.create();
  doc.registerFontkit(fontkit);
  const f = await doc.embedFont(lib, { subset: true }),
    fb = await doc.embedFont(libB, { subset: true });
  const p = doc.addPage([W, H]);
  const img = await doc.embedPng(art);
  const side = Math.max(W, H);
  p.drawImage(img, { x: (W - side) / 2, y: 0, width: side, height: side });
  const k = W / 1080;
  let y = 90 * k;
  const L = 70 * k;
  const t = (s, sz, fnt) => {
    y += 0;
    p.drawText(s, { x: L, y, size: sz * k, font: fnt, color: rgb(1, 1, 1) });
  };
  // bottom-up
  y = 90 * k;
  t(gig.extra, 34, f);
  y += 44 * k;
  t(gig.venue, 44, f);
  y += 52 * k;
  t(gig.date, 44, fb);
  y += 70 * k;
  t(gig.title, 56, f);
  y += 130 * k;
  t(gig.band, 120, fb);
  return Buffer.from(await doc.save());
}
