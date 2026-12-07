export type KernelRequest =
  | { type: "boot"; interrupt?: SharedArrayBuffer }
  | { type: "run"; id: number; code: string; ns: string; preamble?: string }
  | { type: "results"; id: number; name: string; ns: string; shots: number }
  | { type: "reset"; id: number; ns: string };

export type KernelResponse =
  | { type: "progress"; stage: string; progress: number; ms: number }
  | { type: "ready"; qiskit: string; ms: number }
  | { type: "failed"; error: string }
  | { type: "status"; id: number; status: string }
  | { type: "result"; id: number; result: any };

export type PyError = { name: string; message: string; line: number | null; hint: string; traceback: string };
export type Display = { type: "png" | "text"; data: string };
export type RunResult = { ok: boolean; value: Display | null; figures: string[]; error: PyError | null; stdout: string };
export type CircuitResults =
  | { ok: true; register: string; dist: Record<string, number>; counts: Record<string, number> | null; amps: [number, number][] | null }
  | { ok: false; error: string };
