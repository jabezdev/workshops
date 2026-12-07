/**
 * A Bloch sphere for one qubit, drawn in SVG (no 3D library, so it stays light on phones).
 * The arrow travels along each gate's real rotation, leaving a trail, so you can watch the
 * state move. Drag sideways to turn the sphere (vertical drags still scroll the page on phones;
 * with a mouse, dragging up and down tilts it).
 */
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { Circuit } from "./model";
import type { SimState } from "./sim";
import { SvgKet } from "../ui/math";

export type Vec = [number, number, number];
/** One gate as a rotation of the Bloch sphere: `angle` radians about the unit `axis`. */
export type Turn = { axis: Vec; angle: number; label: string };

const S2 = Math.SQRT1_2;
const AX: Record<string, Vec> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], h: [S2, 0, S2] };
const PI = Math.PI;

/** The rotation a single-qubit gate makes (global phase ignored). */
export function gateTurn(name: string, theta = 0): Turn | null {
  switch (name) {
    case "h": return { axis: AX.h, angle: PI, label: "H" };
    case "x": return { axis: AX.x, angle: PI, label: "X" };
    case "y": return { axis: AX.y, angle: PI, label: "Y" };
    case "z": return { axis: AX.z, angle: PI, label: "Z" };
    case "s": return { axis: AX.z, angle: PI / 2, label: "S" };
    case "sdg": return { axis: AX.z, angle: -PI / 2, label: "S†" };
    case "t": return { axis: AX.z, angle: PI / 4, label: "T" };
    case "tdg": return { axis: AX.z, angle: -PI / 4, label: "T†" };
    case "sx": return { axis: AX.x, angle: PI / 2, label: "√X" };
    case "sxdg": return { axis: AX.x, angle: -PI / 2, label: "√X†" };
    case "id": return { axis: AX.z, angle: 0, label: "I" };
    case "rx": return { axis: AX.x, angle: theta, label: "Rx" };
    case "ry": return { axis: AX.y, angle: theta, label: "Ry" };
    case "rz": case "p": return { axis: AX.z, angle: theta, label: name === "p" ? "P" : "Rz" };
  }
  return null;
}

/** The gates of a 1-qubit circuit as turns, up to its first measurement. Null if it does anything else. */
export function circuitTurns(c: Circuit): Turn[] | null {
  if (c.nq !== 1) return null;
  const out: Turn[] = [];
  for (const { op } of c.ops) {
    if (op.kind === "barrier") continue;
    if (op.kind === "measure") break;
    const t = op.kind === "g1" ? gateTurn(op.name) : op.kind === "g1p" ? gateTurn(op.name, op.theta) : null;
    if (!t) return null;
    out.push(t);
  }
  return out;
}

/** Bloch vector of qubit q from a statevector (works for entangled qubits too: the arrow shrinks). */
export function blochOf(sim: SimState, q = 0): Vec {
  let x = 0, y = 0, z = 0;
  const bit = 1 << q;
  for (let i = 0; i < sim.re.length; i++) {
    const p = sim.re[i] ** 2 + sim.im[i] ** 2;
    if (i & bit) { z -= p; continue; }
    z += p;
    const j = i | bit;
    // conj(a) * b
    x += 2 * (sim.re[i] * sim.re[j] + sim.im[i] * sim.im[j]);
    y += 2 * (sim.re[i] * sim.im[j] - sim.im[i] * sim.re[j]);
  }
  return [x, y, z];
}

/** Rodrigues' rotation of v about the unit axis k. */
export function rotate(v: Vec, k: Vec, a: number): Vec {
  const c = Math.cos(a), s = Math.sin(a);
  const dot = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  const cr: Vec = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return [0, 1, 2].map((i) => v[i] * c + cr[i] * s + k[i] * dot * (1 - c)) as Vec;
}

const NAMED: [string, Vec][] = [["|0⟩", [0, 0, 1]], ["|1⟩", [0, 0, -1]], ["|+⟩", [1, 0, 0]], ["|−⟩", [-1, 0, 0]], ["|+i⟩", [0, 1, 0]], ["|−i⟩", [0, -1, 0]]];
export function stateName(v: Vec): string | null {
  for (const [n, w] of NAMED) if (Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]) < 0.02) return n;
  return null;
}

const START: Vec = [0, 0, 1];
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

type Props = {
  /** The gates applied to |0⟩, in order. The arrow animates along any newly added ones. */
  turns?: Turn[] | null;
  /** Used instead of `turns` when the path can't be followed (no trail). */
  vector?: Vec | null;
  size?: number;
  /** Show the probability of 0 and 1 below the sphere. */
  probs?: boolean;
  className?: string;
};

