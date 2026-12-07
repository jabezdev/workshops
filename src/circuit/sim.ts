/**
 * A small exact statevector simulator for instant previews (≤ 12 qubits). Qiskit runs the
 * real thing; this only has to agree with it on the lab's circuits.
 */
import type { BoxDef, Circuit, Op } from "./model";

type M2 = [number, number, number, number, number, number, number, number]; // a b / c d, re+im pairs
const R = Math.SQRT1_2;
const cis = (t: number): [number, number] => [Math.cos(t), Math.sin(t)];

function matrix(op: Op): M2 | null {
  if (op.kind === "g1" || (op.kind === "g2" && op.name !== "swap")) {
    const name = op.kind === "g1" ? op.name : ({ cx: "x", cy: "y", cz: "z", ch: "h" } as const)[op.name as "cx"];
    switch (name) {
      case "h": return [R, 0, R, 0, R, 0, -R, 0];
      case "x": return [0, 0, 1, 0, 1, 0, 0, 0];
      case "y": return [0, 0, 0, -1, 0, 1, 0, 0];
      case "z": return [1, 0, 0, 0, 0, 0, -1, 0];
      case "s": return [1, 0, 0, 0, 0, 0, 0, 1];
      case "sdg": return [1, 0, 0, 0, 0, 0, 0, -1];
      case "t": return [1, 0, 0, 0, 0, 0, R, R];
      case "tdg": return [1, 0, 0, 0, 0, 0, R, -R];
      case "sx": return [0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5];
      case "sxdg": return [0.5, -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5];
      case "id": return [1, 0, 0, 0, 0, 0, 1, 0];
    }
  }
  if (op.kind === "g1p") {
    const h = op.theta / 2, c = Math.cos(h), s = Math.sin(h);
    switch (op.name) {
      case "rx": return [c, 0, 0, -s, 0, -s, c, 0];
      case "ry": return [c, 0, -s, 0, s, 0, c, 0];
      case "rz": { const [a, b] = cis(-h); return [a, b, 0, 0, 0, 0, a, -b]; }
      case "p": { const [a, b] = cis(op.theta); return [1, 0, 0, 0, 0, 0, a, b]; }
    }
  }
  return null;
}

export type SimState = {
  nq: number;
  re: Float64Array;
  im: Float64Array;
  /** qubit → classical bit of its final measurement. */
  meas: Map<number, number>;
  /** True when the circuit does things the preview only approximates (gates after measurement, reset). */
  approx: boolean;
};

export function simulate(c: Circuit, boxes: Record<string, BoxDef> = {}): SimState {
  const n = c.nq, N = 1 << n;
  const re = new Float64Array(N), im = new Float64Array(N);
  re[0] = 1;
  const meas = new Map<number, number>();
  const measured = new Set<number>();
  let approx = false;

  const apply1 = (m: M2, q: number, ctrl = 0) => {
    const bit = 1 << q;
    for (let i = 0; i < N; i++) {
      if (i & bit || (i & ctrl) !== ctrl) continue;
      const j = i | bit;
      const xr = re[i], xi = im[i], yr = re[j], yi = im[j];
      re[i] = m[0] * xr - m[1] * xi + m[2] * yr - m[3] * yi;
      im[i] = m[0] * xi + m[1] * xr + m[2] * yi + m[3] * yr;
      re[j] = m[4] * xr - m[5] * xi + m[6] * yr - m[7] * yi;
      im[j] = m[4] * xi + m[5] * xr + m[6] * yi + m[7] * yr;
    }
  };
  const swap = (a: number, b: number, ctrl = 0) => {
    const A = 1 << a, B = 1 << b;
    for (let i = 0; i < N; i++) {
      if ((i & ctrl) !== ctrl || !(i & A) || i & B) continue;
      const j = (i & ~A) | B;
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  };

  for (const { op } of c.ops) {
    if (op.kind !== "measure" && op.kind !== "barrier") {
      const touched = op.kind === "g1" || op.kind === "g1p" || op.kind === "reset" ? [op.q]
        : op.kind === "g2" ? [op.a, op.b] : op.kind === "g3" ? [op.a, op.b, op.c] : op.qubits;
      if (touched.some((q) => measured.has(q))) approx = true;
    }
    switch (op.kind) {
      case "g1": case "g1p": apply1(matrix(op)!, op.q); break;
      case "g2":
        if (op.name === "swap") swap(op.a, op.b);
        else apply1(matrix(op)!, op.b, 1 << op.a);
        break;
      case "g3":
        if (op.name === "ccx") apply1([0, 0, 1, 0, 1, 0, 0, 0], op.c, (1 << op.a) | (1 << op.b));
        else swap(op.b, op.c, 1 << op.a);
        break;
      case "box": {
        const def = boxes[op.name];
        if (!def) { approx = true; break; }
        for (let i = 0; i < N; i++) {
          let x = 0;
          op.qubits.forEach((q, k) => { if (i & (1 << q)) x |= 1 << k; });
          if (def.phase[x]) { re[i] = -re[i]; im[i] = -im[i]; }
        }
        break;
      }
      case "measure": meas.set(op.q, op.c); measured.add(op.q); break;
      case "reset": approx = true; break;
      case "barrier": break;
    }
  }
  return { nq: n, re, im, meas, approx };
}

export const probs = (s: SimState) => Array.from(s.re, (r, i) => r * r + s.im[i] * s.im[i]);

/** Bitstring of `width` bits, most significant first (Qiskit's order). */
export const bits = (x: number, width: number) => x.toString(2).padStart(width, "0");

/**
 * What measuring gives, as Qiskit reports it: a distribution over the classical register's
 * bitstrings. Uses the `meas` register after `measure_all()`, else the classical bits; with no
 * measurements, the distribution over all qubits ("if you measured everything").
 */
export function outcomes(c: Circuit, s: SimState): { register: string; dist: Record<string, number> } {
  const p = probs(s);
  const dist: Record<string, number> = {};
  const add = (k: string, v: number) => { if (v > 1e-12) dist[k] = (dist[k] ?? 0) + v; };
  if (s.meas.size === 0) {
    p.forEach((v, i) => add(bits(i, c.nq), v));
    return { register: "", dist };
  }
  const regBits = c.measureAll ? c.nq : c.nc;
  const offset = c.measureAll ? c.nc : 0;
  p.forEach((v, i) => {
    let x = 0;
    s.meas.forEach((cb, q) => {
      const k = cb - offset;
      if (k >= 0 && k < regBits && i & (1 << q)) x |= 1 << k;
    });
    add(bits(x, regBits), v);
  });
  return { register: c.measureAll ? "meas" : "c", dist };
}

/** Samples `shots` outcomes from a distribution (so previews look like real runs). */
export function sample(dist: Record<string, number>, shots: number, rand = Math.random): Record<string, number> {
  const keys = Object.keys(dist);
  const counts: Record<string, number> = {};
  for (let s = 0; s < shots; s++) {
    let r = rand(), k = 0;
    while (k < keys.length - 1 && (r -= dist[keys[k]]) > 0) k++;
    counts[keys[k]] = (counts[keys[k]] ?? 0) + 1;
  }
  return counts;
}

/** Total variation distance between two distributions. */
export function distance(a: Record<string, number>, b: Record<string, number>): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let d = 0;
  keys.forEach((k) => (d += Math.abs((a[k] ?? 0) - (b[k] ?? 0))));
  return d / 2;
}
