import { describe, expect, it } from "vitest";
import { removeMessage } from "../../src/identity/api";
import { setLang } from "../../src/i18n";
import { registerDraft, saveDrafts, takeDraft } from "../../src/web/draft";

const memory = () => {
  const m = new Map<string, string>();
  return {
    setItem: (k: string, v: string) => void m.set(k, v),
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
  };
};

describe("form drafts across the language switch (BS-049)", () => {
  it("saves what screens report, gives it back once, and skips closed forms", () => {
    const store = memory();
    registerDraft("a", () => ({ venue: "Magnolia" }));
    registerDraft("b", () => null);
    saveDrafts(store);
    expect(takeDraft("a", store)).toEqual({ venue: "Magnolia" });
    expect(takeDraft("a", store)).toBeNull();
    expect(takeDraft("b", store)).toBeNull();
  });
  it("survives blocked storage", () => {
    registerDraft("c", () => ({ x: 1 }));
    const blocked = {
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => saveDrafts(blocked)).not.toThrow();
  });
});

describe("image removal messages (BS-049)", () => {
  it("says remove, not add, and names the already-removed case", () => {
    setLang("en");
    expect(removeMessage(500)).toBe("Couldn't remove that image. Try again.");
    expect(removeMessage(404)).toMatch(/already removed/);
    expect(removeMessage(0)).toMatch(/Check your connection/);
  });
});
