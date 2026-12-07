/**
 * The circuit drawing, in the same visual language as the slides (ink wires, serif gate
 * letters, violet for what's selected). It is also the visual editor's surface: while placing
 * a gate, insertion gaps open between the columns and become tap/drop targets (`data-slot="gap:q"`);
 * editable gates can be tapped (select, then × to delete) or dragged (move).
 */
import { useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { gateLabel, qubitsOf, type BoxDef, type Circuit, type PlacedOp } from "./model";
import type { Layout } from "./layout";
import { SvgKet } from "../ui/math";

export type Geo = { left: number; top: number; dx: number; narrow: number; dy: number; box: number };
export const GEO: Geo = { left: 46, top: 38, dx: 56, narrow: 22, dy: 60, box: 40 };

/**
 * x of each column's center. With `gaps`, an insertion gap opens before every column and after
 * the last one (`gapX[g]` = the gap just before column g), so there's always a clear place to put a gate.
 */
export function columnXs(L: Layout, G = GEO, gaps = false) {
  const colX: number[] = [], gapX: number[] = [];
  let x = G.left + 10;
  for (let c = 0; c < L.cols; c++) {
    if (gaps) { gapX.push(x + G.dx / 2); x += G.dx; }
    const w = L.narrow[c] ? G.narrow : G.dx;
    colX.push(x + w / 2);
    x += w;
  }
  if (gaps) { gapX.push(x + G.dx / 2); x += G.dx; }
  return { colX, gapX, width: Math.max(x + 30, G.left + 10 + G.dx * 2) };
}

type Props = {
  circuit: Circuit;
  layout: Layout;
  boxes?: Record<string, BoxDef>;
  /** Ops drawn highlighted (e.g. the code line under the cursor). */
  hot?: Set<number>;
  selected?: number | null;
  /** Open insertion gaps and show targets. `pick`: choosing a 2-qubit gate's second qubit in one gap. */
  slots?: null | { pick?: { gap: number; exclude: number } };
  /** The slot currently under a dragged gate. */
  over?: string | null;
  /** Tap on a target: `gap` g means "before column g". */
  onSlot?: (gap: number, q: number) => void;
  onOpPointerDown?: (e: RPointerEvent, op: PlacedOp, index: number) => void;
  /** Shows a × button on the selected gate. */
  onDelete?: (id: number) => void;
  /** Labels shown left of each wire (default q0, q1…). */
  wireLabels?: string[];
  className?: string;
};

export function CircuitView({ circuit: c, layout: L, boxes = {}, hot, selected, slots, over, onSlot, onOpPointerDown, onDelete, wireLabels, className = "" }: Props) {
  const G = GEO;
  const { colX, gapX, width } = columnXs(L, G, !!slots);
  const height = G.top * 2 + G.dy * Math.max(c.nq - 1, 0) + 4;
  const wy = (q: number) => G.top + G.dy * q;
  const s = G.box;
  const xEnd = width - 14;

  // Where each wire becomes classical (after its last measurement, if nothing follows).
  const measuredAt: Record<number, number> = {};
  c.ops.forEach(({ op }, i) => { if (op.kind === "measure") measuredAt[op.q] = L.at[i]; });
  c.ops.forEach(({ op }, i) => {
    if (op.kind !== "measure") qubitsOf(op).forEach((q) => { if (measuredAt[q] !== undefined && L.at[i] > measuredAt[q]) delete measuredAt[q]; });
  });

  // Stable keys (op ids are renumbered on every parse): the gate's signature plus how many
  // identical gates came before it. Inserting or deleting a gate then leaves the others' elements
  // in place, so they slide to their new columns instead of re-mounting.
  const seen = new Map<string, number>();
  const keys = c.ops.map(({ op }) => {
    const sig = JSON.stringify(op);
    const n = seen.get(sig) ?? 0;
    seen.set(sig, n + 1);
    return `${sig}#${n}`;
  });

  // Gates that just disappeared stay for a moment as "ghosts" that shrink away.
  type Ghost = { key: string; p: PlacedOp; x: number };
  const prev = useRef<Map<string, Ghost>>(new Map());
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const now = new Map<string, Ghost>(c.ops.map((p, i) => [keys[i], { key: keys[i], p, x: colX[L.at[i]] }]));
  useLayoutEffect(() => {
    const gone = [...prev.current.values()].filter((g) => !now.has(g.key));
    prev.current = now;
    if (gone.length === 0 || gone.length > 4) return;
    setGhosts((g) => [...g, ...gone]);
    // Not cleared on re-render (that would strand the ghosts); only skipped once unmounted.
    setTimeout(() => { if (alive.current) setGhosts((g) => g.filter((x) => !gone.includes(x))); }, 320);
  });
  const alive = useRef(true);
  useLayoutEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const selIdx = selected == null ? -1 : c.ops.findIndex((o) => o.id === selected);
  const selOp = selIdx >= 0 ? c.ops[selIdx] : null;

  /** A horizontal line from x1 to x2 at y, drawn as a scaled unit line so length changes animate. */
  const seg = (x1: number, x2: number, y: number, cls: string) => (
    <rect x="0" y="-0.5" width="1" height="1" className={`${cls} cv-seg`}
      style={{ transform: `translate(${x1}px, ${y}px) scale(${Math.max(x2 - x1, 0.001)}, var(--wire-w, 1.8))`, opacity: x2 - x1 < 1 ? 0 : 1 }} />
  );

  return (
    <svg className={`cv${slots ? " placing" : ""} ${className}`.trim()} width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      role="img" aria-label={`Circuit with ${c.nq} qubit${c.nq === 1 ? "" : "s"} and ${c.ops.length} operations`}>
      {/* wires */}
      {Array.from({ length: c.nq }, (_, q) => {
        const y = wy(q);
        const mc = measuredAt[q];
        const xm = mc === undefined ? xEnd : colX[mc];
        return (
          <g key={q}>
            <text x={G.left - 6} y={y + 5} textAnchor="end" className="cv-wl">{wireLabels?.[q] ?? `q${q}`}</text>
            {seg(G.left, xm, y, "cv-wire")}
            {seg(mc === undefined ? xEnd : xm + s / 2, xEnd, y - 2.5, "cv-wire c")}
            {seg(mc === undefined ? xEnd : xm + s / 2, xEnd, y + 2.5, "cv-wire c")}
          </g>
        );
      })}

      {/* insertion gaps (behind the ops) */}
      {slots && gapX.map((gx, g) => (slots.pick && slots.pick.gap !== g ? null : (
        <g key={g}>
          {!slots.pick && <rect x={gx - G.dx / 2 + 4} y={wy(0) - G.dy / 2 + 4} width={G.dx - 8} height={G.dy * c.nq - 8} rx="8" className="cv-gap" />}
          {Array.from({ length: c.nq }, (_, q) => {
            if (slots.pick && slots.pick.exclude === q) return null;
            const key = `${g}:${q}`;
            return (
              <g key={key} className={`cv-slot${over === key ? " over" : ""}${slots.pick ? " pick" : ""}`}
                data-slot={key} onClick={(e) => { e.stopPropagation(); onSlot?.(g, q); }}>
                <rect x={gx - G.dx / 2} y={wy(q) - G.dy / 2} width={G.dx} height={G.dy} className="cv-hit" />
                <rect x={gx - s / 2 + 2} y={wy(q) - s / 2 + 2} width={s - 4} height={s - 4} rx="7" className="cv-target" />
                <path d={`M${gx - 6} ${wy(q)} H${gx + 6} M${gx} ${wy(q) - 6} V${wy(q) + 6}`} className="cv-plus" />
              </g>
            );
          })}
          {slots.pick && (
            <circle cx={gx} cy={wy(slots.pick.exclude)} r={7} className="cv-ctrl-ghost" />
          )}
        </g>
      )))}

      {/* ops: positioned by an outer group, so they slide when gaps open */}
      {c.ops.map((p, i) => {
        const cls = ["cv-op", hot?.has(p.id) && "hot", selected === p.id && "sel", p.src.editable && onOpPointerDown && "movable"].filter(Boolean).join(" ");
        const down = onOpPointerDown && p.src.editable ? (e: RPointerEvent) => onOpPointerDown(e, p, i) : undefined;
        return (
          <g key={keys[i]} className="cv-pos" style={{ transform: `translateX(${colX[L.at[i]]}px)` }}>
            <g className={cls} onPointerDown={down} data-op={p.id}>{drawOp(p, 0, wy, s, boxes)}</g>
          </g>
        );
      })}

      {ghosts.map((g) => (
        <g key={`ghost-${g.key}`} className="cv-pos" style={{ transform: `translateX(${g.x}px)` }} aria-hidden>
          <g className="cv-op leaving">{drawOp(g.p, 0, wy, s, boxes)}</g>
        </g>
      ))}

      {/* delete button on the selected gate */}
      {selOp && onDelete && selOp.src.editable && !slots && (() => {
        const qs = qubitsOf(selOp.op);
        const x = colX[L.at[selIdx]] + s / 2, y = wy(Math.min(...qs)) - s / 2;
        return (
          <g className="cv-del" role="button" aria-label="Delete this gate" data-del
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDelete(selOp.id); }}>
            <circle cx={x} cy={y} r={20} className="cv-hit" />
            <circle cx={x} cy={y} r={12} className="cv-del-bg" />
            <path d={`M${x - 4.5} ${y - 4.5} L${x + 4.5} ${y + 4.5} M${x + 4.5} ${y - 4.5} L${x - 4.5} ${y + 4.5}`} className="cv-del-x" />
          </g>
        );
      })()}
    </svg>
  );
}

