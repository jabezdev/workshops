/**
 * The page's handle on Python. One shared kernel (a Web Worker) for the whole app; each
 * activity runs in its own namespace. Boots as soon as the app opens, so Qiskit is ready by
 * the time the talk reaches the first exercise.
 */
import { useSyncExternalStore } from "react";
import type { CircuitResults, KernelRequest, KernelResponse, RunResult } from "./protocol";

export type KernelState =
  | { status: "loading"; stage: string; progress: number }
  | { status: "ready"; qiskit: string; ms: number }
  | { status: "failed"; error: string };

type Pending = { resolve: (v: any) => void; onStatus?: (s: string) => void };

class Kernel {
  state: KernelState = { status: "loading", stage: "Waiting", progress: 0 };
  private worker: Worker | null = null;
  private listeners = new Set<() => void>();
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private interrupt: Int32Array | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  boot() {
    if (this.worker) return;
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<KernelResponse>) => this.onMessage(e.data);
    this.worker.onerror = (e) => this.set({ status: "failed", error: e.message || "The Python worker crashed." });
    let sab: SharedArrayBuffer | undefined;
    if (self.crossOriginIsolated) {
      sab = new SharedArrayBuffer(4);
      this.interrupt = new Int32Array(sab);
    }
    this.post({ type: "boot", interrupt: sab });
  }

  private set(s: KernelState) {
    this.state = s;
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private onMessage(m: KernelResponse) {
    switch (m.type) {
      case "progress": this.set({ status: "loading", stage: m.stage, progress: m.progress }); break;
      case "ready": this.set({ status: "ready", qiskit: m.qiskit, ms: m.ms }); break;
      case "failed": this.set({ status: "failed", error: m.error }); break;
      case "status": this.pending.get(m.id)?.onStatus?.(m.status); break;
      case "result": {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        p?.resolve(m.result);
        break;
      }
    }
  }

  private post(m: KernelRequest) { this.worker!.postMessage(m); }

  private ready(): Promise<void> {
    if (this.state.status === "ready") return Promise.resolve();
    return new Promise((resolve, reject) => {
      const un = this.subscribe(() => {
        if (this.state.status === "ready") { un(); resolve(); }
        if (this.state.status === "failed") { un(); reject(new Error(this.state.error)); }
      });
    });
  }

  /** Requests run one at a time, in order (Python is single-threaded anyway). */
  private call<T>(make: (id: number) => KernelRequest, onStatus?: (s: string) => void): Promise<T> {
    this.boot();
    const job = this.queue.then(async () => {
      await this.ready();
      if (this.interrupt) Atomics.store(this.interrupt, 0, 0);
      const id = this.nextId++;
      return new Promise<T>((resolve) => {
        this.pending.set(id, { resolve, onStatus });
        this.post(make(id));
      });
    });
    this.queue = job.catch(() => {});
    return job;
  }

  run(code: string, ns: string, opts: { preamble?: string; onStatus?: (s: string) => void } = {}) {
    return this.call<RunResult>((id) => ({ type: "run", id, code, ns, preamble: opts.preamble }), opts.onStatus);
  }

  results(ns: string, name = "qc", shots = 1000) {
    return this.call<CircuitResults>((id) => ({ type: "results", id, name, ns, shots }));
  }

  reset(ns: string) {
    return this.call<{ ok: boolean }>((id) => ({ type: "reset", id, ns }));
  }

  /** Stops a running cell with KeyboardInterrupt (needs cross-origin isolation). */
  stop() {
    if (this.interrupt) Atomics.store(this.interrupt, 0, 2);
  }
}

export const kernel = new Kernel();

export function useKernel(): KernelState {
  return useSyncExternalStore(kernel.subscribe, () => kernel.state);
}
