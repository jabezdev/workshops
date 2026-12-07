import { chromium } from "playwright-core";
const S = process.argv[2];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text()); });
page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
const t0 = Date.now();
await page.goto("http://localhost:5173/");
await page.waitForSelector(".hero");
await page.screenshot({ path: `${S}/home.png`, fullPage: true });
await page.waitForSelector(".kpill.ready", { timeout: 120000 });
console.log("kernel ready after", Date.now() - t0, "ms; isolated:", await page.evaluate(() => crossOriginIsolated));
await page.goto("http://localhost:5173/w/qiskit2026/lab/twins");
await page.waitForSelector(".cv");
// tap CX chip, tap q0 slot (col 1), then q1 target
await page.locator(".chip", { hasText: "CX" }).click();
await page.locator('[data-slot="1:0"]').click();
await page.screenshot({ path: `${S}/twins-pick.png` });
await page.locator('[data-slot="1:1"]').click();
const code = await page.locator(".cm-content").innerText();
console.log("code after taps:\n" + code);
console.log("match:", await page.locator(".match").innerText());
// select the new CX and delete it with the × button, then put it back
const before = await page.locator(".lab-circuit").boundingBox();
await page.locator('.cv-op[data-op]').nth(1).dispatchEvent("pointerdown", { button: 0, clientX: 0, clientY: 0, isPrimary: true });
await page.mouse.up();
await page.screenshot({ path: `${S}/twins-selected.png` });
const after = await page.locator(".lab-circuit").boundingBox();
console.log("circuit box height stable on select:", before.height === after.height);
if (await page.locator("[data-del]").count()) {
  await page.locator("[data-del]").click();
  console.log("after delete:", (await page.locator(".cm-content").innerText()).includes("qc.cx") ? "cx still there" : "cx removed");
  await page.locator(".chip", { hasText: "CX" }).click();
  await page.locator('[data-slot="1:0"]').click();
  await page.locator('[data-slot="1:1"]').click();
}
await page.locator(".btn.primary", { hasText: "Run" }).click();
await page.waitForSelector(".win", { timeout: 60000 });
console.log("win:", await page.locator(".win h2").innerText());
await page.screenshot({ path: `${S}/twins-win.png`, fullPage: true });
console.log("errors:", errs);
await browser.close();
