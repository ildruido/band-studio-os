import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
// @ts-expect-error pg has no types at the repo root
import pg from "../../server/node_modules/pg/lib/index.js";
import { SIGN_IN_MODE, signUp } from "./helpers";

const dbUrl = process.env.DATABASE_URL ?? "postgres://postgres:test@localhost:5432/postgres";

test.describe("review link review notes (BS-015)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("pasted link reloads, server errors are not a dead link, a disabled owner stops links", async ({
    page,
    browser,
    baseURL,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Covo");
    await page.getByLabel("City").fill("Bologna");
    await page.getByLabel("Date").fill("2099-07-01");
    await page.getByLabel("Time").fill("21:00");
    await page.getByLabel("Ticket price").fill("free");
    await page.getByLabel("One line").fill("Live.");
    await page.getByRole("button", { name: "Save gig" }).click();
    await page.getByRole("button", { name: "Share for review" }).click();
    await page.getByRole("button", { name: "Create a new link" }).click();
    const url = await page.locator("#rev-url").inputValue();

    const ctx = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
    const b = await ctx.newPage();
    await b.goto("/");
    // Paste the link into the already open tab: only the hash changes.
    await b.evaluate((u) => {
      location.hash = new URL(u).hash;
    }, url);
    await expect(b.getByRole("heading", { name: "Covo, Bologna" })).toBeVisible();
    expect(
      await b.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    // A failing server is not shown as a dead link.
    await b.route("**/api/reviews/open", (r) => r.fulfill({ status: 500, body: "{}" }));
    await b.reload();
    await expect(b.getByText("This link does not work")).toHaveCount(0);
    await expect(b.locator(".review-gone")).toBeVisible();
    await b.unroute("**/api/reviews/open");
    await b.route("**/api/reviews/open", (r) => r.abort());
    await b.reload();
    await expect(b.getByText("This link does not work")).toHaveCount(0);
    await expect(b.locator(".review-gone")).toBeVisible();
    await b.unroute("**/api/reviews/open");
    await b.reload();
    await expect(b.getByRole("heading", { name: "Covo, Bologna" })).toBeVisible();

    // Owner disabled: the link stops.
    const pool = new pg.Pool({ connectionString: dbUrl, options: "-c search_path=e2e_web" });
    const q = await pool.query(
      "UPDATE users SET disabled_at = now() WHERE id IN (SELECT b.owner_id FROM bands b JOIN campaigns c ON c.band_id=b.id JOIN review_links l ON l.campaign_id=c.id WHERE l.token_hash = $1) RETURNING id",
      [createHash("sha256").update(b.url().split("/").pop()!).digest("hex")],
    );
    expect(q.rowCount).toBe(1);
    await pool.end();
    await b.reload();
    await expect(b.getByText("This link does not work")).toBeVisible();
    await ctx.close();
  });
});
