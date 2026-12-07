import type { ReactNode } from "react";

/*
 * Dirac notation that renders the same on every machine. The bundled fonts have no ⟩ or √
 * glyphs, so the right angle bracket and the radical are drawn as tiny inline SVGs.
 */

/** |label⟩ in running HTML text. */
export function Ket({ children }: { children: ReactNode }) {
  return (
    <span className="ket">
      <span className="ket-bar">|</span>
      <span className="ket-in">{children}</span>
      <svg className="ket-r" viewBox="0 0 10 28" aria-hidden><path d="M1.5 1.5 L8.5 14 L1.5 26.5" /></svg>
    </span>
  );
}

/** √2 */
export function R2({ n = "2" }: { n?: string }) {
  return (
    <span className="sqrt" aria-label={`square root of ${n}`}>
      <svg className="sqrt-sign" viewBox="0 0 14 30" aria-hidden><path d="M0.5 18 L4 15.5 L8 27.5 L13.5 1.5 H14" /></svg>
      <span className="sqrt-in">{n}</span>
    </span>
  );
}

/** Math run: serif, with italic letters where written in <i>. */
export const M = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span className={`m ${className}`.trim()}>{children}</span>
);

/** The two named superposition states. */
export const Plus = () => <><Ket>+</Ket> = (<Ket>0</Ket> + <Ket>1</Ket>)/<R2 /></>;
export const Minus = () => <><Ket>−</Ket> = (<Ket>0</Ket> − <Ket>1</Ket>)/<R2 /></>;
export const Bell = () => <>(<Ket>00</Ket> + <Ket>11</Ket>)/<R2 /></>;

/**
 * |label⟩ inside an SVG. `x` is where the text starts (anchor start), the end (anchor end),
 * or the middle (anchor middle); width is estimated from the label length.
 */
export function SvgKet({ x, y, label, size = 40, anchor = "start", className = "", weight = 500 }: {
  x: number; y: number; label: string; size?: number; anchor?: "start" | "middle" | "end"; className?: string; weight?: number;
}) {
  const charW = size * 0.5;
  const barW = size * 0.26;
  const w = barW + label.length * charW + size * 0.34;
  const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
  const bx = x0 + barW + label.length * charW + size * 0.04;
  const top = y - size * 0.76;
  const h = size * 0.96;
  return (
    <g className={`svg-ket ${className}`.trim()}>
      <path d={`M${x0 + size * 0.1} ${top} V${top + h}`} className="ket-stroke" style={{ strokeWidth: Math.max(1.6, size * 0.055) }} />
      <text x={x0 + barW + (label.length * charW) / 2} y={y} textAnchor="middle" fontSize={size} fontWeight={weight} className="m-svg">{label}</text>
      <path d={`M${bx} ${top} L${bx + size * 0.24} ${top + h / 2} L${bx} ${top + h}`} className="ket-stroke" style={{ strokeWidth: Math.max(1.6, size * 0.055) }} />
    </g>
  );
}
