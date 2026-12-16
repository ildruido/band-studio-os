import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, newAccount, newInvite } from "./helpers";
import type { Page } from "@playwright/test";
async function signUp(page: Page) {
  const a = newAccount();
  await page.goto(await newInvite());
  await page.locator("input[type=email]").fill(a.email);
  await page.locator("input[type=password]").fill(a.password);
  await page.locator("input[type=password]").press("Enter");
  await expect(page.locator("#session-bar")).toContainText(a.email);
}

test.describe("gigs exploratory (BS-011)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 }, locale: "it-IT" });

  test("Italian form names fields, keyboard works, bands are isolated, save failure recovers", async ({
    page,
    browser,
  }) => {
    const csp: string[] = [];
    page.on("pageerror", (e) => csp.push(e.message));
    await signUp(page);
    await page.getByRole("button", { name: "Aggiungi un concerto" }).click();
    await page.keyboard.press("Tab");
    await page.getByRole("button", { name: "Salva concerto" }).click();
    const alert = page.locator("#gig-form").getByRole("alert");
    await expect(alert).toContainText("Locale");
    await expect(alert).toContainText("Città");
    await expect(alert).toContainText("Aggiungi un link ai biglietti o un prezzo");
    await page.screenshot({ path: "/tmp/gig-it-errors.png", fullPage: true });
    // past date, bad url
    await page.getByLabel("Locale").fill("A");
    await page.getByLabel("Città").fill("B");
    await page.getByLabel("Data").fill("2001-01-01");
    await page.getByLabel("Ora").fill("20:00");
    await page.getByLabel("Link ai biglietti").fill("javascript:alert(1)");
    await page.getByLabel("Una riga").fill("hi");
    await page.getByRole("button", { name: "Salva concerto" }).click();
    await expect(alert).toContainText("passato");
    await expect(alert).toContainText("Link ai biglietti");
    // fail then recover
    await page.getByLabel("Data").fill("2099-01-01");
    await page.getByLabel("Link ai biglietti").fill("https://tix.example/x");
    await page.route("**/api/campaigns", (r) =>
      r.request().method() === "POST" ? r.abort() : r.continue(),
    );
    await page.getByRole("button", { name: "Salva concerto" }).click();
    await expect(alert).toContainText("Impossibile salvare");
    await expect(page.getByLabel("Locale")).toHaveValue("A");
    await page.unroute("**/api/campaigns");
    await page.getByLabel("Locale").focus();
    await page.getByLabel("Una riga").press("Enter");
    await expect(page.getByText("Concerto salvato.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Modifica" })).toBeVisible();
    // other band sees nothing
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 740 },
      locale: "it-IT",
    });
    const p2 = await ctx.newPage();
    await signUp(p2);
    await expect(p2.getByText("Ancora nessun concerto")).toBeVisible();
    expect(
      await p2.evaluate(
        async (id) => (await fetch("/api/campaigns/" + id)).status,
        "00000000-0000-0000-0000-000000000000",
      ),
    ).toBe(404);
    expect(csp).toEqual([]);
  });
});
