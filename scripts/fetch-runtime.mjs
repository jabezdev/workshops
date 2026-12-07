// Assembles the self-hosted Python runtime into public/py/ (served same-origin, cached by the CDN):
//   - Pyodide core from node_modules/pyodide
//   - the Pyodide packages we need (and their dependencies), downloaded once from jsDelivr
//     into .toolchain/pyodide-cache/<version>/ and copied from there
//   - our Qiskit wheel (python/qiskit-wasm/dist) and pinned PyPI wheels
//   - python/workshop (the helper package) as a zip
// Our own wheels are added to pyodide-lock.json, so the kernel loads everything with one
// `loadPackage` call and never needs micropip or PyPI at runtime.
import { readFile, writeFile, mkdir, copyFile, readdir, stat, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasmDir = join(root, "python", "qiskit-wasm");
const env = Object.fromEntries((await readFile(join(wasmDir, "versions.env"), "utf8"))
  .split("\n").filter((l) => /^\w+=/.test(l)).map((l) => l.split("=")));
const PYODIDE = env.PYODIDE_VERSION;
const out = join(root, "public", "py");
const cache = join(root, ".toolchain", "pyodide-cache", PYODIDE);
const pypiCache = join(root, ".toolchain", "pyodide-cache", "pypi");
const cdn = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE}/full/`;
const exists = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Packages loaded at startup and lazily (first plot). Everything else is left out. */
const STARTUP = ["numpy", "scipy", "typing-extensions", "qiskit", "workshop"];
const LAZY = ["matplotlib", "pillow", "pylatexenc"];

// Pinned PyPI wheels that aren't in the Pyodide distribution.
const PYPI = {
  rustworkx: { pin: "0.18.1", depends: ["numpy"], imports: ["rustworkx"] },
  dill: { pin: "0.4.1", depends: [], imports: ["dill"] },
  stevedore: { pin: "5.10.0", depends: [], imports: ["stevedore"] },
  pylatexenc: { pin: "2.11", depends: [], imports: ["pylatexenc"] },
};

const npmPyodide = join(root, "node_modules", "pyodide");
const pkgVersion = JSON.parse(await readFile(join(npmPyodide, "package.json"), "utf8")).version;
if (pkgVersion !== PYODIDE) throw new Error(`node_modules/pyodide is ${pkgVersion}, versions.env pins ${PYODIDE}`);

await mkdir(out, { recursive: true });
for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) {
  await copyFile(join(npmPyodide, f), join(out, f));
}
const lock = JSON.parse(await readFile(join(npmPyodide, "pyodide-lock.json"), "utf8"));

async function pypiWheel(name, version) {
  const meta = await (await fetch(`https://pypi.org/pypi/${name}/${version}/json`)).json();
  const ok = (f) => f.endsWith("none-any.whl") || f.includes("pyemscripten_2026_0_wasm32");
  const file = meta.urls.find((u) => ok(u.filename) && u.filename.includes("emscripten")) ?? meta.urls.find((u) => ok(u.filename));
  if (!file) throw new Error(`no Pyodide-compatible wheel for ${name}==${version}`);
  const cached = join(pypiCache, file.filename);
  if (!(await exists(cached))) {
    console.log(`  fetch ${file.filename}`);
    await mkdir(pypiCache, { recursive: true });
    await writeFile(cached, Buffer.from(await (await fetch(file.url)).arrayBuffer()));
  }
  return cached;
}

const addEntry = async (name, path, { version, depends, imports, type = "package" }) => {
  const buf = await readFile(path);
  const file_name = path.split("/").pop();
  await writeFile(join(out, file_name), buf);
  lock.packages[name] = {
    name, version, file_name, install_dir: "site", sha256: sha256(buf), package_type: type,
    imports, depends, unvendored_tests: false, shared_library: false,
  };
};

