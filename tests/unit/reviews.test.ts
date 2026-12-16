import { describe, expect, it } from "vitest";
import { createLink, openReview, reviewUrl, revokeLink } from "../../src/reviews/api";
import { reviewFromHash } from "../../src/web/route";

const reply = (status: number, body: unknown = {}) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const T = "a".repeat(43);

describe("review link address", () => {
  it("keeps the token after the # so page requests never carry it", () => {
    expect(reviewUrl("https://app.test", T)).toBe(`https://app.test/#/review/${T}`);
    expect(reviewFromHash(`#/review/${T}`)).toBe(T);
    expect(reviewFromHash("#/review/short")).toBeNull();
    expect(reviewFromHash("#/invite/" + T)).toBeNull();
  });
});

describe("review calls", () => {
  it("shows the gig for a good link and 'gone' for any 410", async () => {
    const ok = await openReview(
      T,
      reply(200, { band: "B", gig: { venue: "V", city: "C", date: "d", time: "t" } }),
    );
    expect(ok).toMatchObject({ ok: true, band: "B" });
    expect(await openReview(T, reply(410))).toEqual({ ok: false, reason: "gone" });
    expect(await openReview(T, reply(429))).toEqual({ ok: false, reason: "busy" });
    const down = (async () => {
      throw new Error("x");
    }) as unknown as typeof fetch;
    expect(await openReview(T, down)).toEqual({ ok: false, reason: "offline" });
  });
  it("returns null or false when a driver call fails", async () => {
    expect(await createLink("c", reply(500))).toBeNull();
    expect(await revokeLink("l", reply(404))).toBe(false);
    expect(await revokeLink("l", reply(200))).toBe(true);
  });
});

describe("review answers", () => {
  it("maps save results and never throws", async () => {
    const a = { token: T, reviewer: "Gio", assetId: "x", decision: "approve" as const };
    const { decide } = await import("../../src/reviews/api");
    expect(await decide(a, reply(200))).toBe("saved");
    expect(await decide(a, reply(410))).toBe("gone");
    expect(await decide(a, reply(429))).toBe("busy");
    expect(await decide(a, reply(500))).toBe("failed");
    const down = (async () => {
      throw new Error("x");
    }) as unknown as typeof fetch;
    expect(await decide(a, down)).toBe("failed");
  });
  it("defaults to no assets and no earlier answers", async () => {
    const r = await openReview(
      T,
      reply(200, { band: "B", gig: { venue: "V", city: "C", date: "d", time: "t" } }),
    );
    expect(r).toMatchObject({ ok: true, assets: [], mine: {} });
  });
  it("shows a veto reason to the driver, as typed", async () => {
    const { answerLine } = await import("../../src/reviews/panel");
    const d = {
      reviewer: "Gio",
      assetId: "a",
      assetLabel: "Flyer",
      decision: "veto" as const,
      reason: "Wrong $& info",
      decidedAt: "2099-01-01T10:00:00Z",
    };
    expect(answerLine(d)).toContain("said no to Flyer");
    expect(answerLine(d)).toContain(": Wrong $& info");
    expect(answerLine({ ...d, reason: "" })).not.toContain(":  ");
  });
});
