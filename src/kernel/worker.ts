/// <reference lib="webworker" />
/**
 * Pyodide + Qiskit in a Web Worker, so the page never freezes. Everything is served from our
 * own origin (/py/), which the CDN and the browser cache.
 */
import type { KernelRequest, KernelResponse } from "./protocol";

type Py = {
  loadPackage: (names: string[], opts?: object) => Promise<unknown>;
  runPythonAsync: (code: string) => Promise<unknown>;
  pyimport: (name: string) => any;
  setInterruptBuffer: (b: Int32Array) => void;
};

const base = new URL(`${import.meta.env.BASE_URL}py/`, self.location.origin).href;
const post = (m: KernelResponse) => (self as unknown as Worker).postMessage(m);
let py: Py | null = null;
let ws: any = null;
let lazyLoaded: Promise<unknown> | null = null;
let runtime: { startup: string[]; lazy: string[]; qiskit: string } | null = null;

async function boot(interrupt?: SharedArrayBuffer) {
  const t0 = performance.now();
  const stage = (stage: string, progress: number) => post({ type: "progress", stage, progress, ms: Math.round(performance.now() - t0) });
  stage("Starting Python", 0.05);
  runtime = await (await fetch(base + "runtime.json")).json();
  const { loadPyodide } = await import(/* @vite-ignore */ base + "pyodide.mjs");
  py = (await loadPyodide({ indexURL: base, lockFileURL: base + "pyodide-lock.json" })) as Py;
  if (interrupt) py.setInterruptBuffer(new Int32Array(interrupt));
  stage("Loading NumPy, SciPy and Qiskit", 0.3);
  await py.loadPackage(runtime!.startup, { messageCallback: () => {}, errorCallback: (e: string) => console.warn(e) });
  stage("Importing Qiskit", 0.8);
  await py.runPythonAsync("import qiskit, workshop\nfrom qiskit.primitives import StatevectorSampler\nfrom qiskit.quantum_info import Statevector");
  ws = py.pyimport("workshop");
  post({ type: "ready", qiskit: runtime!.qiskit, ms: Math.round(performance.now() - t0) });
}

/** Plotting needs matplotlib, which is big: load it the first time code looks like it plots. */
const PLOTS = /plot_|\.draw\(\s*["']mpl|output\s*=\s*["']mpl|matplotlib|pyplot|plt\./;
const ensurePlots = () => (lazyLoaded ??= py!.loadPackage(runtime!.lazy, { messageCallback: () => {} }));

async function run(id: number, code: string, ns: string, preamble?: string) {
  if (PLOTS.test(code)) {
    post({ type: "status", id, status: "Loading plotting tools (first time only)…" });
    await ensurePlots();
  }
  if (preamble) ws.run_cell(preamble, ns);
  let out = JSON.parse(ws.run_cell(code, ns));
  if (!out.ok && out.error?.name === "ModuleNotFoundError" && /matplotlib|PIL|pylatexenc/.test(out.error.message)) {
    await ensurePlots();
    out = JSON.parse(ws.run_cell(code, ns));
  }
  return out;
}

self.onmessage = async (e: MessageEvent<KernelRequest>) => {
  const m = e.data;
  try {
    if (m.type === "boot") return await boot(m.interrupt);
    if (!py) throw new Error("Python isn't ready yet");
    if (m.type === "run") {
      const out = await run(m.id, m.code, m.ns, m.preamble);
      post({ type: "result", id: m.id, result: out });
    } else if (m.type === "results") {
      post({ type: "result", id: m.id, result: JSON.parse(ws.results(m.name, m.ns, m.shots)) });
    } else if (m.type === "reset") {
      ws.reset(m.ns);
      post({ type: "result", id: m.id, result: { ok: true } });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (m.type === "boot") post({ type: "failed", error: msg });
    else post({ type: "result", id: (m as { id: number }).id, result: { ok: false, error: { name: "KernelError", message: msg, hint: "", line: null, traceback: msg } } });
  }
};
