/* eslint-disable -- throwaway spike code */
import { makeArt, png, pdfA } from "./compose.mjs";
const mb = () => Math.round(process.memoryUsage().rss / 1048576);
console.log("after imports", mb());
const art = await makeArt(+process.argv[2]);
console.log("art", mb());
await png(1080, 1350, art);
console.log("feed", mb());
await png(1080, 1920, art);
console.log("story", mb());
await pdfA(297, 420, art);
console.log("A3", mb());
for (let i = 0; i < 8; i++) {
  await png(1080, 1920, art);
  await pdfA(297, 420, art);
}
console.log("after 16 more", mb(), "max", Math.round(process.resourceUsage().maxRSS / 1024));
