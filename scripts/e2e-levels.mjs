// Plays every level with its intended solution on a phone viewport and checks the badge unlocks.
// Needs the dev server: npm run dev, then node scripts/e2e-levels.mjs [baseUrl]
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:5173";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));

const H = (qs) => qs.map((q) => `qc.h(${q})`).join("\n");
const cases = {
  coin: ["qc = QuantumCircuit(1)\nqc.h(0)\nqc.measure_all()"],
  twins: ["qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\nqc.measure_all()"],
  cancel: ["qc = QuantumCircuit(1)\nqc.h(0)\nqc.z(0)\nqc.h(0)\nqc.measure_all()"],
  order: ["qc = QuantumCircuit(2)\nqc.x(0)\nqc.measure_all()", "qc = QuantumCircuit(2)\nqc.x(1)\nqc.measure_all()"],
  crack: [`qc = QuantumCircuit(4)\n${H([0, 1, 2, 3])}\nqc.append(secret_box, [0, 1, 2, 3])\nqc.h(range(4))\nqc.measure_all()`],
  team: ["qc = QuantumCircuit(5)\nqc.h(0)\nfor i in range(4):\n    qc.cx(i, i + 1)\nqc.measure_all()"],
  bell: ["qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\nqc.x(1)\nqc.measure_all()", "qc = QuantumCircuit(2)\nqc.h(0)\nqc.z(0)\nqc.cx(0, 1)\nqc.measure_all()"],
  mystery: [],
  // Challenges: no live preview, so only a Qiskit run can pass them.
  die: ["qc = QuantumCircuit(2)\nqc.h(0)\nqc.h(1)\nqc.measure_all()"],
  heads: ["qc = QuantumCircuit(2)\nqc.x(1)\nqc.h(0)\nqc.measure_all()"],
  skip: ["qc = QuantumCircuit(3)\nqc.h(0)\nqc.cx(0, 2)\nqc.measure_all()"],
  opposites: ["qc = QuantumCircuit(3)\nqc.h(0)\nqc.cx(0, 1)\nqc.cx(0, 2)\nqc.x(0)\nqc.measure_all()"],
  parity: ["qc = QuantumCircuit(3)\nqc.h(0)\nqc.h(1)\nqc.cx(0, 2)\nqc.cx(1, 2)\nqc.measure_all()"],
  loaded: ["from math import pi\nqc = QuantumCircuit(1)\nqc.ry(pi/3, 0)\nqc.measure_all()"],
  "loaded-twins": ["from math import pi\nqc = QuantumCircuit(2)\nqc.ry(pi/3, 0)\nqc.cx(0, 1)\nqc.measure_all()"],
};
const BLIND = new Set(["die", "heads", "skip", "opposites", "parity", "loaded", "loaded-twins"]);

let fails = 0;
await page.goto(`${base}/w/qiskit2026`);
await page.waitForSelector(".kpill.ready", { timeout: 120000 });
const setCode = async (code) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  // insertText avoids auto-indent and bracket closing
  await page.keyboard.insertText(code);
};
const run = async () => {
  await page.locator(".run-row .btn.primary").click();
  await page.waitForFunction(() => !document.querySelector(".run-row .btn.primary")?.hasAttribute("disabled"), null, { timeout: 60000 });
};

for (const [id, codes] of Object.entries(cases)) {
  await page.goto(`${base}/w/qiskit2026/lab/${id}`);
  await page.waitForSelector(".cv");
  for (const code of codes) {
    await setCode(code);
    if (BLIND.has(id)) {
      // Before running, a challenge must not reveal the result: no filled bars, no "matches" hint.
      const leaks = await page.evaluate(() => [...document.querySelectorAll(".lab-results .bar-fill")].filter((e) => parseFloat(e.style.height) > 0).length
        + (document.querySelector(".lab-results .match.yes") ? 1 : 0) + (document.querySelector(".lab-bloch") ? 1 : 0));
      if (leaks) { console.log(`  ${id}: preview leaked before running`); fails++; }
    }
    await run();
  }
  if (id === "crack") {
    const secret = await page.evaluate(() => Number(localStorage.getItem("qiskit2026:secret")).toString(2).padStart(4, "0"));
    const shown = await page.locator(".bar:not(.zero) .bar-k").allInnerTexts();
    await page.locator("#secret").fill(secret);
    await page.locator(".answer .btn.primary").click();
    console.log(`  crack: secret ${secret}, Qiskit showed ${shown.join(",")}`);
  }
  if (id === "mystery") {
    const kinds = await page.evaluate(() => JSON.parse(localStorage.getItem("qiskit2026:mysteries")).kinds);
    for (const [i, box] of ["box_a", "box_b", "box_c"].entries()) {
      await setCode(`qc = QuantumCircuit(3)\nqc.h(range(3))\nqc.append(${box}, [0, 1, 2])\nqc.h(range(3))\nqc.measure_all()`);
      await run();
      const shown = await page.locator(".bar:not(.zero) .bar-k").allInnerTexts();
      const label = shown.length === 1 && shown[0] === "000" ? "constant" : "balanced";
      if (label !== kinds[i]) console.log(`  mystery ${box}: algorithm says ${label}, truth ${kinds[i]}`);
      await page.locator(".mystery-row").nth(i).locator(".seg", { hasText: label }).click();
    }
    await page.locator(".answer .btn.primary").click();
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) console.log(`  ${id}: page is ${overflow}px wider than the phone screen`);
  const won = await page.locator(".win").count();
  console.log(`${won ? "PASS" : "FAIL"} ${id}`);
  if (!won) { fails++; await page.screenshot({ path: `fail-${id}.png`, fullPage: true }); }
}
console.log(errs.length ? errs : "no page errors", fails ? `${fails} failed` : "all passed");
await browser.close();
process.exit(fails ? 1 : 0);
