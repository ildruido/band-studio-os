// The one flyer layout. Every size is a fraction of the page width, never a pixel count, so the
// same layout makes the feed post, the 9:16 story and the A4 and A3 print files (D-060).
import { canRender, textWidth } from "./fonts.js";

export type Format = "feed" | "story" | "a4" | "a3";
export type GigText = {
  band: string;
  title?: string;
  date?: string;
  venue?: string;
  extra?: string;
};

/** Page shape as width : height. The render width is fixed; print files are scaled by the PDF. */
export const RENDER_WIDTH = 1080;
const ASPECT: Record<Format, number> = {
  feed: 1350 / 1080,
  story: 1920 / 1080,
  a4: 297 / 210,
  a3: 420 / 297,
};
export const PAGE_MM: Record<"a4" | "a3", [number, number]> = { a4: [210, 297], a3: [297, 420] };

// Text block rules per format, as fractions of width. The story keeps clear of the app's top and
// bottom bars, which cover roughly 14% and 20% of a 9:16 screen.
const MARGIN_X = 0.065;
const BOTTOM: Record<Format, number> = {
  feed: 0.08,
  story: 0.2 * (1920 / 1080),
  a4: 0.08,
  a3: 0.08,
};
const MAX_BLOCK_H = 0.62; // the text block may fill at most this share of the page height

type Field = "band" | "title" | "date" | "venue" | "extra";
const FIELDS: { key: Field; size: number; weight: 400 | 700; maxLines: number; gap: number }[] = [
  { key: "band", size: 0.11, weight: 700, maxLines: 3, gap: 0 },
  { key: "title", size: 0.052, weight: 400, maxLines: 2, gap: 0.018 },
  { key: "date", size: 0.041, weight: 700, maxLines: 2, gap: 0.028 },
  { key: "venue", size: 0.041, weight: 400, maxLines: 2, gap: 0.008 },
  { key: "extra", size: 0.032, weight: 400, maxLines: 2, gap: 0.008 },
];
const LINE_HEIGHT = 1.08;
const MIN_SCALE = 0.4; // a field never shrinks below 40% of its normal size
const FIT_MARGIN = 0.97; // our measure may differ slightly from the renderer's

export type Line = { text: string; x: number; y: number; size: number; weight: 400 | 700 };
export type Layout = {
  format: Format;
  width: number;
  height: number;
  lines: Line[];
  /** Top of the text block, for the legibility gradient. */
  blockTop: number;
};

/** Greedy word wrap with real font metrics; a word wider than the line is split by character. */
export function wrap(text: string, size: number, weight: 400 | 700, maxW: number): string[] {
  const out: string[] = [];
  let cur = "";
  const fits = (s: string) => textWidth(s, size, weight) <= maxW;
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const trial = cur ? `${cur} ${word}` : word;
    if (fits(trial)) {
      cur = trial;
      continue;
    }
    if (cur) out.push(cur);
    if (fits(word)) {
      cur = word;
      continue;
    }
    let piece = "";
    for (const ch of [...word]) {
      if (!piece || fits(piece + ch)) piece += ch;
      else {
        out.push(piece);
        piece = ch;
      }
    }
    cur = piece;
  }
  if (cur) out.push(cur);
  return out;
}

/** Cut `line` so that it plus an ellipsis fits the width. */
function ellipsize(line: string, size: number, weight: 400 | 700, maxW: number): string {
  let s = line.trimEnd();
  while (s.length > 1 && textWidth(`${s}…`, size, weight) > maxW) s = s.slice(0, -1).trimEnd();
  return `${s}…`;
}

/** Biggest size (down to the floor) at which the field fits its line limit; else ellipsize. */
function fitField(text: string, base: number, weight: 400 | 700, maxLines: number, maxW: number) {
  for (let scale = 1; scale >= MIN_SCALE - 1e-9; scale -= 0.05) {
    const size = base * scale;
    const lines = wrap(text, size, weight, maxW);
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = base * MIN_SCALE;
  const lines = wrap(text, size, weight, maxW).slice(0, maxLines);
  lines[maxLines - 1] = ellipsize(lines[maxLines - 1] ?? "", size, weight, maxW);
  return { size, lines };
}

/** Control characters out, whitespace collapsed, and characters the bundled font cannot draw
 *  (emoji, CJK, Arabic) dropped, so a page never shows empty boxes. */
export function cleanText(text: string | undefined): string {
  return [...(text ?? "").replace(/\s+/g, " ")]
    .filter((ch) => (ch >= " " && ch !== "\x7f" && canRender(ch)) || ch === " ")
    .join("")
    .trim();
}

export function layoutFlyer(gigIn: GigText, format: Format): Layout {
  const gig: GigText = {
    band: cleanText(gigIn.band),
    title: cleanText(gigIn.title),
    date: cleanText(gigIn.date),
    venue: cleanText(gigIn.venue),
    extra: cleanText(gigIn.extra),
  };
  const width = RENDER_WIDTH;
  const height = Math.round(width * ASPECT[format]);
  const maxW = width * (1 - 2 * MARGIN_X) * FIT_MARGIN;
  const blockLimit = height * MAX_BLOCK_H;

  for (let shrink = 1; ; shrink -= 0.05) {
    type Block = { size: number; weight: 400 | 700; lines: string[]; gap: number };
    const blocks: Block[] = [];
    for (const f of FIELDS) {
      const text = gig[f.key]?.trim();
      if (!text) continue;
      const fitted = fitField(text, f.size * width * shrink, f.weight, f.maxLines, maxW);
      blocks.push({ ...fitted, weight: f.weight, gap: f.gap * width });
    }
    const total = blocks.reduce(
      (h, b, i) => h + (i ? b.gap : 0) + b.lines.length * b.size * LINE_HEIGHT,
      0,
    );
    if (total <= blockLimit || shrink <= 0.5) {
      const bottom = height - BOTTOM[format] * width;
      let y = bottom - total;
      const lines: Line[] = [];
      blocks.forEach((b, i) => {
        if (i) y += b.gap;
        for (const text of b.lines) {
          lines.push({ text, x: MARGIN_X * width, y, size: b.size, weight: b.weight });
          y += b.size * LINE_HEIGHT;
        }
      });
      return { format, width, height, lines, blockTop: bottom - total };
    }
  }
}
