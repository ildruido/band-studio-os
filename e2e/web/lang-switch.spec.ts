import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

test.describe("language switch (BS-019)", () => {
  test.skip(SIGN_IN_MODE === "none", "needs the sign-in screen");
  test.use({ viewport: { width: 360, height: 740 } });

  test("signed out: switching to Italian changes the sign-in screen, saved in localStorage, survives reload", async ({
    page,
  }) => {
    await page.goto("/");
    const before = await page.locator("main").innerText();
    await page.getByRole("button", { name: "Italiano" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "it");
    expect(await page.evaluate(() => localStorage.getItem("bs.lang"))).toBe("it");
    await expect(page.getByRole("button", { name: "Italiano" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await page.locator("main").innerText()).not.toBe(before);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "it");
  });

  test("signed in: gigs screen is Italian with accents, and no sideways scroll", async ({
    page,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Italiano" }).click();
    await expect(page.getByText("I tuoi concerti")).toBeVisible();
    await page.getByRole("button", { name: "Salva concerto" }).count();
    const hasAccent = await page.evaluate(() => /[àèéìòù]/i.test(document.body.innerText));
    expect(hasAccent).toBe(true);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(wide).toBe(false);
  });
});
