import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

test.describe("review link (BS-015)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("driver shares a gig, a bandmate opens it with no account, then it is turned off", async ({
    page,
    browser,
    baseURL,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Circolo Magnolia");
    await page.getByLabel("City").fill("Milan");
    await page.getByLabel("Date").fill("2099-05-01");
    await page.getByLabel("Time").fill("21:30");
    await page.getByLabel("Ticket price").fill("free");
    await page.getByLabel("One line").fill("Our loudest night yet.");
    await page.getByRole("button", { name: "Save gig" }).click();
    await page.getByRole("button", { name: "Share for review" }).click();
    await expect(page.getByText("No links yet.")).toBeVisible();
    await page.getByRole("button", { name: "Create a new link" }).click();
    const url = await page.locator("#rev-url").inputValue();
    expect(url).toMatch(/\/#\/review\/[A-Za-z0-9_-]{43}$/);
    await expect(page.getByText(/Active until/)).toBeVisible();

    // A bandmate: a fresh browser, no session.
    const phone = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
    const b = await phone.newPage();
    await b.goto(url);
    await expect(b.getByRole("heading", { name: "Circolo Magnolia, Milan" })).toBeVisible();
    await expect(b.getByRole("button", { name: "Sign in" })).toHaveCount(0);
    expect(
      await b.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByText("Link turned off.")).toBeVisible();
    await b.reload();
    await expect(b.getByText("This link does not work")).toBeVisible();
    await expect(b.getByText("Circolo Magnolia")).toHaveCount(0);
    await phone.close();
  });

  test("a wrong link shows the same message", async ({ page }) => {
    await page.goto(`/#/review/${"z".repeat(43)}`);
    await expect(page.getByText("This link does not work")).toBeVisible();
  });
});
