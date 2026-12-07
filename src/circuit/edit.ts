/**
 * Circuit → code: the visual editor changes the code text, then the parser re-reads it, so
 * the code is always the single source of truth.
 */
import { angleSrc } from "./parse";
import type { Circuit, Op, ParseResult } from "./model";

export function opCode(op: Op, name = "qc"): string {
  switch (op.kind) {
    case "g1": return `${name}.${op.name}(${op.q})`;
    case "g1p": return `${name}.${op.name}(${op.thetaSrc || angleSrc(op.theta)}, ${op.q})`;
    case "g2": return `${name}.${op.name}(${op.a}, ${op.b})`;
    case "g3": return `${name}.${op.name}(${op.a}, ${op.b}, ${op.c})`;
    case "measure": return `${name}.measure(${op.q}, ${op.c})`;
    case "barrier": return `${name}.barrier()`;
    case "reset": return `${name}.reset(${op.q})`;
    case "box": return `${name}.append(${op.name}, [${op.qubits.join(", ")}])`;
  }
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/** Line after which an op inserted at program position `index` should go, plus its indentation. */
function insertionPoint(lines: string[], c: Circuit, index: number): { after: number; indent: string } {
  const base = indentOf(lines[c.declLine]);
  const indent = lines[c.declLine].slice(0, base);
  let after = index > 0 ? c.ops[index - 1].src.line : c.declLine;
  // If that line sits inside a loop (deeper indentation), go to the end of the loop.
  if (indentOf(lines[after]) > base) {
    while (after + 1 < lines.length && (!lines[after + 1].trim() || indentOf(lines[after + 1]) > base)) after++;
  }
  return { after, indent };
}

export type Edit = { code: string; line: number };

export function insertOp(code: string, parsed: ParseResult, op: Op, index: number): Edit | null {
  const c = parsed.circuit;
  if (!c) return null;
  const lines = code.split("\n");
  const { after, indent } = insertionPoint(lines, c, Math.min(index, c.ops.length));
  // Fill a "# ✏️ …" placeholder: go below it, and reuse the blank line it leaves for the answer.
  let at = after + 1;
  while (at < lines.length && /^\s*#\s*✏️/.test(lines[at])) at++;
  const text = indent + opCode(op, c.name);
  if (at > after + 1 && at < lines.length && !lines[at].trim()) lines[at] = text;
  else lines.splice(at, 0, text);
  return { code: lines.join("\n"), line: at };
}

export function deleteOp(code: string, parsed: ParseResult, id: number): Edit | null {
  const c = parsed.circuit;
  const placed = c?.ops.find((o) => o.id === id);
  if (!c || !placed || !placed.src.editable) return null;
  const lines = code.split("\n");
  lines.splice(placed.src.line, 1);
  return { code: lines.join("\n"), line: placed.src.line };
}

/** Moves an op to program position `index` (counted in the circuit without the moved op), possibly with new qubits. */
export function moveOp(code: string, parsed: ParseResult, id: number, index: number, op: Op, reparse: (code: string) => ParseResult): Edit | null {
  const del = deleteOp(code, parsed, id);
  if (!del) return null;
  return insertOp(del.code, reparse(del.code), op, index);
}

/** Program position for a drop at column `col`: right after every op that is drawn to its left. */
export function indexForColumn(at: number[], col: number, skip?: number): number {
  let idx = 0;
  at.forEach((a, i) => { if (i !== skip && a < col) idx = i + 1; });
  // Indices are in the full op list; when skipping the moved op, shift down if it was before.
  if (skip !== undefined && skip < idx) idx -= 1;
  return idx;
}
