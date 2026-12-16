import { expect, test } from "@playwright/test";
import { SIGN_IN_MODE, signUp } from "./helpers";

// 1x1 transparent PNG: the page shrinks it to JPEG before upload.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("band identity", () => {
  test.skip(SIGN_IN_MODE === "none", "needs an account");
  test.use({ viewport: { width: 360, height: 740 } });

  test("save, edit, add up to five images, a sixth is refused; fits 360 px", async ({ page }) => {
    await signUp(page);
    const form = page.locator("#identity-form");
    await expect(form).toBeVisible();

    // Nothing is saved without a band name.
    await form.getByRole("button", { name: "Save identity" }).click();
    await expect(form.getByText("Enter your band name.")).toBeVisible();

    await form.getByLabel("Band name").fill("The Wrecks");
    await form.getByLabel("Genres").fill("punk, garage");
    await form.getByLabel("Never like this").fill("stock photos\nneon gradients");
    await form.getByLabel("Grit").fill("4");
    await form.getByRole("button", { name: "Save identity" }).click();
    await expect(form.getByText("Saved. Identity version 1.")).toBeVisible();

    // Edit later: it survives a reload and a change makes version 2.
    await page.reload();
    await expect(page.getByLabel("Band name")).toHaveValue("The Wrecks");
    await expect(page.getByLabel("Genres")).toHaveValue("punk, garage");
    await expect(page.getByLabel("Never like this")).toHaveValue("stock photos\nneon gradients");
    await page.getByLabel("Grit").fill("5");
    await page.getByRole("button", { name: "Save identity" }).click();
    await expect(page.getByText("Saved. Identity version 2.")).toBeVisible();

    // The rights sentence is shown, and an upload needs it ticked.
    await expect(
      page.getByText("only images you have the right to use", { exact: false }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add an image" }).click();
    await expect(page.getByText("Tick the box")).toBeVisible();

    for (let i = 0; i < 5; i++) {
      await page.getByLabel("I have the right to use this image", { exact: false }).check();
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: "Add an image" }).click();
      await (await chooser).setFiles({ name: `ref${i}.png`, mimeType: "image/png", buffer: PNG });
      await expect(page.locator(".identity-images li")).toHaveCount(i + 1);
    }
    // A sixth cannot be added.
    await expect(page.getByRole("button", { name: "Add an image" })).toBeHidden();
    await expect(page.getByText("You have added 5 images")).toBeVisible();
    // The stored files are JPEGs the server hands back.
    const src = await page.locator(".identity-images img").first().getAttribute("src");
    const res = await page.request.get(src!);
    expect(res.headers()["content-type"]).toBe("image/jpeg");

    // Removing one makes room again.
    await page.getByRole("button", { name: "Remove" }).first().click();
    await expect(page.locator(".identity-images li")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Add an image" })).toBeVisible();

    // No sideways scrolling at 360 px.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
