/**
 * The circuit model shared by the parser (code → circuit), the editor (circuit → code),
 * the layout, and the JS simulator that gives instant previews before/without Python.
 * Qubit order follows Qiskit: qubit 0 is the least significant bit of a basis index.
 */

export const GATES_1Q = ["h", "x", "y", "z", "s", "sdg", "t", "tdg", "sx", "sxdg", "id"] as const;
export const GATES_1Q_PARAM = ["rx", "ry", "rz", "p"] as const;
export const GATES_2Q = ["cx", "cy", "cz", "ch", "swap"] as const;
export const GATES_3Q = ["ccx", "cswap"] as const;

export type Gate1 = (typeof GATES_1Q)[number];
export type Gate1P = (typeof GATES_1Q_PARAM)[number];
export type Gate2 = (typeof GATES_2Q)[number];
export type Gate3 = (typeof GATES_3Q)[number];

export type Op =
  | { kind: "g1"; name: Gate1; q: number }
  | { kind: "g1p"; name: Gate1P; theta: number; thetaSrc: string; q: number }
  /** Two-qubit gate. For controlled gates `a` is the control and `b` the target. */
  | { kind: "g2"; name: Gate2; a: number; b: number }
  | { kind: "g3"; name: Gate3; a: number; b: number; c: number }
  | { kind: "measure"; q: number; c: number }
  | { kind: "barrier"; qubits: number[] }
  | { kind: "reset"; q: number }
  /** A named black box (oracle) defined by the activity: a diagonal ±1 phase on its qubits. */
  | { kind: "box"; name: string; qubits: number[] };

/** Where an op came from in the source code. */
export type Src = {
  /** 0-based line index. */
  line: number;
  /** True when that line is exactly this one op, so the visual editor may move/delete it. */
  editable: boolean;
};

export type PlacedOp = { op: Op; src: Src; id: number };

export type Issue = { line: number; message: string; severity: "error" | "warning" };

export type Circuit = {
  /** Name of the circuit variable, usually `qc`. */
  name: string;
  nq: number;
  nc: number;
  /** True if `measure_all()` was used: results then live in a separate `meas` register. */
  measureAll: boolean;
  ops: PlacedOp[];
  /** Line of the `QuantumCircuit(...)` declaration. */
  declLine: number;
};

export type ParseResult = {
  circuit: Circuit | null;
  issues: Issue[];
  /** Lines that use the circuit in a way the preview can't follow (it may be incomplete). */
  opaque: number[];
};

/** A black box the activity provides: `phase[x]` is 0 or 1, the box applies (−1)^phase[x]. */
export type BoxDef = { name: string; label: string; nq: number; phase: number[] };

export const qubitsOf = (op: Op): number[] => {
  switch (op.kind) {
    case "g1": case "g1p": case "measure": case "reset": return [op.q];
    case "g2": return [op.a, op.b];
    case "g3": return [op.a, op.b, op.c];
    case "barrier": case "box": return op.qubits;
  }
};

/** Short label drawn in a gate box. */
export const gateLabel = (op: Op): string => {
  switch (op.kind) {
    case "g1": return ({ sdg: "S†", tdg: "T†", sx: "√X", sxdg: "√X†", id: "I" } as Record<string, string>)[op.name] ?? op.name.toUpperCase();
    case "g1p": return op.name === "p" ? "P" : op.name.toUpperCase()[0] + op.name.slice(1);
    default: return op.kind === "box" ? op.name : op.kind;
  }
};
