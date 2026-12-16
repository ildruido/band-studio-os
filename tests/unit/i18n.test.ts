import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import it_ from "../../src/i18n/it.json";
import { detectLang, setLang, t } from "../../src/i18n";

describe("interface strings", () => {
  it("has the same keys in English and Italian, none empty", () => {
    expect(Object.keys(it_).sort()).toEqual(Object.keys(en).sort());
    for (const v of [...Object.values(en), ...Object.values(it_)]) expect(v.trim()).not.toBe("");
  });
  it("keeps the same {placeholders} in both languages", () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(en) as (keyof typeof en)[])
      expect(holes(it_[k])).toEqual(holes(en[k]));
  });
  it("switches language and starts in Italian only for an Italian browser", () => {
    expect(detectLang(["it-IT", "en"])).toBe("it");
    expect(detectLang(["en-GB"])).toBe("en");
    expect(detectLang([])).toBe("en");
    setLang("it");
    expect(t("auth.signIn")).toBe("Accedi");
    setLang("en");
    expect(t("auth.signIn")).toBe("Sign in");
  });
});
