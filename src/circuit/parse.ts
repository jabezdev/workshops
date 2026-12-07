/**
 * Reads the Qiskit code students write and extracts the circuit, instantly and without Python.
 * It understands the subset used in the lab: `QuantumCircuit(n[, m])`, gate calls with literal or
 * simple arithmetic arguments (incl. `pi`), list broadcasting, `measure`/`measure_all`/`barrier`,
 * `for i in range(...)` loops, and `qc.append(box, qubits)` for activity-provided black boxes.
 * Everything else is left to Python: lines that touch the circuit in other ways are reported
 * as `opaque` so the UI can say the preview may be incomplete.
 */
import {
  GATES_1Q, GATES_1Q_PARAM, GATES_2Q, GATES_3Q,
  type Circuit, type Gate1, type Issue, type Op, type ParseResult, type PlacedOp,
} from "./model";

type Val = number | number[];
type Env = Record<string, Val>;

class ExprError extends Error {}

/* ───────────── a tiny expression evaluator ───────────── */

const TOKEN = /\s*(\d+\.\d*|\.\d+|\d+(?:e[+-]?\d+)?|[A-Za-z_][\w.]*|\/\/|\*\*|[-+*/%(),[\]])/y;

function tokenize(s: string): string[] {
  const out: string[] = [];
  TOKEN.lastIndex = 0;
  let i = 0;
  while (i < s.length) {
    if (/^\s*$/.test(s.slice(i))) break;
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(s);
    if (!m) throw new ExprError(`can't read "${s.slice(i).trim()}"`);
    out.push(m[1]);
    i = TOKEN.lastIndex;
  }
  return out;
}

const CONSTS: Record<string, number> = { pi: Math.PI, "np.pi": Math.PI, "math.pi": Math.PI, "numpy.pi": Math.PI };

function evaluate(src: string, env: Env): Val {
  const t = tokenize(src);
  let p = 0;
  const peek = () => t[p];
  const eat = (x?: string) => {
    const v = t[p];
    if (x !== undefined && v !== x) throw new ExprError(`expected "${x}"`);
    p++;
    return v;
  };
  const num = (v: Val): number => {
    if (typeof v !== "number") throw new ExprError("expected a number, got a list");
    return v;
  };
  const expr = (): Val => {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = eat();
      const r = term();
      if (op === "+" && Array.isArray(v) && Array.isArray(r)) v = [...v, ...r];
      else v = op === "+" ? num(v) + num(r) : num(v) - num(r);
    }
    return v;
  };
  const term = (): Val => {
    let v = unary();
    while (["*", "/", "//", "%"].includes(peek())) {
      const op = eat();
      const r = num(unary());
      const l = num(v);
      v = op === "*" ? l * r : op === "/" ? l / r : op === "//" ? Math.floor(l / r) : ((l % r) + r) % r;
    }
    return v;
  };
  const unary = (): Val => {
    if (peek() === "-") { eat(); return -num(unary()); }
    if (peek() === "+") { eat(); return num(unary()); }
    return power();
  };
  const power = (): Val => {
    const v = atom();
    if (peek() === "**") { eat(); return num(v) ** num(unary()); }
    return v;
  };
  const args = (): Val[] => {
    eat("(");
    const out: Val[] = [];
    while (peek() !== ")") {
      out.push(expr());
      if (peek() === ",") eat(); else break;
    }
    eat(")");
    return out;
  };
  const atom = (): Val => {
    const tok = peek();
    if (tok === undefined) throw new ExprError("unexpected end");
    if (tok === "(") { eat(); const v = expr(); eat(")"); return v; }
    if (tok === "[") {
      eat();
      const out: number[] = [];
      while (peek() !== "]") {
        out.push(num(expr()));
        if (peek() === ",") eat(); else break;
      }
      eat("]");
      return out;
    }
    if (/^[\d.]/.test(tok)) { eat(); return Number(tok); }
    eat();
    if (tok in CONSTS) return CONSTS[tok];
    if (tok === "range" || tok === "list") {
      const a = args().map(num);
      if (tok === "list") throw new ExprError("list(...) not supported");
      const [start, stop, step = 1] = a.length === 1 ? [0, a[0]] : a;
      if (!step) throw new ExprError("range step is 0");
      const out: number[] = [];
      for (let i = start; step > 0 ? i < stop : i > stop; i += step) out.push(i);
      return out;
    }
    if (tok === "len") { const [v] = args(); if (!Array.isArray(v)) throw new ExprError("len of a number"); return v.length; }
    if (tok in env) return env[tok];
    throw new ExprError(`unknown name "${tok}"`);
  };
  const v = expr();
  if (p !== t.length) throw new ExprError(`unexpected "${t[p]}"`);
  return v;
}

