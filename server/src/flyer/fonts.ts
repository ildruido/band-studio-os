// Bundled TrueType fonts (Liberation Sans, SIL OFL 1.1, see assets/fonts/LICENSE-Liberation.txt).
// They ship with the app so the output never depends on fonts installed on the host.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

function findFontDir(): string {
  // src/flyer (dev, tests) and dist/src/flyer (build) sit at different depths, so look upwards.
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, "assets", "fonts");
    if (fs.existsSync(candidate)) return candidate;
    dir = path.dirname(dir);
  }
  throw new Error("flyer fonts not found (assets/fonts)");
}

export type FlyerFont = { name: string; data: Buffer; weight: 400 | 700; style: "normal" };

let cache: { fonts: FlyerFont[]; regular: fontkit.Font; bold: fontkit.Font } | null = null;

export function loadFonts() {
  if (cache) return cache;
  const dir = findFontDir();
  const regular = fs.readFileSync(path.join(dir, "LiberationSans-Regular.ttf"));
  const bold = fs.readFileSync(path.join(dir, "LiberationSans-Bold.ttf"));
  cache = {
    fonts: [
      { name: "Liberation Sans", data: regular, weight: 400, style: "normal" },
      { name: "Liberation Sans", data: bold, weight: 700, style: "normal" },
    ],
    regular: fontkit.create(regular) as fontkit.Font,
    bold: fontkit.create(bold) as fontkit.Font,
  };
  return cache;
}

/** Width of `text` at `size` px, measured with the real font (kerning included). */
export function textWidth(text: string, size: number, weight: 400 | 700): number {
  const f = loadFonts();
  const font = weight === 700 ? f.bold : f.regular;
  return (font.layout(text).advanceWidth / font.unitsPerEm) * size;
}

/** True when the bundled font has a glyph for every character of `text`. */
export function canRender(text: string, weight: 400 | 700 = 400): boolean {
  const f = loadFonts();
  const font = weight === 700 ? f.bold : f.regular;
  return [...text].every((ch) => font.hasGlyphForCodePoint(ch.codePointAt(0)!));
}
