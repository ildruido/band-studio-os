import { describe, expect, it } from "vitest";
import { addImage, shrinkSize, splitList, uploadMessage } from "../../src/identity/api";
import { setLang } from "../../src/i18n";

describe("identity helpers", () => {
  it("splits genres and the never list", () => {
    expect(splitList("punk, Garage ,,", /[,\n]/)).toEqual(["punk", "Garage"]);
    expect(splitList("no stock photos\n\n  no neon \n", /\n/)).toEqual([
      "no stock photos",
      "no neon",
    ]);
  });
  it("shrinks the longest side to 1600 and never enlarges", () => {
    expect(shrinkSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(shrinkSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(shrinkSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it("says why an upload failed, in the chosen language", () => {
    setLang("en");
    expect(uploadMessage(400, "rights_required")).toMatch(/right to use/);
    expect(uploadMessage(409)).toMatch(/5 images/);
    expect(uploadMessage(415)).toMatch(/JPEG/);
    setLang("it");
    expect(uploadMessage(409)).toMatch(/5 immagini/);
    setLang("en");
  });
  it("sends the rights confirmation and credit with the image", async () => {
    let seen: RequestInit | undefined;
    const f = (async (_u: string, init: RequestInit) => {
      seen = init;
      return new Response("{}", { status: 201 });
    }) as unknown as typeof fetch;
    await addImage(new Blob(["x"], { type: "image/jpeg" }), " Ada Lovelace ", true, f);
    const h = seen!.headers as Record<string, string>;
    expect(h["x-rights-confirmed"]).toBe("yes");
    expect(decodeURIComponent(h["x-credit"]!)).toBe("Ada Lovelace");
  });
});
