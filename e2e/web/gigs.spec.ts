import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

test.describe("enter a gig (BS-011)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("missing fields are named and nothing is saved; a full gig saves, lists and edits", async ({
    page,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await expect(page.getByLabel("Support acts")).toHaveValue("");
    await page.getByLabel("Venue").fill("Circolo Magnolia");
    await page.getByRole("button", { name: "Save gig" }).click();
    const alert = page.locator("#gig-form").getByRole("alert");
    await expect(alert).toContainText("City is required");
    await expect(alert).toContainText("Date is required");
    await expect(alert).toContainText("Time is required");
    await expect(alert).toContainText("Add a ticket link or a price");
    await expect(alert).not.toContainText("Venue is required");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("No gigs yet")).toBeVisible();

    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Circolo Magnolia");
    await page.getByLabel("City").fill("Milan");
    await page.getByLabel("Date").fill("2099-05-01");
    await page.getByLabel("Time").fill("21:30");
    await page.getByLabel("Ticket price").fill("free");
    await page.getByLabel("Support acts").fill("The Lamps\nNight Owls");
    await page.getByLabel("One line").fill("Our loudest night yet.");
    await page.getByRole("button", { name: "Save gig" }).click();
    await expect(page.getByText("Gig saved.")).toBeVisible();
    await expect(page.getByText("Circolo Magnolia, Milan")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Circolo Magnolia, Milan")).toBeVisible();
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByLabel("Support acts")).toHaveValue("The Lamps\nNight Owls");
    await page.getByLabel("Venue").fill("Alcatraz");
    await page.getByRole("button", { name: "Save gig" }).click();
    await expect(page.getByText("Alcatraz, Milan")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
