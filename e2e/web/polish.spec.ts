import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

test.describe("small UI polish (BS-049)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("past date is explained; ticket link is tappable; an unfinished gig survives the language switch", async ({
    page,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Circolo Magnolia");
    await page.getByLabel("City").fill("Milan");
    await page.getByLabel("Date").fill("2001-05-01");
    await page.getByLabel("Time").fill("21:30");
    await page.getByLabel("Ticket link").fill("https://tickets.example.com/magnolia");
    await page.getByRole("button", { name: "Save gig" }).click();
    await expect(page.locator("#gig-form").getByRole("alert")).toContainText(
      "The date is in the past. Pick today or a later day.",
    );

    // Switching to Italian mid-form keeps what was typed.
    await page.getByRole("button", { name: "Italiano" }).click();
    await expect(page.getByLabel("Locale")).toHaveValue("Circolo Magnolia");
    await expect(page.getByLabel("Città")).toHaveValue("Milan");
    await expect(page.getByLabel("Link ai biglietti")).toHaveValue(
      "https://tickets.example.com/magnolia",
    );
    await page.getByLabel("Data").fill("2099-05-01");
    await page.getByLabel("Una riga").fill("Serata grande.");
    await page.getByRole("button", { name: "Salva concerto" }).click();
    const link = page.getByRole("link", { name: "Biglietti" });
    await expect(link).toHaveAttribute("href", "https://tickets.example.com/magnolia");
    await expect(link).toHaveAttribute("target", "_blank");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("sign-in keeps the typed email (never the password) across the language switch", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Email").fill("keep@example.com");
    await page.getByLabel("Password").fill("not-kept-123");
    await page.getByRole("button", { name: "Italiano" }).click();
    await expect(page.getByLabel("Email")).toHaveValue("keep@example.com");
    await expect(page.getByLabel("Password")).toHaveValue("");
  });
});
