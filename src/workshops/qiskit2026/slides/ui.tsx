import type { ReactNode } from "react";
import qrcode from "qrcode-generator";
import { Steps, useStep } from "../../../slides/Fragment";
import type { ChromeNav, SlideComponent } from "../../../slides/types";
import { parseCircuit } from "../../../circuit/parse";
import { layout } from "../../../circuit/layout";
import { CircuitView, GEO, columnXs } from "../../../circuit/CircuitView";
import { outcomes, simulate, bits } from "../../../circuit/sim";
import type { BoxDef } from "../../../circuit/model";
import { EVENT, JOIN_URL, SITE_SHORT } from "./config";
import { Badge } from "../../../ui/Badge";
import { BADGES, type BadgeId } from "../levels";
import { Ket } from "../../../ui/math";

export type TimedSlide = SlideComponent & { secs?: number };

/** The four steps from the "Every quantum program has four steps" slide. */
export const STEPS = ["Build", "Optimize", "Run", "Read results"];

/** Purple banner across the top: which of the four steps this slide is about. */
export function StepBanner({ on }: { on: number[] }) {
  return (
    <div className="step-banner" aria-label={`Step ${on.join(" and ")} of 4`}>
      {STEPS.map((s, i) => (
        <span key={s} className={on.includes(i + 1) ? "on" : ""}><b>{i + 1}</b>{s}</span>
      ))}
    </div>
  );
}

/** Standard content slide. `step`: show the step banner with these steps lit. */
export function Frame({ title, sub, children, className = "", dark, step, aside }: { title?: ReactNode; sub?: ReactNode; children?: ReactNode; className?: string; dark?: boolean; step?: number[]; aside?: ReactNode }) {
  return (
    <section className={`slide qt${dark ? " qt-dark" : ""}${step ? " has-steps" : ""} ${className}`.trim()}>
      {step && <StepBanner on={step} />}
      {aside && <div className="qt-aside">{aside}</div>}
      {title && <h2 className="qt-title">{title}</h2>}
      {sub && <p className="qt-sub">{sub}</p>}
      <div className="qt-body">{children}</div>
    </section>
  );
}

export const Label = ({ children, q }: { children: ReactNode; q?: boolean }) => <p className={`qt-label${q ? " q" : ""}`}>{children}</p>;
export const Fine = ({ children }: { children: ReactNode }) => <p className="qt-fine">{children}</p>;

/** For people who can't scan the QR code. */
export const JoinHint = ({ className = "" }: { className?: string }) => (
  <p className={`join-hint ${className}`.trim()}>Can't scan? Go to <b>{SITE_SHORT}</b> and tap the first link.</p>
);

/** A small "you've seen this idea" note: the badge plus one line. */
export function Recap({ id, children }: { id: BadgeId; children: ReactNode }) {
  return (
    <div className="recap-note">
      <Badge id={id} earned size={64} />
      <p><b>{BADGES[id].name}.</b> {children}</p>
    </div>
  );
}

/** Fixed bar at the bottom of every slide: speaker, talk, event, and the slide number. */
export function Chrome({ index, count, nav, onPick }: { index: number; count: number; nav?: ChromeNav; onPick?: () => void }) {
  const dark = DARK.has(index);
  const press = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { e.stopPropagation(); fn(); e.currentTarget.blur(); };
  return (
    <div className={`qt-chrome${dark ? " dark" : ""}`}>
      {nav && (
        <>
          <button className="qt-nav prev" onClick={press(nav.prev)} disabled={nav.atStart} aria-label="Previous">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden><path d="M15 5 L8 12 L15 19" /></svg>
          </button>
          <button className="qt-nav next" onClick={press(nav.next)} disabled={nav.atEnd} aria-label="Next">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden><path d="M9 5 L16 12 L9 19" /></svg>
          </button>
        </>
      )}
      <div className="qt-bar">
        <span>{EVENT.speaker}</span>
        <span>Quantum Programming: Intro to Qiskit</span>
        <span>{[EVENT.name, EVENT.date].filter(Boolean).join(", ")}{onPick
          ? <button className="qt-num" onClick={(e) => { e.stopPropagation(); onPick(); e.currentTarget.blur(); }} aria-label="Jump to a slide">{index + 1} / {count}</button>
          : <i>{index + 1} / {count}</i>}</span>
      </div>
    </div>
  );
}
/** Slide indexes drawn dark (set by the deck). */
export const DARK = new Set<number>();