/** Splits a call's argument string at top-level commas. Keyword arguments come back as [name, value]. */
function splitArgs(s: string): { pos: string[]; kw: Record<string, string> } {
  const parts: string[] = [];
  let depth = 0, cur = "", quote = "";
  for (const ch of s) {
    if (quote) { cur += ch; if (ch === quote) quote = ""; continue; }
    if (ch === "'" || ch === '"') { quote = ch; cur += ch; continue; }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth--;
    if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  const pos: string[] = [], kw: Record<string, string> = {};
  for (const a of parts) {
    const m = /^([A-Za-z_]\w*)\s*=(?!=)\s*(.*)$/s.exec(a);
    if (m) kw[m[1]] = m[2]; else pos.push(a);
  }
  return { pos, kw };
}

/** Strips a trailing `# comment` (outside strings). */
function stripComment(line: string): string {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) { if (ch === quote) quote = ""; continue; }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "#") return line.slice(0, i);
  }
  return line;
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const balanced = (s: string) => {
  let d = 0;
  for (const ch of s) { if ("([{".includes(ch)) d++; else if (")]}".includes(ch)) d--; }
  return d === 0;
};

const asList = (v: Val): number[] => (Array.isArray(v) ? v : [v]);
const isInt = (n: number) => Number.isInteger(n);

/** Formats an angle back into code, preferring multiples of pi. */
export function angleSrc(theta: number): string {
  const r = theta / Math.PI;
  for (const d of [1, 2, 3, 4, 6, 8]) {
    const n = r * d;
    if (Math.abs(n - Math.round(n)) < 1e-9 && Math.round(n) !== 0) {
      const k = Math.round(n);
      const num = k === 1 ? "pi" : k === -1 ? "-pi" : `${k}*pi`;
      return d === 1 ? num : `${num}/${d}`;
    }
  }
  return String(Number(theta.toFixed(6)));
}

export type ParseOptions = {
  /** Names of activity-provided black boxes that may be used with `qc.append(name, qubits)`. */
  boxes?: Record<string, { nq: number }>;
};

