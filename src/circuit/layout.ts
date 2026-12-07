import { qubitsOf, type Circuit, type Op } from "./model";

export type Layout = {
  /** Column of each op (same order as circuit.ops). */
  at: number[];
  /** Number of columns. */
  cols: number;
  /** Columns holding only barriers are drawn narrow. */
  narrow: boolean[];
};

/** The wires an op occupies on the drawing: multi-qubit gates block everything between their qubits. */
export const spanOf = (op: Op): number[] => {
  const qs = qubitsOf(op);
  if (op.kind === "barrier" || qs.length === 1) return qs;
  const lo = Math.min(...qs), hi = Math.max(...qs);
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
};

/** As-soon-as-possible placement, like Qiskit's drawer. */
export function layout(c: Circuit): Layout {
  const free = new Array(c.nq).fill(0);
  const at: number[] = [];
  const kinds: Set<string>[] = [];
  for (const { op } of c.ops) {
    const span = spanOf(op);
    const col = Math.max(0, ...span.map((q) => free[q]));
    span.forEach((q) => (free[q] = col + 1));
    at.push(col);
    (kinds[col] ??= new Set()).add(op.kind);
  }
  const cols = Math.max(0, ...free);
  const narrow = Array.from({ length: cols }, (_, i) => !!kinds[i] && kinds[i].size === 1 && kinds[i].has("barrier"));
  return { at, cols, narrow };
}
