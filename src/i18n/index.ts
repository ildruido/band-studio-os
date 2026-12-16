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

const STORE_KEY = "bs.lang";

/** The language to use: the driver's saved choice if any, else the browser's. */
export function initialLang(
  saved: string | null | undefined,
  languages: readonly string[] = [],
): Lang {
  return saved === "it" || saved === "en" ? saved : detectLang(languages);
}

/** Remembers the driver's choice on this device (the interface and the generated copy follow it). */
export function saveLang(lang: Lang, store?: Pick<Storage, "setItem">): void {
  try {
    (store ?? localStorage).setItem(STORE_KEY, lang);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
}

export function loadLang(store?: Pick<Storage, "getItem">): string | null {
  try {
    return (store ?? localStorage).getItem(STORE_KEY);
  } catch {
    return null;
  }
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export function t(key: Key): string {
  return files[current][key] ?? en[key];
}
