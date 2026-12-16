import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
// @ts-expect-error pg has no types at the repo root
import pg from "../../server/node_modules/pg/lib/index.js";
import { SIGN_IN_MODE, signUp } from "./helpers";

const url = process.env.DATABASE_URL ?? "postgres://postgres:test@localhost:5432/postgres";

test.describe("bandmate approves or vetoes (BS-016)", () => {
  test.skip(SIGN_IN_MODE === "none", "gigs belong to a signed-in band");
  test.use({ viewport: { width: 360, height: 740 } });

  test("name once, OK in one tap, No with a reason, change, and the driver sees it", async ({
    page,
    browser,
    baseURL,
  }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Add a gig" }).click();
    await page.getByLabel("Venue").fill("Rock Planet");
    await page.getByLabel("City").fill("Rimini");
    await page.getByLabel("Date").fill("2099-07-01");
    await page.getByLabel("Time").fill("21:00");
    await page.getByLabel("Ticket price").fill("free");
    await page.getByLabel("One line").fill("Loud.");
    await page.getByRole("button", { name: "Save gig" }).click();
    await page.getByRole("button", { name: "Share for review" }).click();
    await page.getByRole("button", { name: "Create a new link" }).click();
    const link = await page.locator("#rev-url").inputValue();

    // Assets come from generation (later items): seed two by hand.
    const hash = createHash("sha256").update(link.split("/").pop()!).digest("hex");
    const pool = new pg.Pool({ connectionString: url, options: "-c search_path=e2e_web" });
    const cid = (
      await pool.query("SELECT campaign_id FROM review_links WHERE token_hash = $1", [hash])
    ).rows[0].campaign_id;
    await pool.query(
      "INSERT INTO campaign_assets (id, campaign_id, kind, label, ai_source_type) VALUES ($1,$2,'flyer','Flyer','none'),($3,$2,'story','Story','none')",
      [`${cid}-f`, cid, `${cid}-s`],
    );

    const phone = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
    const b = await phone.newPage();
    await b.goto(link);
    await expect(b.getByLabel("Your first name")).toBeVisible();
    await expect(b.getByRole("heading", { name: "Flyer" })).toBeHidden();
    await b.getByLabel("Your first name").fill("Gio");
    await b.getByRole("button", { name: "Continue" }).click();
    await expect(b.getByText("Hi Gio.")).toBeVisible();
    await expect(b.getByText("No tells the band to look again")).toBeVisible();

    // OK is one tap.
    const flyer = b.locator("article", { hasText: "Flyer" });
    await flyer.getByRole("button", { name: "OK" }).click();
    await expect(flyer.getByText("You said OK")).toBeVisible();

    // No is two taps, and the asset stays visible above the sheet.
    const story = b.locator("article", { hasText: "Story" });
    await story.getByRole("button", { name: "No", exact: true }).click();
    await expect(story.getByRole("heading", { name: "Story" })).toBeInViewport();
    await story.getByRole("button", { name: "Hard to read" }).click();
    await expect(story.getByText("You said No")).toBeVisible();
    expect(
      await b.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    // Reload: the name is not asked again and answers are still there.
    await b.reload();
    await expect(b.getByText("Hi Gio.")).toBeVisible();
    await expect(b.getByText("You said OK")).toBeVisible();

    // Opening "Change my answer" and then leaving it keeps the saved answer.
    await story.getByRole("button", { name: "Change my answer" }).click();
    await story.getByRole("button", { name: "Keep my answer" }).click();
    await expect(story.getByText("You said No")).toBeVisible();

    // Change an answer: newest wins.
    await story.getByRole("button", { name: "Change my answer" }).click();
    await story.getByRole("button", { name: "OK" }).click();
    await expect(story.getByText("You said OK")).toBeVisible();

    // A veto with no reason at all is fine.
    await flyer.getByRole("button", { name: "Change my answer" }).click();
    await flyer.getByRole("button", { name: "No", exact: true }).click();
    await flyer.getByRole("button", { name: "Send No" }).click();
    await expect(flyer.getByText("You said No")).toBeVisible();

    // Passing the phone on: another name starts clean, not with Gio's answers.
    await b.getByRole("button", { name: "Not you?" }).click();
    await b.getByLabel("Your first name").fill("Marta");
    await b.getByRole("button", { name: "Continue" }).click();
    await expect(b.getByText("Hi Marta.")).toBeVisible();
    await expect(b.getByText("You said")).toHaveCount(0);
    await b.getByRole("button", { name: "OK" }).first().click();
    await expect(b.getByText("You said OK")).toBeVisible();

    // The driver sees the answers (and a reason when there is one).
    await page.getByRole("button", { name: "Back to gigs" }).click();
    await page.getByRole("button", { name: "Share for review" }).click();
    await expect(page.getByText(/Gio said no to Flyer/)).toBeVisible();
    await expect(page.getByText(/Gio approved Story/)).toBeVisible();
    const events = await pool.query(
      "SELECT kind FROM events WHERE campaign_id = $1 AND kind LIKE 'asset_%' ORDER BY id",
      [cid],
    );
    expect(events.rows.map((r: { kind: string }) => r.kind)).toEqual([
      "asset_approved",
      "asset_vetoed",
      "asset_approved",
      "asset_vetoed",
      "asset_approved", // Marta's
    ]);
    await pool.end();

    // Turning the link off makes the next tap say so, with no false "You said".
    await page.getByRole("button", { name: "Turn off" }).first().click();
    await b.reload();
    await expect(b.getByText("This link does not work")).toBeVisible();
    await phone.close();
  });
});
