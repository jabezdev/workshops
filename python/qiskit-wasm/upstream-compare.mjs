// Compares JUnit results from upstream-tests.sh: what fails only in Pyodide, grouped by area.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".toolchain", "upstream-results");
function parse(file) {
  const xml = readFileSync(join(dir, file), "utf8");
  const out = new Map();
  for (const m of xml.matchAll(/<testcase classname="([^"]*)" name="([^"]*)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const body = m[4] ?? "";
    const status = /<failure/.test(body) ? "fail" : /<error/.test(body) ? "error" : /<skipped/.test(body) ? "skip" : "pass";
    const msg = (body.match(/message="([^"]*)"/) ?? [])[1] ?? "";
    out.set(`${m[1]}::${m[2]}`, { status, msg });
  }
  return out;
}
import { readdirSync } from "node:fs";
const cp = parse("cpython.xml");
const py = new Map(readdirSync(dir).filter((f) => /^pyodide-.*\.xml$/.test(f)).flatMap((f) => [...parse(f)]));
const area = (id) => id.split(".").slice(2, 3)[0] ?? "?";
const summary = {};
const onlyPy = [];
for (const [id, r] of py) {
  const a = (summary[area(id)] ??= { pass: 0, fail: 0, skip: 0, onlyPyodideFail: 0 });
  if (r.status === "pass") a.pass++;
  else if (r.status === "skip") a.skip++;
  else {
    a.fail++;
    if (cp.get(id)?.status === "pass") { a.onlyPyodideFail++; onlyPy.push([id, r.msg.slice(0, 160)]); }
  }
}
console.table(summary);
const total = Object.values(summary).reduce((t, a) => ({ pass: t.pass + a.pass, fail: t.fail + a.fail, skip: t.skip + a.skip, only: t.only + a.onlyPyodideFail }), { pass: 0, fail: 0, skip: 0, only: 0 });
console.log(`Pyodide: ${total.pass} passed, ${total.fail} failed (${total.only} pass on CPython), ${total.skip} skipped. CPython ran ${cp.size}.`);
const byMsg = {};
for (const [id, msg] of onlyPy) (byMsg[msg.replace(/0x[0-9a-f]+|\d+/g, "#")] ??= []).push(id);
for (const [msg, ids] of Object.entries(byMsg).sort((a, b) => b[1].length - a[1].length)) {
  console.log(`\n${ids.length}× ${msg}\n   e.g. ${ids.slice(0, 3).join("\n        ")}`);
}