for (const [name, p] of Object.entries(PYPI)) {
  await addEntry(name, await pypiWheel(name, p.pin), { version: p.pin, depends: p.depends, imports: p.imports });
}
// The Qiskit wheel takes a Rust + Emscripten toolchain to build (./build.sh), so it is published once
// per version as a GitHub release asset (tag qiskit-wasm-<version>) and downloaded when missing.
// That is how CI and fresh clones get it.
const qiskitWheel = async () => {
  const dir = join(wasmDir, "dist");
  await mkdir(dir, { recursive: true });
  const local = (await readdir(dir)).find((f) => f.startsWith(`qiskit-${env.QISKIT_VERSION}-`) && f.endsWith(".whl"));
  if (local) return local;
  const repo = process.env.GITHUB_REPOSITORY ?? "jabezdev/workshops";
  const tag = `qiskit-wasm-${env.QISKIT_VERSION}`;
  const auth = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { headers: auth });
  if (!res.ok) throw new Error(`no Qiskit wheel in python/qiskit-wasm/dist and no release ${tag} on ${repo} (${res.status}); run ./build.sh there`);
  const asset = (await res.json()).assets.find((a) => a.name.endsWith(".whl"));
  if (!asset) throw new Error(`release ${tag} has no .whl asset`);
  console.log(`  fetch ${asset.name} (release ${tag})`);
  const dl = await fetch(asset.browser_download_url);
  if (!dl.ok) throw new Error(`${dl.status} downloading ${asset.name}`);
  await writeFile(join(dir, asset.name), Buffer.from(await dl.arrayBuffer()));
  return asset.name;
};
const qWheel = await qiskitWheel();
await addEntry("qiskit", join(wasmDir, "dist", qWheel), {
  version: env.QISKIT_VERSION, depends: ["numpy", "scipy", "rustworkx", "dill", "stevedore", "typing-extensions"], imports: ["qiskit"],
});

// The helper package, zipped as a wheel-shaped archive (pure Python, no metadata needed by loadPackage).
const wsDir = join(root, "python");
const wsWheel = join(cache, "..", "workshop-0.0.0-py3-none-any.whl");
await rm(wsWheel, { force: true });
await mkdir(dirname(wsWheel), { recursive: true });
execFileSync("python3", ["-c", `
import zipfile, pathlib, sys
src = pathlib.Path(sys.argv[1]); out = sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted((src / "workshop").rglob("*.py")):
        z.write(p, p.relative_to(src).as_posix())
    d = "workshop-0.0.0.dist-info/"
    z.writestr(d + "METADATA", "Metadata-Version: 2.1\\nName: workshop\\nVersion: 0.0.0\\n")
    z.writestr(d + "WHEEL", "Wheel-Version: 1.0\\nGenerator: workshops\\nRoot-Is-Purelib: true\\nTag: py3-none-any\\n")
    z.writestr(d + "RECORD", "")
`, wsDir, wsWheel]);
await addEntry("workshop", wsWheel, { version: "0.0.0", depends: ["qiskit"], imports: ["workshop"] });

// Dependency closure of what we load, then download Pyodide's own packages.
const need = new Set();
const visit = (n) => { if (need.has(n)) return; const p = lock.packages[n]; if (!p) throw new Error(`unknown package ${n}`); need.add(n); p.depends.forEach(visit); };
[...STARTUP, ...LAZY].forEach(visit);
await mkdir(cache, { recursive: true });
let bytes = 0;
for (const n of need) {
  const p = lock.packages[n];
  if (Object.hasOwn(PYPI, n) || n === "qiskit" || n === "workshop") { bytes += (await stat(join(out, p.file_name))).size; continue; }
  const cached = join(cache, p.file_name);
  if (!(await exists(cached))) {
    console.log(`  fetch ${p.file_name}`);
    const res = await fetch(cdn + p.file_name);
    if (!res.ok) throw new Error(`${res.status} for ${p.file_name}`);
    await writeFile(cached, Buffer.from(await res.arrayBuffer()));
  }
  await copyFile(cached, join(out, p.file_name));
  bytes += (await stat(cached)).size;
}
lock.packages = Object.fromEntries([...need].sort().map((n) => [n, lock.packages[n]]));
await writeFile(join(out, "pyodide-lock.json"), JSON.stringify(lock));
await writeFile(join(out, "runtime.json"), JSON.stringify({ pyodide: PYODIDE, qiskit: env.QISKIT_VERSION, startup: STARTUP, lazy: LAZY }, null, 2));
console.log(`runtime: Pyodide ${PYODIDE}, Qiskit ${env.QISKIT_VERSION}, ${need.size} packages, ${(bytes / 1e6).toFixed(1)} MB → public/py/`);
