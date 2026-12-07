import { describe, expect, it } from "vitest";
import { parseCircuit } from "./parse";
import { outcomes, simulate } from "./sim";
import { deleteOp, indexForColumn, insertOp } from "./edit";
import { layout } from "./layout";

const dist = (code: string, boxes = {}) => {
  const r = parseCircuit(code, { boxes: Object.fromEntries(Object.entries(boxes).map(([k, v]: any) => [k, { nq: v.nq }])) });
  const s = simulate(r.circuit!, boxes);
  const o = outcomes(r.circuit!, s).dist;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
};

describe("parse + simulate", () => {
  it("bell with measure_all", () => {
    expect(dist("from qiskit import QuantumCircuit\nqc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\nqc.measure_all()")).toEqual({ "00": 0.5, "11": 0.5 });
  });
  it("bit order: x on qubit 0 gives 01", () => {
    expect(dist("qc = QuantumCircuit(2, 2)\nqc.x(0)\nqc.measure([0, 1], [0, 1])")).toEqual({ "01": 1 });
  });
  it("interference", () => {
    expect(dist("qc = QuantumCircuit(1)\nqc.h(0)\nqc.z(0)\nqc.h(0)\nqc.measure_all()")).toEqual({ "1": 1 });
    expect(dist("qc = QuantumCircuit(1)\nqc.h(0)\nqc.h(0)\nqc.measure_all()")).toEqual({ "0": 1 });
  });
  it("loops and broadcasting (GHZ)", () => {
    expect(dist("qc = QuantumCircuit(4)\nqc.h(0)\nfor i in range(3):\n    qc.cx(i, i + 1)\nqc.measure_all()")).toEqual({ "0000": 0.5, "1111": 0.5 });
    expect(dist("qc = QuantumCircuit(3)\nqc.h([0, 1, 2])\nqc.measure_all()")["101"]).toBe(0.125);
  });
  it("rotations with pi", () => {
    expect(dist("from math import pi\nqc = QuantumCircuit(1)\nqc.rx(pi, 0)\nqc.measure_all()")).toEqual({ "1": 1 });
    expect(dist("qc = QuantumCircuit(1)\nqc.ry(np.pi/2, 0)\nqc.measure_all()")).toEqual({ "0": 0.5, "1": 0.5 });
  });
  it("bernstein-vazirani with a phase box", () => {
    const secret = 0b1011;
    const phase = Array.from({ length: 16 }, (_, x) => { let v = x & secret, p = 0; while (v) { p ^= v & 1; v >>= 1; } return p; });
    const code = "qc = QuantumCircuit(4)\nqc.h(range(4))\nqc.append(secret_box, [0, 1, 2, 3])\nqc.h(range(4))\nqc.measure_all()";
    expect(dist(code, { secret_box: { name: "secret_box", label: "Secret", nq: 4, phase } })).toEqual({ "1011": 1 });
  });
  it("friendly errors", () => {
    const r = parseCircuit("qc = QuantumCircuit(2)\nqc.h(2)");
    expect(r.issues[0].message).toMatch(/no qubit 2/);
    expect(parseCircuit("qc = QuantumCircuit(2)\nqc.measure(0, 0)").issues[0].message).toMatch(/no classical bits/);
    expect(parseCircuit("qc = QuantumCircuit(2)\nqc.cx(1, 1)").issues[0].message).toMatch(/different/);
  });
  it("opaque lines", () => {
    expect(parseCircuit("qc = QuantumCircuit(2)\nqc.compose(other, inplace=True)").opaque).toEqual([1]);
    expect(parseCircuit("qc = QuantumCircuit(2)\nprint(qc)\nresult = sampler.run([qc]).result()").opaque).toEqual([]);
  });
});

describe("edit", () => {
  const code = "qc = QuantumCircuit(2)\nqc.h(0)\n# ✏️ your line here\nqc.measure_all()";
  it("inserts after the previous op and deletes", () => {
    const p = parseCircuit(code);
    const e = insertOp(code, p, { kind: "g2", name: "cx", a: 0, b: 1 }, 1)!;
    expect(e.code).toBe("qc = QuantumCircuit(2)\nqc.h(0)\n# ✏️ your line here\nqc.cx(0, 1)\nqc.measure_all()");
    const p2 = parseCircuit(e.code);
    expect(deleteOp(e.code, p2, p2.circuit!.ops[0].id)!.code).toBe("qc = QuantumCircuit(2)\n# ✏️ your line here\nqc.cx(0, 1)\nqc.measure_all()");
    const withBlank = "qc = QuantumCircuit(1)\n# ✏️ here\n\nqc.measure_all()";
    expect(insertOp(withBlank, parseCircuit(withBlank), { kind: "g1", name: "h", q: 0 }, 0)!.code).toBe("qc = QuantumCircuit(1)\n# ✏️ here\nqc.h(0)\nqc.measure_all()");
  });
  it("inserts after a loop, not inside it", () => {
    const c = "qc = QuantumCircuit(3)\nfor i in range(2):\n    qc.h(i)\nqc.measure_all()";
    const p = parseCircuit(c);
    expect(insertOp(c, p, { kind: "g1", name: "x", q: 2 }, 2)!.code).toBe("qc = QuantumCircuit(3)\nfor i in range(2):\n    qc.h(i)\nqc.x(2)\nqc.measure_all()");
  });
  it("column → index", () => {
    const p = parseCircuit("qc = QuantumCircuit(2)\nqc.h(0)\nqc.h(1)\nqc.cx(0, 1)");
    const L = layout(p.circuit!);
    expect(L.at).toEqual([0, 0, 1]);
    expect(indexForColumn(L.at, 1)).toBe(2);
    expect(indexForColumn(L.at, 0)).toBe(0);
  });
});