export function parseCircuit(code: string, opts: ParseOptions = {}): ParseResult {
  const lines = code.split("\n");
  const issues: Issue[] = [];
  const opaque: number[] = [];
  const ops: PlacedOp[] = [];
  let circuit: Circuit | null = null;
  let nextId = 0;
  const boxes = opts.boxes ?? {};

  const err = (line: number, message: string) => issues.push({ line, message, severity: "error" });

  const checkQ = (line: number, qs: number[]): boolean => {
    for (const q of qs) {
      if (!isInt(q) || q < 0) { err(line, `${q} isn't a qubit number. Qubits are numbered 0, 1, 2, …`); return false; }
      if (circuit && q >= circuit.nq) {
        const n = circuit.nq;
        err(line, `There is no qubit ${q}: the circuit has ${n} qubit${n === 1 ? "" : "s"} (${n === 1 ? "only 0" : `0 to ${n - 1}`}).`);
        return false;
      }
    }
    return true;
  };

  /** Parses lines [from, to) with the given loop variables. `loop` marks ops as not visually editable. */
  const block = (from: number, to: number, env: Env, loop: boolean) => {
    let i = from;
    while (i < to) {
      const raw = lines[i];
      const text = stripComment(raw).trim();
      const line = i;
      i++;
      if (!text) continue;
      if (!balanced(text)) { if (circuit && text.includes(circuit.name + ".")) opaque.push(line); continue; }
      if (/^(import|from)\s/.test(text)) continue;

      // for v in range(...):  — the body is the following lines indented deeper
      const forM = /^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/.exec(text);
      if (forM) {
        const ind = indentOf(raw);
        let end = i;
        while (end < to && (!lines[end].trim() || indentOf(lines[end]) > ind)) end++;
        try {
          const it = asList(evaluate(forM[2], env));
          if (it.length > 64) throw new ExprError("loop too long to preview");
          for (const v of it) block(i, end, { ...env, [forM[1]]: v }, true);
        } catch (e) {
          if (circuit && lines.slice(i, end).some((l) => l.includes(circuit!.name + "."))) opaque.push(line);
          if (!(e instanceof ExprError)) throw e;
        }
        i = end;
        continue;
      }

      // name = QuantumCircuit(...)
      const declM = /^([A-Za-z_]\w*)\s*=\s*QuantumCircuit\s*\((.*)\)$/.exec(text);
      if (declM) {
        try {
          const { pos } = splitArgs(declM[2]);
          const nq = pos.length ? evaluate(pos[0], env) : 0;
          const nc = pos.length > 1 ? evaluate(pos[1], env) : 0;
          if (typeof nq !== "number" || typeof nc !== "number" || !isInt(nq) || !isInt(nc) || nq < 0 || nc < 0) {
            err(line, "QuantumCircuit(n) needs a whole number of qubits, like QuantumCircuit(2).");
          } else if (nq > 12) {
            err(line, `${nq} qubits is more than the preview can show (12). Python can still run it.`);
          } else {
            circuit = { name: declM[1], nq, nc, measureAll: false, ops: [], declLine: line };
            ops.length = 0;
          }
        } catch (e) {
          if (!(e instanceof ExprError)) throw e;
          err(line, `Can't read the circuit size: ${e.message}.`);
        }
        continue;
      }

      if (!circuit) continue;
      const c: Circuit = circuit;
      const callM = new RegExp(`^${c.name}\\.([A-Za-z_]\\w*)\\s*\\((.*)\\)$`, "s").exec(text);
      if (!callM) {
        // Reassigning or combining the circuit: we can't follow it.
        if (new RegExp(`^${c.name}\\s*([-+*&|^]?=)(?!=)`).test(text)) opaque.push(line);
        continue;
      }
      const [, method, argStr] = callM;
      let args: { pos: string[]; kw: Record<string, string> };
      try { args = splitArgs(argStr); } catch { opaque.push(line); continue; }
      const ev = (s: string) => evaluate(s, env);
      const before = ops.length;
      const push = (op: Op) => ops.push({ op, src: { line, editable: false }, id: nextId++ });

      try {
        if ((GATES_1Q as readonly string[]).includes(method)) {
          if (args.pos.length !== 1) { err(line, `${c.name}.${method}(…) takes one qubit, like ${c.name}.${method}(0).`); continue; }
          const qs = asList(ev(args.pos[0]));
          if (!checkQ(line, qs)) continue;
          qs.forEach((q) => push({ kind: "g1", name: method as Gate1, q }));
        } else if ((GATES_1Q_PARAM as readonly string[]).includes(method)) {
          if (args.pos.length !== 2) { err(line, `${c.name}.${method}(angle, qubit), like ${c.name}.${method}(pi/2, 0).`); continue; }
          const theta = ev(args.pos[0]);
          if (typeof theta !== "number") { err(line, "The angle must be a number."); continue; }
          const qs = asList(ev(args.pos[1]));
          if (!checkQ(line, qs)) continue;
          qs.forEach((q) => push({ kind: "g1p", name: method as "rx", theta, thetaSrc: args.pos[0], q }));
        } else if ((GATES_2Q as readonly string[]).includes(method)) {
          if (args.pos.length !== 2) {
            err(line, method === "swap" ? `${c.name}.swap(a, b) takes two qubits.` : `${c.name}.${method}(control, target) takes two qubits, like ${c.name}.${method}(0, 1).`);
            continue;
          }
          const as = asList(ev(args.pos[0])), bs = asList(ev(args.pos[1]));
          if (as.length !== bs.length && as.length !== 1 && bs.length !== 1) { err(line, "The two qubit lists must be the same length."); continue; }
          const n = Math.max(as.length, bs.length);
          if (!checkQ(line, [...as, ...bs])) continue;
          for (let k = 0; k < n; k++) {
            const a = as[as.length === 1 ? 0 : k], b = bs[bs.length === 1 ? 0 : k];
            if (a === b) { err(line, `A two-qubit gate needs two different qubits (both are ${a}).`); break; }
            push({ kind: "g2", name: method as "cx", a, b });
          }
        } else if ((GATES_3Q as readonly string[]).includes(method)) {
          if (args.pos.length !== 3) { err(line, `${c.name}.${method}(…) takes three qubits.`); continue; }
          const [a, b, d] = args.pos.map((s) => ev(s));
          if (![a, b, d].every((v) => typeof v === "number")) { opaque.push(line); continue; }
          const qs = [a, b, d] as number[];
          if (!checkQ(line, qs)) continue;
          if (new Set(qs).size < 3) { err(line, "A three-qubit gate needs three different qubits."); continue; }
          push({ kind: "g3", name: method as "ccx", a: qs[0], b: qs[1], c: qs[2] });
        } else if (method === "measure") {
          if (args.pos.length !== 2) { err(line, `${c.name}.measure(qubit, bit) takes a qubit and a classical bit, like ${c.name}.measure(0, 0).`); continue; }
          const qs = asList(ev(args.pos[0])), cs = asList(ev(args.pos[1]));
          if (qs.length !== cs.length) { err(line, "measure needs as many classical bits as qubits."); continue; }
          if (!checkQ(line, qs)) continue;
          const bad = cs.find((b) => !isInt(b) || b < 0 || b >= c.nc);
          if (bad !== undefined) {
            err(line, c.nc === 0
              ? `This circuit has no classical bits to store results in. Use QuantumCircuit(${c.nq}, ${c.nq}), or ${c.name}.measure_all().`
              : `There is no classical bit ${bad}: the circuit has ${c.nc} (0 to ${c.nc - 1}).`);
            continue;
          }
          qs.forEach((q, k) => push({ kind: "measure", q, c: cs[k] }));
        } else if (method === "measure_all") {
          if (c.measureAll) { err(line, "measure_all() is already used once."); continue; }
          c.measureAll = true;
          const all = Array.from({ length: c.nq }, (_, q) => q);
          if (args.kw.add_bits?.trim() === "False") { opaque.push(line); continue; }
          if (args.kw.barrier?.trim() !== "False") push({ kind: "barrier", qubits: all });
          all.forEach((q) => push({ kind: "measure", q, c: c.nc + q }));
        } else if (method === "barrier") {
          const qs = args.pos.length ? args.pos.flatMap((s) => asList(ev(s))) : Array.from({ length: c.nq }, (_, q) => q);
          if (!checkQ(line, qs)) continue;
          push({ kind: "barrier", qubits: qs });
        } else if (method === "reset") {
          const qs = asList(ev(args.pos[0] ?? ""));
          if (!checkQ(line, qs)) continue;
          qs.forEach((q) => push({ kind: "reset", q }));
        } else if (method === "append" && args.pos.length === 2 && args.pos[0] in boxes) {
          const box = boxes[args.pos[0]];
          const qs = asList(ev(args.pos[1]));
          if (!checkQ(line, qs)) continue;
          if (qs.length !== box.nq) { err(line, `${args.pos[0]} works on ${box.nq} qubits; you gave ${qs.length}.`); continue; }
          push({ kind: "box", name: args.pos[0], qubits: qs });
        } else if (["draw", "depth", "size", "count_ops", "width", "copy", "num_qubits", "remove_final_measurements"].includes(method)) {
          // Read-only use, nothing to preview.
        } else {
          opaque.push(line);
        }
      } catch (e) {
        if (!(e instanceof ExprError)) throw e;
        opaque.push(line);
      }
      if (!loop && ops.length === before + 1) ops[before].src.editable = true;
    }
  };

  try {
    block(0, lines.length, {}, false);
  } catch (e) {
    issues.push({ line: 0, message: String(e), severity: "warning" });
  }
  if (circuit) (circuit as Circuit).ops = ops;
  return { circuit, issues, opaque };
}
