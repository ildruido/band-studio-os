import { afterEach, describe, expect, it } from "vitest";
import { fieldMessage, saveGig, type GigForm } from "../../src/gigs/api";
import { setLang } from "../../src/i18n";

afterEach(() => setLang("en"));

const form: GigForm = {
  venue: "",
  city: "",
  date: "",
  time: "",
  ticketUrl: "",
  ticketPrice: "",
  supportActs: [],
  message: "",
};
const reply = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("gig messages", () => {
  it("names the field in English and Italian", () => {
    expect(fieldMessage({ field: "city", code: "missing" })).toBe("City is required.");
    setLang("it");
    expect(fieldMessage({ field: "city", code: "missing" })).toBe("Campo obbligatorio: Città.");
    expect(fieldMessage({ field: "ticket", code: "missing" })).toContain("biglietti");
  });
  it("carries the server's field list on a 400 and says when the gig is locked", async () => {
    const fields = [{ field: "venue", code: "missing" }];
    const bad = await saveGig(form, undefined, reply(400, { error: { fields } }));
    expect(bad).toMatchObject({ ok: false, fields });
    const locked = await saveGig(form, "x", reply(409, { error: { code: "gig_locked" } }));
    expect(locked).toMatchObject({
      ok: false,
      message: expect.stringContaining("can't be edited"),
    });
  });
  it("says so when the server can't be reached", async () => {
    const down = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await saveGig(form, undefined, down)).toMatchObject({ ok: false, fields: [] });
  });
});