function drawOp({ op }: PlacedOp, x: number, wy: (q: number) => number, s: number, boxes: Record<string, BoxDef>): ReactNode {
  const gateBox = (q: number, label: string, key?: string | number) => (
    <g key={key}>
      <rect x={x - s / 2} y={wy(q) - s / 2} width={s} height={s} rx="5" className="cv-box" />
      <text x={x} y={wy(q) + (label.length > 2 ? 5 : 7)} textAnchor="middle" className={`cv-gt${label.length > 2 ? " sm" : ""}`}>{label}</text>
    </g>
  );
  const dot = (q: number, key?: number) => <circle key={key} cx={x} cy={wy(q)} r={5.5} className="cv-dot" />;
  const vline = (a: number, b: number) => <path d={`M${x} ${wy(a)} V${wy(b)}`} className="cv-ln" />;
  const plus = (q: number) => {
    const r = s * 0.3;
    return (
      <g>
        <circle cx={x} cy={wy(q)} r={r} className="cv-target-g" />
        <path d={`M${x - r} ${wy(q)} H${x + r} M${x} ${wy(q) - r} V${wy(q) + r}`} className="cv-ln" />
      </g>
    );
  };
  const cross = (q: number, key?: number) => {
    const d = 7;
    return <path key={key} d={`M${x - d} ${wy(q) - d} L${x + d} ${wy(q) + d} M${x + d} ${wy(q) - d} L${x - d} ${wy(q) + d}`} className="cv-ln" />;
  };
  const hit = (qs: number[]) => {
    const lo = Math.min(...qs), hi = Math.max(...qs);
    return <rect x={x - s / 2 - 4} y={wy(lo) - s / 2 - 4} width={s + 8} height={wy(hi) - wy(lo) + s + 8} className="cv-hit" />;
  };

  switch (op.kind) {
    case "g1": return <>{hit([op.q])}{gateBox(op.q, gateLabel(op))}</>;
    case "g1p": return (
      <>
        {hit([op.q])}
        {gateBox(op.q, gateLabel(op))}
        <text x={x} y={wy(op.q) + s / 2 + 12} textAnchor="middle" className="cv-param">{op.thetaSrc}</text>
      </>
    );
    case "g2": {
      const { a, b } = op;
      if (op.name === "swap") return <>{hit([a, b])}{vline(a, b)}{cross(a, 0)}{cross(b, 1)}</>;
      if (op.name === "cz") return <>{hit([a, b])}{vline(a, b)}{dot(a, 0)}{dot(b, 1)}</>;
      if (op.name === "cx") return <>{hit([a, b])}{vline(a, b)}{dot(a)}{plus(b)}</>;
      return <>{hit([a, b])}{vline(a, b)}{dot(a)}{gateBox(b, op.name.slice(1).toUpperCase())}</>;
    }
    case "g3": {
      const qs = [op.a, op.b, op.c];
      const lo = Math.min(...qs), hi = Math.max(...qs);
      if (op.name === "ccx") return <>{hit(qs)}{vline(lo, hi)}{dot(op.a, 0)}{dot(op.b, 1)}{plus(op.c)}</>;
      return <>{hit(qs)}{vline(lo, hi)}{dot(op.a)}{cross(op.b, 1)}{cross(op.c, 2)}</>;
    }
    case "measure": {
      const y = wy(op.q), r = s * 0.3;
      return (
        <>
          {hit([op.q])}
          <rect x={x - s / 2} y={y - s / 2} width={s} height={s} rx="5" className="cv-box" />
          <path d={`M${x - r} ${y + s * 0.14} A${r} ${r} 0 0 1 ${x + r} ${y + s * 0.14}`} className="cv-ln thin" />
          <path d={`M${x} ${y + s * 0.14} L${x + r * 0.75} ${y - r * 0.7}`} className="cv-ln thin" />
        </>
      );
    }
    case "barrier": {
      const lo = Math.min(...op.qubits), hi = Math.max(...op.qubits);
      return <path d={`M${x} ${wy(lo) - s / 2} V${wy(hi) + s / 2}`} className="cv-barrier" />;
    }
    case "reset": return (
      <>
        {hit([op.q])}
        <rect x={x - s / 2} y={wy(op.q) - s / 2} width={s} height={s} rx="5" className="cv-box" />
        <g style={{ color: "var(--ink)" }}><SvgKet x={x} y={wy(op.q) + 7} label="0" size={20} anchor="middle" /></g>
      </>
    );
    case "box": {
      const lo = Math.min(...op.qubits), hi = Math.max(...op.qubits);
      const label = boxes[op.name]?.label ?? op.name;
      const top = wy(lo) - s / 2, h = wy(hi) - wy(lo) + s;
      return (
        <>
          <rect x={x - s / 2} y={top} width={s} height={h} rx="6" className="cv-box cv-oracle" />
          <text x={x} y={top + h / 2} textAnchor="middle" dominantBaseline="central" className="cv-oracle-t"
            transform={`rotate(-90 ${x} ${top + h / 2})`}>{label}</text>
        </>
      );
    }
  }
}
