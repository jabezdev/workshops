// Tiny static server for the browser test. Mirrors production: everything same-origin,
// cross-origin isolated (COOP/COEP), Pyodide self-hosted. Pyodide packages that aren't in
// node_modules/pyodide are fetched from jsDelivr once and cached in .toolchain/pyodide-cache,
// just as we'll self-host them on learn.jabez.dev later.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, stat, readdir } from "node:fs/promises";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(here, "..");
const versions = Object.fromEntries(
  (await readFile(join(pkgRoot, "versions.env"), "utf8"))
    .split("\n").filter((l) => /^\w+=/.test(l)).map((l) => l.split("=")),
);
const cacheDir = join(pkgRoot, "..", "..", ".toolchain", "pyodide-cache", versions.PYODIDE_VERSION);
const cdn = `https://cdn.jsdelivr.net/pyodide/v${versions.PYODIDE_VERSION}/full/`;
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".zip": "application/zip", ".whl": "application/zip" };

const exists = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };

// PyPI pins ("rustworkx==0.18.1") → a wheel filename that runs in Pyodide, cached locally.
const pypiCache = join(cacheDir, "..", "pypi");
async function pypiWheel(pin) {
  const [name, version] = pin.split("==");
  const meta = await (await fetch(`https://pypi.org/pypi/${name}/${version}/json`)).json();
  const ok = (f) => f.endsWith("none-any.whl") || f.includes("pyemscripten_2026_0_wasm32");
  const file = meta.urls.find((u) => ok(u.filename) && u.filename.includes("emscripten")) ?? meta.urls.find((u) => ok(u.filename));
  if (!file) throw new Error(`no Pyodide-compatible wheel for ${pin}`);
  const cached = join(pypiCache, file.filename);
  if (!(await exists(cached))) {
    await mkdir(pypiCache, { recursive: true });
    await writeFile(cached, Buffer.from(await (await fetch(file.url)).arrayBuffer()));
  }
  return file.filename;
}

async function dynamic(path) {
  if (path === "/dist/wheel.txt") {
    return (await readdir(join(pkgRoot, "dist"))).find((f) => f.startsWith("qiskit-") && f.endsWith(".whl"));
  }
  if (path === "/wheels/index.json") {
    const rt = JSON.parse(await readFile(join(pkgRoot, "runtime.json"), "utf8"));
    const pins = [...rt.pypi, ...rt.pypi_lazy];
    return JSON.stringify(Object.fromEntries(await Promise.all(pins.map(async (p) => [p, await pypiWheel(p)]))));
  }
  return null;
}

async function resolve(path) {
  if (path.startsWith("/wheels/")) return join(pypiCache, path.slice("/wheels/".length));
  if (path === "/" || path === "/index.html") return join(here, "index.html");
  if (path === "/runtime.json") return join(pkgRoot, "runtime.json");
  if (path.startsWith("/dist/")) return join(pkgRoot, path);
  if (path.startsWith("/pyodide/")) {
    const name = path.slice("/pyodide/".length);
    const local = join(pkgRoot, "node_modules", "pyodide", name);
    if (await exists(local)) return local;
    const cached = join(cacheDir, name);
    if (!(await exists(cached))) {
      const res = await fetch(cdn + name);
      if (!res.ok) return null;
      await mkdir(dirname(cached), { recursive: true });
      await writeFile(cached, Buffer.from(await res.arrayBuffer()));
    }
    return cached;
  }
  return null;
}

// Optional network shaping, done server-side so it also applies to Web Worker requests
// (CDP network emulation only covers the page). One shared bandwidth budget, like a single link.
function shaper(throttle) {
  if (!throttle) return async (res, data) => res.end(data);
  const bytesPerMs = (throttle.mbps * 1e6) / 8 / 1000;
  let free = 0; // time (ms) at which the link is next idle
  return async (res, data) => {
    await new Promise((r) => setTimeout(r, throttle.latency));
    const begin = Math.max(Date.now(), free);
    free = begin + data.length / bytesPerMs;
    await new Promise((r) => setTimeout(r, free - Date.now()));
    res.end(data);
  };
}

export function start(port = 0, throttle = null) {
  const send = shaper(throttle);
  const server = createServer(async (req, res) => {
    const path = normalize(new URL(req.url, "http://x").pathname);
    if (path.includes("..")) return res.writeHead(403).end();
    const body = await dynamic(path);
    if (body != null) return res.writeHead(200, { "Content-Type": "text/plain", "Cross-Origin-Resource-Policy": "same-origin" }).end(body);
    const file = await resolve(path);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
      // Production-like: the page revalidates, versioned runtime files are immutable.
      "Cache-Control": file.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable",
    });
    await send(res, await readFile(file));
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start(Number(process.env.PORT ?? 8787));
  console.log(`http://127.0.0.1:${s.address().port}/`);
}
