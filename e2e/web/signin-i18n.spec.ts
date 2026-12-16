import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE } from "./helpers";

test.describe("sign-in screen language and width", () => {
  test.skip(SIGN_IN_MODE === "none", "the server runs with no login");
  for (const [locale, button] of [
    ["it-IT", "Accedi"],
    ["en-US", "Sign in"],
  ] as const) {
    test(`${locale} at 360px: right language, no sideways scroll, wrong password explained`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        locale,
        viewport: { width: 360, height: 740 },
      });
      const page = await ctx.newPage();
      await page.goto("/");
      const btn = page.getByRole("button", { name: button, exact: true });
      await expect(btn).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.getByLabel(/email/i).fill("nobody@example.com");
      await page.getByLabel(/password/i).fill("wrong password!!");
      await btn.click();
      await expect(page.getByRole("alert")).toBeVisible();
      if (locale === "en-US") await expect(page.getByRole("alert")).toContainText("isn't right");
      else await expect(page.getByRole("alert")).not.toContainText("isn't right");
      await ctx.close();
    });
  }

  test("the page's lang attribute follows the language shown (screen readers, hyphenation)", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ locale: "it-IT" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Accedi", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "it");
    await ctx.close();
  });
});
