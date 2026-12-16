import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
// @ts-expect-error pg has no types at the repo root
import pg from "../../server/node_modules/pg/lib/index.js";
import { SIGN_IN_MODE, signUp } from "./helpers";

const url = process.env.DATABASE_URL ?? "postgres://postgres:test@localhost:5432/postgres";

test.describe("review link extras (BS-015)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("Italian bandmate, copy, expiry, several links", async ({
    page,
    browser,
    baseURL,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Locomotiv");
    await page.getByLabel("City").fill("Bologna");
    await page.getByLabel("Date").fill("2099-06-01");
    await page.getByLabel("Time").fill("22:00");
    await page.getByLabel("Ticket price").fill("5");
    await page.getByLabel("One line").fill("Rumore.");
    await page.getByRole("button", { name: "Save gig" }).click();
    await page.getByRole("button", { name: "Share for review" }).click();
    await page.getByRole("button", { name: "Create a new link" }).click();
    const first = await page.locator("#rev-url").inputValue();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByText("Copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);
    await page.getByRole("button", { name: "Create a new link" }).click();
    await expect(page.locator("#rev-url")).not.toHaveValue(first);
    const second = await page.locator("#rev-url").inputValue();
    expect(second).not.toBe(first);
    await expect(page.getByRole("button", { name: "Turn off" })).toHaveCount(2);

    const it = await browser.newContext({
      baseURL,
      locale: "it-IT",
      viewport: { width: 360, height: 740 },
    });
    const b = await it.newPage();
    await b.goto(first);
    await expect(b.getByRole("heading", { name: "Locomotiv, Bologna" })).toBeVisible();
    await expect(b.getByText("non è ancora pronto")).toBeVisible();
    await b.goto(`/#/review/${"q".repeat(43)}`);
    await expect(b.getByText("Questo link non funziona")).toBeVisible();

    // expire the first link in the database
    const pool = new pg.Pool({ connectionString: url, options: "-c search_path=e2e_web" });
    await pool.query(
      "UPDATE review_links SET expires_at = now() - interval '1 minute' WHERE token_hash = $1",
      [createHash("sha256").update(first.split("/").pop()!).digest("hex")],
    );
    await pool.end();
    await b.goto("about:blank");
    await b.goto(first);
    await expect(b.getByText("Questo link non funziona")).toBeVisible();
    const c = await it.newPage();
    await c.goto(second);
    await expect(c.getByRole("heading", { name: "Locomotiv, Bologna" })).toBeVisible();
    await it.close();
  });
});
