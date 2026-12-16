// All interface text lives in en.json and it.json, never in the code, so both languages fit
// (BS-009; the language switch and the rest of the copy come with BS-019). A test keeps the two
// files in step. `t()` falls back to English for a key Italian lacks, so a gap never shows a key.
import en from "./en.json";
import it from "./it.json";

export type Lang = "en" | "it";
export type Key = keyof typeof en;

const files: Record<Lang, Record<string, string>> = { en, it };
let current: Lang = "en";

/** The language to start in: Italian when the browser says so, else English. */
export function detectLang(languages: readonly string[] = []): Lang {
  const first = languages[0]?.toLowerCase() ?? "";
  return first.startsWith("it") ? "it" : "en";
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export function t(key: Key): string {
  return files[current][key] ?? en[key];
}
