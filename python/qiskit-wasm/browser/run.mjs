// Loads browser/index.html in headless Chromium and reports load timings.
// Profiles: "desktop" (no throttling) and "phone" (4× CPU slowdown, 12 Mbps / 70 ms network,
// uncompressed; Cloudflare's brotli will make real transfers smaller).
// Each profile runs cold (empty cache) then warm (HTTP cache primed, as the service worker will be).
// Usage: node browser/run.mjs [--screenshot out.png]
import { chromium } from "playwright-core";
import { start } from "./serve.mjs";

const CHROME = process.env.CHROME ?? "/usr/bin/chromium";
const screenshotAt = process.argv.indexOf("--screenshot");
const prime = await start(0);
const primeUrl = `http://127.0.0.1:${prime.address().port}/`;

// Prime the server's local cache so CDN download time doesn't count as our load time.
{
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage();
  await page.goto(primeUrl);
  const r = await page.evaluate(() => window.__result);
  await browser.close();
  prime.close();
  if (!r.ok) { console.error(r.error); process.exit(1); }
}

const profiles = {
  desktop: null,
  phone: { cpu: 4, net: { latency: 70, mbps: 12 } },
};

const rows = [];
let failed = false;
for (const [name, p] of Object.entries(profiles)) {
  const server = await start(0, p?.net);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext(name === "phone" ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {});
  for (const run of ["cold", "warm"]) {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
    if (run === "cold") await cdp.send("Network.clearBrowserCache");
    if (p) await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
    let bytes = 0;
    page.on("requestfinished", async (req) => { try { bytes += (await req.sizes()).responseBodySize; } catch {} });
    await page.goto(url);
    const r = await page.evaluate(() => window.__result);
    const mem = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
    if (!r.ok) { console.error(name, run, r.error); failed = true; }
    rows.push({ profile: name, run, ok: r.ok, isolated: r.isolated, MB: (bytes / 1e6).toFixed(1), jsHeapMB: mem && (mem / 1e6).toFixed(0), ...Object.fromEntries((r.marks ?? []).map((m) => [m.label, (m.ms / 1000).toFixed(1) + "s"])) });
    if (screenshotAt > 0 && name === "phone" && run === "warm") await page.screenshot({ path: process.argv[screenshotAt + 1], fullPage: true });
    await page.close();
  }
  await browser.close();
  server.close();
}
console.table(rows);
process.exit(failed ? 1 : 0);
