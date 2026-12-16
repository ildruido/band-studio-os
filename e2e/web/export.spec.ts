import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

test.describe("export folder (BS-017)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("warns about unapproved assets, can be dismissed, and still downloads", async ({ page }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Circolo Magnolia");
    await page.getByLabel("City").fill("Milan");
    await page.getByLabel("Date").fill("2099-05-01");
    await page.getByLabel("Time").fill("21:30");
    await page.getByLabel("Ticket price").fill("free");
    await page.getByLabel("One line").fill("Our loudest night yet.");
    await page.getByRole("button", { name: "Save gig" }).click();

    // Nothing finished yet: a plain message, no download.
    await page.getByRole("button", { name: "Export" }).click();
    await expect(page.locator("#exp-empty")).toBeVisible();
    await page.locator("#exp-back").click();

    const gigs = await (await page.request.get("/api/campaigns")).json();
    const campaignId = gigs.campaigns[0].id as string;
    for (const [id, format] of [
      ["e1", "feed"],
      ["e2", "story"],
    ]) {
      const r = await fetch("http://localhost:4175/__e2e/asset", {
        method: "POST",
        body: JSON.stringify({
          campaignId,
          id,
          format,
          mime: "image/png",
          ai: "trainedAlgorithmicMedia",
        }),
      });
      expect(r.ok).toBe(true);
    }

    await page.getByRole("button", { name: "Export" }).click();
    await expect(page.locator("#exp-warning")).toContainText("0 vetoed, 2 not reviewed yet");
    await expect(page.locator("#exp-download")).toBeHidden();
    await page.getByRole("button", { name: "Export anyway" }).click();
    await expect(page.locator("#exp-warning")).toBeHidden();
    // A failing download shows a plain message, and a second tap works once the server recovers.
    let fail = true;
    await page.route("**/api/exports/campaigns/*/download*", (route) =>
      fail ? route.fulfill({ status: 500, body: "{}" }) : route.continue(),
    );
    await page.locator("#exp-download").click();
    await expect(page.locator("#exp-error")).toContainText("could not be made");
    fail = false;
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#exp-download").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^[a-z0-9-]+\.zip$/);
    const path = await download.path();
    expect(path).toBeTruthy();
  });
});
