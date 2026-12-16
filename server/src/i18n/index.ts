// Words the server writes into files the driver takes away (the export description). Kept out of
// the code like the screens' words are (src/i18n); a test keeps the two files in step (BS-050).
import en from "./en.json" with { type: "json" };
import it from "./it.json" with { type: "json" };

export type Lang = "en" | "it";
export type Key = keyof typeof en;

const files: Record<Lang, Record<string, string>> = { en, it };

/** The text for `key` in `lang` (English if Italian lacks it), with {name} holes filled in. */
export function tx(lang: Lang, key: Key, vars: Record<string, string> = {}): string {
  const text = files[lang][key] ?? en[key];
  return text.replace(/\{(\w+)\}/g, (hole, name: string) => vars[name] ?? hole);
}

export const keysOf = (lang: Lang): string[] => Object.keys(files[lang]);
