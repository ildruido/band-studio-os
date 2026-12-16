/* eslint-disable -- throwaway spike code */
import { makeArt, png, pdfA, pdfB } from "./compose.mjs";
import fs from "fs";
const px = +process.argv[2] || 2048;
const art = await makeArt(px);
const t = async (n, f) => {
  const a = performance.now();
  const r = await f();
  console.log(n, Math.round(performance.now() - a) + "ms", r.length + "B");
  return r;
};
fs.writeFileSync("out/feed.png", await t("feed 1080x1350", () => png(1080, 1350, art)));
fs.writeFileSync("out/story.png", await t("story 1080x1920", () => png(1080, 1920, art)));
fs.writeFileSync("out/A4_A.pdf", await t("A4 route A", () => pdfA(210, 297, art)));
fs.writeFileSync("out/A3_A.pdf", await t("A3 route A", () => pdfA(297, 420, art)));
fs.writeFileSync("out/A4_B.pdf", await t("A4 route B", () => pdfB(210, 297, art)));
fs.writeFileSync("out/A3_B.pdf", await t("A3 route B", () => pdfB(297, 420, art)));
console.log("maxRSS MB", Math.round(process.resourceUsage().maxRSS / 1024));