/** A QR code as crisp SVG. */
export function QR({ text = JOIN_URL, size = 300, className = "" }: { text?: string; size?: number; className?: string }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <svg className={`qr ${className}`.trim()} viewBox={`-2 -2 ${n + 4} ${n + 4}`} width={size} height={size} role="img" aria-label={`QR code for ${text}`}>
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
      <path d={d} fill="#16181d" shapeRendering="crispEdges" />
    </svg>
  );
}

/* ───────────── code with light syntax colouring ───────────── */

const KW = new Set(["from", "import", "for", "in", "def", "return", "print", "as", "if", "else", "True", "False", "None"]);
export function Py({ line }: { line: string }) {
  const out: ReactNode[] = [];
  const re = /(#.*$)|("[^"]*"|'[^']*')|(\b\d+(?:\.\d+)?\b)|(\.[A-Za-z_]\w*(?=\())|([A-Za-z_]\w*)|(\s+|.)/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    const [t, com, str, num, meth, word] = m;
    if (com) out.push(<span key={k++} className="com">{com}</span>);
    else if (str) out.push(<span key={k++} className="str">{str}</span>);
    else if (num) out.push(<span key={k++} className="num">{num}</span>);
    else if (meth) out.push(<span key={k++}>.<span className="fn">{meth.slice(1)}</span></span>);
    else if (word && KW.has(word)) out.push(<span key={k++} className="kw">{word}</span>);
    else out.push(t);
  }
  return <>{out.length ? out : " "}</>;
}

/** A code block. `hl` highlights lines (0-based); `dim` fades others. */
export function Code({ code, hl = [], from, size = 34, className = "", lineClass = {} }: { code: string; hl?: number[]; from?: number; size?: number; className?: string; lineClass?: Record<number, string> }) {
  const lines = code.split("\n");
  return (
    <div className={`code ${className}`.trim()} style={{ fontSize: size }}>
      {lines.map((l, i) => (
        <div key={i} className={`${hl.includes(i) ? "hl" : ""}${from !== undefined && i >= from ? " later" : ""} ${lineClass[i] ?? ""}`.trim()}><Py line={l} /></div>
      ))}
    </div>
  );
}

/* ───────────── the stepper: code ↔ circuit ↔ state ───────────── */

/**
 * Click through a program one line at a time. Each step reveals the next code line (lit up),
 * the gate it adds (lit up in the circuit), and the state after it (amplitude bars).
 * `reveal[k]` is the code line shown at step k+1; lines before reveal[0] are visible from the start.
 */
