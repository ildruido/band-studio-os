import { afterEach, describe, expect, it } from "vitest";
import { blockedMessage, loadAllowance, type Allowance } from "../../src/ai/allowance";
import { setLang } from "../../src/i18n";

const base: Allowance = {
  blocked: true,
  reason: "band_allowance",
  usedEur: 5,
  limitEur: 5,
  remainingEur: 0,
  resetsOn: "2027-01-01",
};

describe("AI allowance message", () => {
  afterEach(() => setLang("en"));

  it("says nothing when AI is available or unknown", () => {
    expect(blockedMessage({ ...base, blocked: false, reason: null })).toBeNull();
    expect(blockedMessage(null)).toBeNull();
  });

  it("names the band limit and the reset date, in English", () => {
    expect(blockedMessage(base)).toContain("1 January");
    expect(blockedMessage(base)).toContain("allowance");
  });

  it("speaks Italian when the driver does", () => {
    setLang("it");
    expect(blockedMessage(base)).toContain("1 gennaio");
    expect(blockedMessage({ ...base, reason: "global_cap" })).toContain("in pausa");
  });

  it("explains a global pause without figures", () => {
    const m = blockedMessage({ ...base, reason: "global_cap" })!;
    expect(m).toContain("paused for everyone");
    expect(m).not.toMatch(/\d/);
  });

  it("loads the allowance, and returns null on a failure", async () => {
    const ok = (async () => new Response(JSON.stringify(base))) as unknown as typeof fetch;
    expect(await loadAllowance(ok)).toEqual(base);
    const no = (async () => new Response("", { status: 401 })) as unknown as typeof fetch;
    expect(await loadAllowance(no)).toBeNull();
  });
});
