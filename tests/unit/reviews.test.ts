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