export function Bloch({ turns, vector, size = 220, probs = true, className = "" }: Props) {
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.32);
  const key = turns ? turns.map((t) => `${t.label}${t.angle.toFixed(4)}`).join(",") : "";
  // Precomputed trail points: for each turn, the samples along its arc.
  const arcs = useMemo(() => {
    if (!turns) return [];
    let v = START;
    return turns.map((t) => {
      const n = Math.max(2, Math.ceil(Math.abs(t.angle) / 0.06));
      const pts: Vec[] = [];
      for (let i = 0; i <= n; i++) pts.push(rotate(v, t.axis, (t.angle * i) / n));
      v = pts[pts.length - 1];
      return pts;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Animation progress: how many arcs are done, and how far into the next one.
  const [prog, setProg] = useState<{ done: number; t: number }>({ done: arcs.length, t: 0 });
  const prevKey = useRef<string | null>(null);
  const raf = useRef(0);
  useLayoutEffect(() => {
    cancelAnimationFrame(raf.current);
    const prev = prevKey.current;
    prevKey.current = key;
    if (prev === null || reduced()) { setProg({ done: arcs.length, t: 0 }); return; }
    // Only the new gates animate when the circuit grew; otherwise replay from |0⟩.
    const from = prev && key.startsWith(prev) ? prev.split(",").filter(Boolean).length : 0;
    play(from);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const play = (from: number) => {
    cancelAnimationFrame(raf.current);
    if (from >= arcs.length) { setProg({ done: arcs.length, t: 0 }); return; }
    const per = arcs.length - from > 3 ? 380 : 650;
    let i = from, t0 = performance.now();
    const tick = (now: number) => {
      let t = (now - t0) / per;
      // Move on to the next gate, starting it from where it begins (not from the old t,
      // which would draw the next gate already finished for a frame).
      while (t >= 1) { i++; t0 += per; t -= 1; }
      if (i >= arcs.length) { setProg({ done: arcs.length, t: 0 }); return; }
      setProg({ done: i, t });
      raf.current = requestAnimationFrame(tick);
    };
    setProg({ done: from, t: 0 });
    raf.current = requestAnimationFrame(tick);
  };

  // Current vector and the trail drawn so far.
  let v: Vec = vector ?? START;
  const trail: Vec[] = [];
  if (turns) {
    v = START;
    for (let i = 0; i < arcs.length; i++) {
      const pts = arcs[i];
      if (i < prog.done) { trail.push(...pts); v = pts[pts.length - 1]; continue; }
      if (i === prog.done) {
        const k = Math.round(ease(prog.t) * (pts.length - 1));
        trail.push(...pts.slice(0, k + 1));
        v = pts[k];
      }
      break;
    }
  }

  // Orthographic camera: turn about z (yaw), then tilt toward the viewer (pitch).
  const R = size * 0.34, cx = size / 2, cy = size * 0.47;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const proj = (p: Vec) => {
    const xr = p[0] * cyw + p[1] * syw; // toward the viewer before tilt
    const yr = -p[0] * syw + p[1] * cyw; // screen right
    const depth = xr * cp + p[2] * sp;
    const up = p[2] * cp - xr * sp;
    return { x: cx + R * yr, y: cy - R * up, d: depth };
  };
  const path = (pts: Vec[], front: boolean) => {
    let d = "", pen = false;
    for (const p of pts) {
      const q = proj(p);
      if ((q.d >= -1e-9) === front) { d += `${pen ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; pen = true; } else pen = false;
    }
    return d;
  };
  const circle = (f: (t: number) => Vec) => Array.from({ length: 97 }, (_, i) => f((i / 96) * 2 * PI));
  const rings = [
    circle((t) => [Math.cos(t), Math.sin(t), 0]),
    circle((t) => [Math.cos(t), 0, Math.sin(t)]),
  ];
  const axes: [Vec, string][] = [[[0, 0, 1], "0"], [[0, 0, -1], "1"], [[1, 0, 0], "+"], [[-1, 0, 0], "−"], [[0, 1, 0], "+i"], [[0, -1, 0], ""]];
  const tip = proj(v);
  const o = proj([0, 0, 0]);
  const p0 = Math.min(1, Math.max(0, (1 + v[2]) / 2));
  const name = stateName(v);

  // Drag to turn.
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    setYaw(d.yaw - (e.clientX - d.x) * 0.012);
    if (e.pointerType === "mouse") setPitch(Math.max(-1.2, Math.min(1.2, d.pitch + (e.clientY - d.y) * 0.012)));
  };
  const up = () => { drag.current = null; };

  return (
    <figure className={`bloch ${className}`.trim()}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={`Bloch sphere. The state is ${name ?? "between the poles"}: ${Math.round(p0 * 100)}% chance of 0.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "pan-y" }} data-interactive>
        <circle cx={cx} cy={cy} r={R} className="bl-sphere" />
        {rings.map((r, i) => <path key={`b${i}`} d={path(r, false)} className="bl-ring back" />)}
        {axes.map(([a], i) => { const q = proj(a); return <path key={`a${i}`} d={`M${o.x} ${o.y}L${q.x} ${q.y}`} className={`bl-axis${q.d < 0 ? " back" : ""}`} />; })}
        <path d={path(trail, false)} className="bl-trail back" />
        {rings.map((r, i) => <path key={`f${i}`} d={path(r, true)} className="bl-ring" />)}
        {axes.map(([a, l], i) => {
          if (!l) return null;
          const q = proj([a[0] * 1.22, a[1] * 1.22, a[2] * 1.22]);
          const fs = Math.max(11, size * (i < 2 ? 0.07 : 0.055));
          return <g key={`l${i}`} className={`bl-l${i < 2 ? " pole" : ""}${q.d < -0.2 ? " back" : ""}`}><SvgKet x={q.x} y={q.y + fs * 0.35} label={l} size={fs} anchor="middle" /></g>;
        })}
        <path d={path(trail, true)} className="bl-trail" />
        <path d={`M${o.x} ${o.y}L${tip.x} ${tip.y}`} className="bl-arrow" />
        <circle cx={tip.x} cy={tip.y} r={size * 0.028} className="bl-tip" />
      </svg>
      {probs && (
        <figcaption className="bl-cap">
          <span className="bl-p"><b>0</b><i style={{ width: `${p0 * 100}%` }} /><em>{Math.round(p0 * 100)}%</em></span>
          <span className="bl-p"><b>1</b><i style={{ width: `${(1 - p0) * 100}%` }} /><em>{Math.round((1 - p0) * 100)}%</em></span>
        </figcaption>
      )}
      {turns && turns.length > 0 && !reduced() && (
        <button type="button" className="bl-replay" onClick={() => play(0)} aria-label="Replay the path from |0⟩">↻ Replay</button>
      )}
    </figure>
  );
}
