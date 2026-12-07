// Runs Qiskit's own tests inside Pyodide in chunks of files, one Node process per chunk.
// A test that hard-crashes the wasm runtime (e.g. a stack overflow in a 10,000-deep stress
// test) is recorded in upstream-crashers.txt, deselected, and its chunk re-run, so one
// crash never hides the rest of the results.
// Usage: node upstream-pyodide.mjs [area ...]   (default: all areas in upstream-tests.sh)
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const versions = Object.fromEntries(readFileSync(join(here, "versions.env"), "utf8").split("\n").filter((l) => /^\w+=/.test(l)).map((l) => l.split("=")));
const tc = join(here, "..", "..", ".toolchain");
const src = join(tc, "src", `qiskit-${versions.QISKIT_VERSION}`);
const out = join(tc, "upstream-results");
mkdirSync(out, { recursive: true });
const crashFile = join(here, "upstream-crashers.txt");
const crashers = new Set(existsSync(crashFile) ? readFileSync(crashFile, "utf8").split("\n").filter((l) => l && !l.startsWith("#")) : []);
const saveCrashers = () => writeFileSync(crashFile, "# Upstream tests that crash the Pyodide runtime (auto-maintained by upstream-pyodide.mjs)\n" + [...crashers].sort().join("\n") + "\n");

const AREAS = "circuit compiler converters dagcircuit passmanager primitives providers qasm2 qasm3 qpy quantum_info result synthesis transpiler visualization".split(" ");
const areas = process.argv.slice(2).length ? process.argv.slice(2) : AREAS;
const CHUNK = 12;

function testFiles(dir) {
  return readdirSync(dir).sort().flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return testFiles(p);
    return /^test_.*\.py$/.test(f) ? [p] : [];
  });
}

for (const area of areas) {
  const files = testFiles(join(src, "test", "python", area)).map((f) => relative(src, f));
  for (let i = 0; i < files.length; i += CHUNK) {
    const chunk = files.slice(i, i + CHUNK);
    const name = `pyodide-${area}-${String(i / CHUNK).padStart(3, "0")}`;
    for (let attempt = 0; attempt < 20; attempt++) {
      const deselect = [...crashers].filter((c) => chunk.some((f) => c.startsWith(f + "::"))).flatMap((c) => ["--deselect", c]);
      const r = spawnSync("node", ["upstream-tests.mjs", "-vv", "-W", "ignore::DeprecationWarning", ...deselect], {
        cwd: here, encoding: "utf8", maxBuffer: 1 << 30,
        env: { ...process.env, UPSTREAM_SRC: src, UPSTREAM_OUT: join(out, `${name}.xml`), UPSTREAM_DIRS: "", UPSTREAM_FILES: chunk.join(" ") },
      });
      const log = (r.stdout ?? "") + (r.stderr ?? "");
      writeFileSync(join(out, `${name}.log`), log);
      const crashed = /Pyodide has suffered a fatal error/.test(log) || r.signal != null;
      if (!crashed) {
        console.log(`${name}: ${log.trim().split("\n").pop()}`);
        break;
      }
      const ids = [...log.matchAll(/^(test\/python\/\S+::\S+)(?= )/gm)].map((m) => m[1]);
      const last = ids.at(-1);
      if (!last || crashers.has(last)) { console.log(`${name}: crashed, couldn't isolate the test`); break; }
      crashers.add(last);
      saveCrashers();
      console.log(`${name}: crash in ${last}, deselecting and re-running`);
    }
  }
}