export function Stepper({ code, reveal, boxes = [], zoom = 2.3, show = "amps", codeSize = 34, aside, frame, notes = {} }: {
  code: string; reveal: number[]; boxes?: BoxDef[]; zoom?: number; show?: "amps" | "probs" | "none"; codeSize?: number; aside?: ReactNode;
  /** Draw a dashed box where the circuit will be, with these labels for step 0 and step 1. */
  frame?: [ReactNode, ReactNode];
  /** A note under the code at a given step (e.g. a recap the first time a concept shows up). */
  notes?: Record<number, ReactNode>;
}) {
  const step = Math.min(useStep(), reveal.length);
  const lines = code.split("\n");
  const upto = step === 0 ? reveal[0] - 1 : reveal[step - 1];
  const visible = lines.map((l, i) => (i <= upto ? l : ""));
  const opts = { boxes: Object.fromEntries(boxes.map((b) => [b.name, { nq: b.nq }])) };
  const parsed = parseCircuit(visible.join("\n"), opts);
  const c = parsed.circuit;
  const L = c ? layout(c) : null;
  const hotLine = step > 0 ? reveal[step - 1] : -1;
  const hot = new Set(c?.ops.filter((o) => o.src.line === hotLine).map((o) => o.id) ?? []);
  const boxMap = Object.fromEntries(boxes.map((b) => [b.name, b]));
  const sim = c ? simulate(c, boxMap) : null;

  let bars: ReactNode = null;
  if (c && sim && show !== "none") {
    if (show === "amps" && sim.meas.size === 0) {
      const amps = Array.from(sim.re);
      bars = (
        <div className="st-state">
          <Label q>State now</Label>
          <AmpBars labels={amps.map((_, i) => bits(i, c.nq))} amps={amps} />
        </div>
      );
    } else {
      const o = outcomes(c, sim);
      const n = o.register === "" ? c.nq : c.measureAll ? c.nq : c.nc;
      const keys = Array.from({ length: 1 << n }, (_, i) => bits(i, n));
      bars = (
        <div className="st-state">
          <Label q>{sim.meas.size ? "Measurement results" : "If you measured now"}</Label>
          <ProbBars labels={keys} probs={keys.map((k) => o.dist[k] ?? 0)} state={sim.meas.size === 0} />
        </div>
      );
    }
  }

  // The finished circuit's size, so the drawing area doesn't jump as gates appear.
  const full = parseCircuit(code, opts).circuit;
  const fullW = full ? columnXs(layout(full)).width : 300;
  const fullH = full ? GEO.top * 2 + GEO.dy * Math.max(full.nq - 1, 0) + 4 : 100;
  const framed = frame && step <= 1;

  return (
    <div className="stepper">
      <Steps n={reveal.length} />
      <div className="st-left">
        <div className="code st-code" style={{ fontSize: codeSize }}>
          {lines.map((l, i) => (
            <div key={i} className={`${i === hotLine ? "hl" : ""}${i > upto ? " later" : ""}`}><Py line={l} /></div>
          ))}
        </div>
        {Object.entries(notes).map(([k, n]) => (
          <div key={k} className={`st-note${Number(k) === step ? " on" : ""}`}>{n}</div>
        ))}
      </div>
      <div className="st-right">
        <div className={`st-circuit${frame ? " framed" : ""}${framed ? " show" : ""}`} style={{ zoom, width: frame ? fullW : undefined, minHeight: frame ? fullH : undefined }}>
          {frame && <span className="st-frame" aria-hidden />}
          {c && L ? <CircuitView circuit={c} layout={L} hot={hot} boxes={boxMap} /> : <div style={{ height: 60 }} />}
          {frame && <span className="st-frame-l">{step === 0 ? frame[0] : frame[1]}</span>}
        </div>
        {bars}
        {aside}
      </div>
    </div>
  );
}

/** Signed amplitude bars around a zero line (real amplitudes; the slides only use real states). */
export function AmpBars({ labels, amps, h = 300 }: { labels: string[]; amps: number[]; h?: number }) {
  // Room below the zero line only when some amplitude is negative.
  const signed = amps.some((a) => a < -1e-9);
  const base = signed ? h / 2 : h;
  const scale = signed ? h / 2 : h;
  return (
    <div className="ampbars" style={{ height: h + 60 }}>
      {amps.map((a, i) => (
        <div key={i} className={`ab${Math.abs(a) < 1e-9 ? " zero" : ""}`}>
          <span className="ab-v" style={{ top: a >= 0 ? base - Math.abs(a) * scale - 44 : base + Math.abs(a) * scale + 6 }}>{fmt(a)}</span>
          <span className="ab-fill" style={{ top: a >= 0 ? base - Math.abs(a) * scale : base, height: Math.abs(a) * scale }} />
          <span className="ab-base" style={{ top: base }} />
          <span className="ab-l" style={{ top: h + 8 }}><Ket>{labels[i]}</Ket></span>
        </div>
      ))}
    </div>
  );
}
const fmt = (a: number) => (Math.abs(a) < 1e-9 ? "0" : `${a < 0 ? "−" : ""}${Number(Math.abs(a).toFixed(2))}`);

/** Probability bars (what measuring gives). */
export function ProbBars({ labels, probs, h = 280, counts, state }: { labels: string[]; probs: number[]; h?: number; counts?: boolean; state?: boolean }) {
  // Black: classical results after measurement. Purple (`state`): probabilities read off the statevector.
  return (
    <div className={`probbars${state ? " state" : ""}`} style={{ height: h + 100 }}>
      {probs.map((p, i) => (
        <div key={i} className={`pb${p < 1e-9 ? " zero" : ""}`}>
          <span className="pb-v">{counts ? Math.round(p * 1000) : `${Math.round(p * 100)}%`}</span>
          <span className="pb-fill" style={{ height: Math.max(p * h, 3) }} />
          <span className="pb-l">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}
