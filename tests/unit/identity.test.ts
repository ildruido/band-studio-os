import { describe, expect, it } from "vitest";
import {
  checkIdentity,
  saveMessage,
  shrinkSize,
  splitList,
  uploadMessage,
} from "../../src/identity/api";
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
  it("checks the form before sending and names the rule that failed", () => {
    setLang("en");
    const ok = { name: "Wrecks", genres: ["punk"], never: ["stock photos"] };
    expect(checkIdentity(ok)).toBeNull();
    expect(checkIdentity({ ...ok, name: " " })).toMatch(/band name/);
    expect(checkIdentity({ ...ok, genres: Array(9).fill("g") })).toMatch(/up to 8 genres/);
    expect(checkIdentity({ ...ok, never: ["x".repeat(101)] })).toMatch(/100 characters/);
  });
  it("explains a failed save by the server's code, not always as a name problem", () => {
    setLang("en");
    expect(saveMessage(400, "invalid_genres")).toMatch(/genres/);
    expect(saveMessage(400, "invalid_never")).toMatch(/lines/);
    expect(saveMessage(0, "unreachable")).toMatch(/connection/);
    expect(saveMessage(500, "x")).toMatch(/Couldn't save/);
  });
});
