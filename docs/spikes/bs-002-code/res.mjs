/* eslint-disable -- throwaway spike code */
import { makeArt, pdfA } from "./compose.mjs";
import fs from "fs";
for (const px of [1024, 1536, 2048]) {
  const a = await makeArt(px);
  fs.writeFileSync(`out/r${px}.pdf`, await pdfA(297, 420, a));
}
