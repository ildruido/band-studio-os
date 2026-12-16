// Offline part of BS-006: which identity inputs change the compiled prompt (they must, to change images).
// Usage: node spikes/bs-006/ablate.mjs   (writes spikes/bs-006/out/prompts.json)
import fs from "node:fs";
import { compile } from "./compile.mjs";
const briefs = JSON.parse(fs.readFileSync(new URL("../bs-001/briefs.json", import.meta.url)));
const gig = { scene: "Friday night, small club, doors at 21:00, sold-out feel" };
const extra = {
  B1: {
    references: "crowded basement, photocopied punk zines, hand-cut lettering",
    colours: ["red", "black"],
  },
  B2: {
    references: "sea-fog landscape paintings, faded fishing-village postcards",
    colours: ["muted teal", "ochre"],
  },
};
const withX = (b) => ({ ...b, ...(extra[b.id] ?? {}) });
const cases = [];
const [a, b] = [withX(briefs[0]), withX(briefs[1])];
cases.push(
  { test: "A: two bands, same gig", id: "A1", prompt: compile(a, gig) },
  { test: "A", id: "A2", prompt: compile(b, gig) },
);
for (const g of [1, 5])
  cases.push({
    test: "B: grit ends, same band",
    id: `B-grit${g}`,
    prompt: compile({ ...a, grit: g }, gig),
  });
for (const g of [1, 5])
  cases.push({
    test: "B-naive",
    id: `B-naive-grit${g}`,
    prompt: compile({ ...a, grit: g }, gig, "naive"),
  });
const strip = (k) => ({ ...a, [k]: Array.isArray(a[k]) ? [] : undefined });
cases.push({ test: "C: ablation", id: "C-full", prompt: compile(a, gig) });
for (const k of ["never", "references", "colours", "vibe", "genre"])
  cases.push({
    test: "C: ablation",
    id: `C-no-${k}`,
    prompt: compile(k === "vibe" || k === "genre" ? { ...a, [k]: "unspecified" } : strip(k), gig),
  });
fs.mkdirSync(new URL("./out", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("./out/prompts.json", import.meta.url), JSON.stringify(cases, null, 2));
for (const c of cases) console.log(`[${c.id}] ${c.prompt}\n`);
