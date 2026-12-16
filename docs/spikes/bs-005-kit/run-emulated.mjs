// Drives the flow in Chromium with iPhone- and Pixel-sized touch emulation. Run: node run-emulated.mjs
import { chromium, devices } from "playwright";
import { makeServer, createLink, revoke, store } from "./server.mjs";
import crypto from "node:crypto";
const srv = makeServer();
await new Promise((r) => srv.listen(0, r));
const base = `http://localhost:${srv.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const out = [];
const profiles = {
  "iPhone 13 (emulated)": devices["iPhone 13"],
  "Pixel 7 (emulated)": devices["Pixel 7"],
  "iPhone SE (small, emulated)": devices["iPhone SE"],
};
for (const [label, dev] of Object.entries(profiles)) {
  const ctx = await browser.newContext({ ...dev, defaultBrowserType: undefined });
  const page = await ctx.newPage();
  const token = createLink();
  let taps = 0;
  const tap = async (loc) => {
    taps++;
    await loc.tap();
  };
  const t0 = Date.now();
  await page.goto(`${base}/r/${token}`);
  await page.waitForSelector("#name");
  const tLoad = Date.now() - t0;
  await page.fill("#name", "Marco");
  await tap(page.locator("#go"));
  const cards = page.locator(".card");
  await cards.first().waitFor();
  const sizes = await page.$$eval("button", (bs) =>
    bs.filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect().height),
  );
  await tap(cards.nth(0).locator("[data-act=approve]"));
  await tap(cards.nth(1).locator("[data-act=approve]"));
  await tap(cards.nth(2).locator("[data-act=veto]"));
  await tap(page.locator(".chips button").first());
  await page.waitForSelector(".done.no");
  const total = Date.now() - t0;
  // buttons big enough & no horizontal scroll
  const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  // second visit: name remembered, decisions restored
  await page.reload();
  await page.waitForSelector(".card");
  const restored = await page.locator(".done").count();
  out.push({
    device: label,
    viewport: dev.viewport,
    loadMs: tLoad,
    flowMs: total,
    tapsForThreeAssets: taps,
    minButtonPx: Math.min(...sizes) /* before the veto sheet opens */,
    horizontalScroll: hscroll,
    nameAskedAgain: await page.locator("#name").count(),
    decisionsRestored: restored,
  });
  await ctx.close();
}
// Hash-only storage: raw token must not appear anywhere in the store
const t = createLink();
const raw = JSON.stringify([...store.links.entries()]);
out.push({
  check: "raw token absent from store",
  pass: !raw.includes(t),
  hashPresent: raw.includes(crypto.createHash("sha256").update(t).digest("hex")),
});
// Two reviewers on one link: each sees only their own answers
{
  const tok = createLink();
  const c1 = await browser.newContext(devices["iPhone 13"]);
  const c2 = await browser.newContext(devices["Pixel 7"]);
  const p1 = await c1.newPage();
  const p2 = await c2.newPage();
  await p1.goto(`${base}/r/${tok}`);
  await p1.fill("#name", "Marco");
  await p1.tap("#go");
  await p1.locator("[data-act=approve]").first().tap();
  await p1.waitForSelector(".done.ok");
  await p2.goto(`${base}/r/${tok}`);
  await p2.fill("#name", "Giulia");
  await p2.tap("#go");
  await p2.waitForSelector(".card");
  out.push({
    check: "second reviewer on same link starts clean",
    buttonsShown: await p2.locator("[data-act=approve]").count(),
    answersShown: await p2.locator(".done").count(),
  });
  await c1.close();
  await c2.close();
}
// Link revoked mid-review shows the blocked message, not a false success
{
  const tok = createLink();
  const c = await browser.newContext(devices["iPhone 13"]);
  const p = await c.newPage();
  await p.goto(`${base}/r/${tok}`);
  await p.fill("#name", "Marco");
  await p.tap("#go");
  await p.waitForSelector(".card");
  revoke(tok);
  await p.locator("[data-act=approve]").first().tap();
  await p.waitForSelector("#blocked");
  out.push({
    check: "revoked mid-review",
    message: await p.locator("#blocked").innerText(),
    falseSuccess: await p.locator(".done").count(),
  });
  await c.close();
}
// Expired / revoked / unknown
const ctx = await browser.newContext(devices["iPhone 13"]);
const page = await ctx.newPage();
const exp = createLink({ ttlMs: -1 });
const rev = createLink();
revoke(rev);
for (const [k, tok] of [
  ["expired", exp],
  ["revoked", rev],
  ["unknown", crypto.randomBytes(32).toString("base64url")],
]) {
  const calls = [];
  page.on("response", async (r) => {
    if (r.url().includes("/api/")) calls.push({ s: r.status(), b: await r.text().catch(() => "") });
  });
  await page.goto(`${base}/r/${tok}`);
  await page.waitForSelector("#blocked");
  const text = await page.locator("#blocked").innerText();
  const html = await page.content();
  out.push({
    check: k,
    message: text,
    httpStatus: calls.at(-1)?.s,
    leaksCampaignOrAssets: /Magnolia|Feed flyer|Story 9:16/.test(html + calls.at(-1)?.b),
    inputsShown: await page.locator("button").count(),
  });
  page.removeAllListeners("response");
}
// Headers + decision recording + guessability
const r = await fetch(`${base}/r/${createLink()}`);
out.push({
  check: "headers",
  cache: r.headers.get("cache-control"),
  referrer: r.headers.get("referrer-policy"),
  robots: r.headers.get("x-robots-tag"),
  csp: !!r.headers.get("content-security-policy"),
});
out.push({
  check: "decisions recorded",
  count: store.decisions.length,
  sample: store.decisions
    .slice(0, 3)
    .map((d) => ({ asset: d.asset, name: d.name, decision: d.decision, note: d.note })),
  storedByHashOnly: store.decisions.every((d) => /^[0-9a-f]{64}$/.test(d.h)),
});
const big = await fetch(`${base}/api/r/${createLink()}/assets/a1`, {
  method: "POST",
  body: "x".repeat(3000),
});
out.push({ check: "oversize body rejected", status: big.status });
const bad = await fetch(`${base}/api/r/${createLink()}/assets/a1`, {
  method: "POST",
  body: '{"decision":"x"}',
});
out.push({ check: "bad decision rejected", status: bad.status });
console.log(JSON.stringify(out, null, 1));
await browser.close();
srv.close();
