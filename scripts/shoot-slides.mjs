// Screenshots every slide (all steps revealed) for review: node scripts/shoot-slides.mjs <outdir> [baseUrl]
import { chromium } from "playwright-core";
const [out, base = "http://localhost:5173"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.goto(`${base}/w/qiskit2026/slides#/1`);
await page.waitForSelector(".canvas");
const count = Number((await page.locator(".qt-bar i").innerText()).split("/")[1]);
for (let i = 1; i <= count; i++) {
  await page.goto(`${base}/w/qiskit2026/slides#/${i}`);
  await page.waitForTimeout(150);
  await page.keyboard.press("End").catch(() => {});
  await page.goto(`${base}/w/qiskit2026/slides#/${i}`);
  // reveal all steps of this slide
  for (let k = 0; k < 12; k++) {
    const before = await page.evaluate(() => location.hash);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(60);
    if ((await page.evaluate(() => location.hash)) !== before) { await page.keyboard.press("ArrowLeft"); break; }
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/slide-${String(i).padStart(2, "0")}.png` });
}
console.log(count, "slides", errs.length ? errs : "no errors");
await browser.close();
