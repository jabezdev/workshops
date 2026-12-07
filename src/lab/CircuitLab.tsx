/**
 * One lab cell: circuit and code, always in sync both ways.
 *  - Type code → the circuit and the probability preview update on every keystroke (JS, instant).
 *  - Tap or drag a gate chip onto a wire → a code line is inserted. Drag a gate to move it,
 *    tap it to select (its code line lights up) and delete it.
 *  - "Run with Qiskit" runs the real code in Python and checks it against the target.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { parseCircuit } from "../circuit/parse";
import { layout } from "../circuit/layout";
import { outcomes, simulate, distance } from "../circuit/sim";
import { deleteOp, indexForColumn, insertOp, moveOp } from "../circuit/edit";
import { CircuitView } from "../circuit/CircuitView";
import { Bloch, blochOf, circuitTurns } from "../circuit/Bloch";
import type { BoxDef, Op, PlacedOp } from "../circuit/model";
import { CodeEditor, type CodeEditorHandle } from "./CodeEditor";
import { Bars } from "./Bars";
import { kernel, useKernel } from "../kernel/kernel";
import type { CircuitResults, RunResult } from "../kernel/protocol";
import { load, save } from "./storage";
import { Icon } from "../ui/Icon";

export type Chip = "h" | "x" | "y" | "z" | "s" | "t" | "ry" | "cx" | "cz" | "swap" | "measure";
const CHIP_LABEL: Record<Chip, string> = { h: "H", x: "X", y: "Y", z: "Z", s: "S", t: "T", ry: "RY", cx: "CX", cz: "CZ", swap: "SWAP", measure: "M" };
const TWO: Chip[] = ["cx", "cz", "swap"];
/** Shortest time a run is shown as running, so it reads as work being done. */
const MIN_RUN_MS = 1800;
/** While dragging, holding the pointer this close to the circuit's left or right edge scrolls it. */
const EDGE = 56;
const EDGE_SPEED = 16;
const KEYS = ["Tab", "(", ")", "[", "]", ",", ".", ":", "=", "_", "#", '"'];

export type LabSpec = {
  /** Storage key and Python namespace. */
  id: string;
  starter: string;
  chips?: Chip[];
  boxes?: BoxDef[];
  /** Target outcome distribution, e.g. { "00": 0.5, "11": 0.5 }. */
  target?: Record<string, number>;
  /** Extra condition on the amplitudes ([re, im] per basis state), e.g. a relative minus sign. */
  amps?: (amps: [number, number][]) => boolean;
  shots?: number;
  /**
   * No live preview: the results card shows only the target until the code is run with Qiskit
   * (no instant histogram, no "matches the target" hint, no Bloch sphere). Used by the challenges.
   */
  blind?: boolean;
  /** Always open on the starter code (ignore saved edits). Used on the slides. */
  fresh?: boolean;
  /** The finished program. Adds a "Show solution" button (used on the slides). */
  solution?: string;
};

export type RunOutcome = { run: RunResult; results: CircuitResults | null; passed: boolean | null };

type Drag =
  | { kind: "chip"; chip: Chip }
  | { kind: "move"; placed: PlacedOp; index: number; q0: number };

/**
 * `showSolution`: control the solution from outside (the slides put the button next to the task).
 * Left undefined, a "Show solution" button appears in the cell whenever `spec.solution` is set.
 */
export function CircuitLab({ spec, onRun, onSolution, showSolution, codeOpen = true }: { spec: LabSpec; onRun?: (o: RunOutcome) => void; onSolution?: (shown: boolean) => void; showSolution?: boolean; codeOpen?: boolean }) {
  const [code, setCode] = useState(() => (spec.fresh ? null : load<string>(`code:${spec.id}`)) ?? spec.starter);
  const [solShown, setSolShown] = useState(false);
  const [cursorLine, setCursorLine] = useState(-1);
  const [selected, setSelected] = useState<number | null>(null);
  const [placing, setPlacing] = useState<null | { chip: Chip; control?: { gap: number; q: number } }>(null);
  const [drag, setDrag] = useState<null | (Drag & { x: number; y: number; over: string | null; active: boolean })>(null);
  const [note, setNote] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(codeOpen);
  const [editorFocus, setEditorFocus] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [out, setOut] = useState<RunOutcome | null>(null);
  const [runs, setRuns] = useState(0);
  const editor = useRef<CodeEditorHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const selRef = useRef<number | null>(null);
  const delRef = useRef<(id: number) => void>(() => {});
  // Desktop: Delete/Backspace removes the selected gate, Escape cancels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.(".cm-editor, input, textarea")) return;
      if (e.key === "Escape") { setPlacing(null); setSelected(null); }
      if ((e.key === "Delete" || e.key === "Backspace") && selRef.current !== null) { e.preventDefault(); delRef.current(selRef.current); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 5000); return () => clearTimeout(t); }, [note]);
  const k = useKernel();
  const chips = spec.chips ?? ["h", "x", "z", "cx", "measure"];

  const latest = useRef(code);
  latest.current = code;
  useEffect(() => { if (spec.fresh) return; const t = setTimeout(() => save(`code:${spec.id}`, code), 300); return () => clearTimeout(t); }, [code, spec.id, spec.fresh]);
  useEffect(() => () => { if (!spec.fresh) save(`code:${spec.id}`, latest.current); }, [spec.id, spec.fresh]);

  const boxMap = useMemo(() => Object.fromEntries((spec.boxes ?? []).map((b) => [b.name, b])), [spec.boxes]);
  const opts = useMemo(() => ({ boxes: Object.fromEntries((spec.boxes ?? []).map((b) => [b.name, { nq: b.nq }])) }), [spec.boxes]);
  const reparse = useCallback((c: string) => parseCircuit(c, opts), [opts]);
  const parsed = useMemo(() => reparse(code), [code, reparse]);
  const circuit = parsed.circuit;
  const L = useMemo(() => (circuit ? layout(circuit) : null), [circuit]);
  const sim = useMemo(() => (circuit && parsed.issues.length === 0 ? simulate(circuit, boxMap) : null), [circuit, parsed.issues, boxMap]);
  const preview = useMemo(() => (circuit && sim ? outcomes(circuit, sim) : null), [circuit, sim]);
  // One qubit: show it on the Bloch sphere, following each gate's path when we can.
  const turns = useMemo(() => (circuit && circuit.nq === 1 && parsed.issues.length === 0 ? circuitTurns(circuit) : null), [circuit, parsed.issues]);
  const blochVec = circuit?.nq === 1 && sim && !turns ? blochOf(sim) : null;
  const blind = !!spec.blind && !!spec.target;
  const hasBloch = !blind && circuit?.nq === 1 && !!(turns || blochVec);

  // A short "updating" pulse whenever the preview changes, so the change is visible.
  const previewKey = preview ? JSON.stringify(preview.dist) : "";
  const [updating, setUpdating] = useState(false);
  const firstPreview = useRef(true);
  useEffect(() => {
    if (firstPreview.current) { firstPreview.current = false; return; }
    setUpdating(true);
    const t = setTimeout(() => setUpdating(false), 450);
    return () => clearTimeout(t);
  }, [previewKey]);
  const matched = !!(!blind && spec.target && preview && sim && distance(preview.dist, spec.target) < 0.01
    && (!spec.amps || spec.amps(Array.from(sim.re, (r, i) => [r, sim.im[i]] as [number, number]))));

  // Which ops light up: the code line under the cursor, or the selected gate.
  const selOp = circuit?.ops.find((o) => o.id === selected) ?? null;
  const hot = useMemo(() => {
    const s = new Set<number>();
    circuit?.ops.forEach((o) => { if (o.src.line === cursorLine) s.add(o.id); });
    return s;
  }, [circuit, cursorLine]);
  const marks = useMemo(() => ({
    hot: selOp ? [selOp.src.line] : [],
    errors: parsed.issues.map((i) => ({ line: i.line, message: i.message })),
  }), [selOp, parsed.issues]);

  const apply = (next: { code: string; line: number } | null) => {
    if (!next) return;
    setCode(next.code);
    setSelected(null);
    setOut(null);
    requestAnimationFrame(() => editor.current?.revealLine(next.line));
  };

  /** Turns a chip + wires into an op, or explains why not. */
  const makeOp = (chip: Chip, q: number, q2?: number): Op | null => {
    if (!circuit) return null;
    if (chip === "measure") {
      if (circuit.nc <= q) {
        setNote(circuit.nc === 0
          ? `This circuit has no classical bits to store a measurement. Use ${circuit.name}.measure_all() or QuantumCircuit(${circuit.nq}, ${circuit.nq}).`
          : `There is no classical bit ${q} to measure into.`);
        return null;
      }
      return { kind: "measure", q, c: q };
    }
    if (TWO.includes(chip)) return { kind: "g2", name: chip as "cx", a: q, b: q2! };
    // Placed at a quarter turn; the angle is then changed in the code.
    if (chip === "ry") return { kind: "g1p", name: "ry", theta: Math.PI / 2, thetaSrc: "pi/2", q };
    return { kind: "g1", name: chip as "h", q };
  };

  /** Places a chip into insertion gap `gap` (= before column `gap`) on wire q. */
  const placeAt = (chip: Chip, col: number, q: number) => {
    if (!circuit || !L) return;
    if (TWO.includes(chip)) {
      if (circuit.nq < 2) { setNote("Two-qubit gates need a circuit with at least 2 qubits."); setPlacing(null); return; }
      setPlacing({ chip, control: { gap: col, q } });
      return;
    }
    const op = makeOp(chip, q);
    setPlacing(null);
    if (op) apply(insertOp(code, parsed, op, indexForColumn(L.at, col)));
  };

  const onSlot = (col: number, q: number) => {
    if (!placing || !L) return;
    if (placing.control) {
      const op = makeOp(placing.chip, placing.control.q, q);
      setPlacing(null);
      if (op) apply(insertOp(code, parsed, op, indexForColumn(L.at, placing.control.gap)));
    } else placeAt(placing.chip, col, q);
  };

  const finishMove = (d: Extract<Drag, { kind: "move" }>, col: number, q: number) => {
    if (!circuit || !L) return;
    const op = { ...d.placed.op } as Op;
    const shift = q - d.q0;
    const ok = (x: number) => x >= 0 && x < circuit.nq;
    if (op.kind === "g1" || op.kind === "g1p" || op.kind === "measure" || op.kind === "reset") { op.q += shift; if (!ok(op.q)) return; }
    else if (op.kind === "g2") { op.a += shift; op.b += shift; if (!ok(op.a) || !ok(op.b)) return; }
    else if (op.kind === "g3") { op.a += shift; op.b += shift; op.c += shift; if (![op.a, op.b, op.c].every(ok)) return; }
    else return;
    if (op.kind === "measure" && shift !== 0) { if (circuit.nc <= op.q) return; op.c = op.q; }
    apply(moveOp(code, parsed, d.placed.id, indexForColumn(L.at, col, d.index), op, reparse));
  };

  // Pointer-driven drag (mouse and touch alike). A press without movement is a tap.
  const begin = (e: RPointerEvent, d: Drag) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let state = { ...d, x: x0, y: y0, over: null as string | null, active: false };
    let raf = 0;
    const slotAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot ?? null;
    // Auto-scroll: keeps going every frame while the pointer stays near an edge, faster the closer it is.
    const edgeScroll = () => {
      raf = 0;
      const el = scroller.current;
      if (!el || !state.active) return;
      const r = el.getBoundingClientRect();
      if (state.y < r.top - 32 || state.y > r.bottom + 32) return;
      const depth = state.x < r.left + EDGE ? state.x - (r.left + EDGE) : state.x > r.right - EDGE ? state.x - (r.right - EDGE) : 0;
      if (!depth) return;
      const before = el.scrollLeft;
      el.scrollLeft += Math.sign(depth) * Math.max(2, Math.round(EDGE_SPEED * Math.min(1, Math.abs(depth) / EDGE)));
      if (el.scrollLeft === before) return; // already at that end
      state = { ...state, over: slotAt(state.x, state.y) };
      setDrag(state);
      raf = requestAnimationFrame(edgeScroll);
    };
    const move = (ev: PointerEvent) => {
      const active = state.active || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6;
      state = { ...state, x: ev.clientX, y: ev.clientY, active, over: active ? slotAt(ev.clientX, ev.clientY) : null };
      setDrag(state);
      if (active && !raf) raf = requestAnimationFrame(edgeScroll);
    };
    const up = (ev: PointerEvent) => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      setDrag(null);
      if (!state.active) {
        // Tap
        if (d.kind === "chip") setPlacing((p) => (p?.chip === d.chip ? null : { chip: d.chip }));
        else { setPlacing(null); setSelected((s) => (s === d.placed.id ? null : d.placed.id)); }
        return;
      }
      const over = slotAt(ev.clientX, ev.clientY);
      if (!over) return;
      const [col, q] = over.split(":").map(Number);
      if (d.kind === "chip") placeAt(d.chip, col, q);
      else finishMove(d, col, q);
    };
    const cancel = () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setDrag(null); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    setNote(null);
    setDrag(state);
  };

  const run = async () => {
    if (!circuit && !code.trim()) return;
    const t0 = performance.now();
    setRunning("Running…");
    setOut(null);
    const preamble = (spec.boxes ?? []).map((b) => `import workshop as _w\n${b.name} = _w.phase_box(${JSON.stringify(b.label)}, ${JSON.stringify(b.phase)})`).join("\n");
    await kernel.reset(spec.id);
    const r = await kernel.run(code, spec.id, { preamble, onStatus: setRunning });
    let results: CircuitResults | null = null;
    if (r.ok && circuit) results = await kernel.results(spec.id, circuit.name, spec.shots ?? 1000);
    let passed: boolean | null = null;
    if (spec.target && results) {
      passed = results.ok && distance(results.dist, spec.target) < 0.01 && (!spec.amps || (!!results.amps && spec.amps(results.amps)));
    }
    // Real runs in the browser finish in a blink; hold the "running" state long enough to read as work.
    const wait = MIN_RUN_MS - (performance.now() - t0);
    if (wait > 0) await new Promise((res) => setTimeout(res, wait));
    const o = { run: r, results, passed };
    setRuns((n) => n + 1);
    setOut(o);
    setRunning(null);
    onRun?.(o);
  };

  const reset = () => {
    if (!spec.fresh && !confirm("Start this exercise over? Your code here will be replaced with the starter code.")) return;
    setCode(spec.starter);
    setOut(null);
    setSelected(null);
    if (solShown) { setSolShown(false); onSolution?.(false); }
  };

  // Controlled from outside: load the solution or the starter when the flag flips.
  const firstSol = useRef(true);
  useEffect(() => {
    if (showSolution === undefined || !spec.solution) return;
    if (firstSol.current) { firstSol.current = false; if (!showSolution) return; }
    setCode(showSolution ? spec.solution : spec.starter);
    setOut(null);
    setSelected(null);
    setSolShown(showSolution);
  }, [showSolution, spec.solution, spec.starter]);

  const toggleSolution = () => {
    const next = !solShown;
    setCode(next ? spec.solution! : spec.starter);
    setOut(null);
    setSelected(null);
    setSolShown(next);
    onSolution?.(next);
  };

  const slots = drag?.active || placing ? (placing?.control ? { pick: { gap: placing.control.gap, exclude: placing.control.q } } : {}) : null;
  const nbits = blind ? Object.keys(spec.target!)[0].length : preview?.register === "" || !preview ? circuit?.nq ?? 1 : Object.keys(preview.dist)[0]?.length ?? circuit?.nq ?? 1;
  const placingText = placing
    ? placing.control
      ? `Now tap the ${placing.chip === "swap" ? "other qubit" : "target qubit"} (control: q${placing.control.q}).`
      : `Tap a + to place ${CHIP_LABEL[placing.chip]}${TWO.includes(placing.chip) ? ` on its ${placing.chip === "swap" ? "first qubit" : "control qubit"}` : ""}. Tap ${CHIP_LABEL[placing.chip]} again to cancel.`
    : null;
  const pyErr = out?.run.error;
  selRef.current = selOp?.src.editable ? selOp.id : null;
  delRef.current = (id: number) => apply(deleteOp(code, parsed, id));
  const selLine = selOp ? code.split("\n")[selOp.src.line]?.trim() : "";
  const status = note ?? placingText ?? (selOp
    ? (selOp.src.editable ? `${selLine}: tap × to delete, or drag to move` : `${selLine}: edit this one in the code`)
    : "Tap a gate below, then a + on the circuit. Or drag it there.");

  return (
    <div className="lab-wrap">
    <div className={`lab${hasBloch ? " has-bloch" : ""}`}>
      {/* Circuit */}
      <section className="lab-circuit" aria-label="Circuit">
        <div className="lab-scroll" ref={scroller} onClick={(e) => {
          const t = e.target as Element;
          if (!t.closest("[data-op], [data-del]")) setSelected(null);
          if (!t.closest("[data-slot]")) setPlacing(null);
        }}>
          {circuit && L ? (
            <CircuitView circuit={circuit} layout={L} boxes={boxMap} hot={hot} selected={selected} slots={slots}
              over={drag?.over ?? null} onSlot={onSlot} onDelete={(id) => delRef.current(id)}
              onOpPointerDown={(e, p, i) => { e.stopPropagation(); begin(e, { kind: "move", placed: p, index: i, q0: anchorQ(p.op) }); }} />
          ) : (
            <p className="lab-empty">Start with <code>qc = QuantumCircuit(2)</code> to see your circuit here.</p>
          )}
        </div>
        <p className={`lab-status${note ? " warn" : placing ? " on" : ""}`} aria-live="polite"><span key={status} className="status-t">{status}</span></p>
        <div className="chips" role="toolbar" aria-label="Gates: tap, then tap a wire, or drag onto a wire">
          {chips.map((c) => (
            <button key={c} className={`chip${placing?.chip === c ? " on" : ""}${TWO.includes(c) || c === "ry" ? " two" : ""}${c === "measure" ? " meas" : ""}`}
              onPointerDown={(e) => begin(e, { kind: "chip", chip: c })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setPlacing({ chip: c }); }}
              aria-pressed={placing?.chip === c} title={c === "measure" ? "Measure" : `${CHIP_LABEL[c]} gate`}>
              {c === "measure" ? <MeterIcon /> : CHIP_LABEL[c]}
            </button>
          ))}
        </div>
      </section>

      {/* Bloch sphere (one-qubit circuits only) */}
      {hasBloch && (
        <section className="lab-bloch" aria-label="Bloch sphere">
          <div className="res-head"><h4><Icon name="globe" size={16} />Bloch sphere</h4><span className="match">Drag to turn</span></div>
          <Bloch turns={turns} vector={blochVec} size={240} probs={false} />
        </section>
      )}

      {/* Code */}
      <section className={`lab-code${showCode ? "" : " closed"}`} aria-label="Code">
        <button className="lab-code-toggle" onClick={() => setShowCode((s) => !s)} aria-expanded={showCode}>
          <span className="lct-l"><Icon name="code" size={16} />Code</span>
          <span className="lct-r">{showCode ? "Hide" : "Show"}<Icon name="chevron-down" size={16} className={showCode ? "flip" : ""} /></span>
        </button>
        {showCode && (
          <>
            <div onFocus={() => setEditorFocus(true)} onBlur={() => setTimeout(() => setEditorFocus(false), 150)}>
              <CodeEditor ref={editor} value={code} onChange={(v) => { setCode(v); setOut(null); }} onCursorLine={setCursorLine} marks={marks} />
            </div>
            {editorFocus && (
              <div className="keybar" onPointerDown={(e) => e.preventDefault()}>
                {KEYS.map((key) => <button key={key} onClick={() => editor.current?.insert(key === "Tab" ? "    " : key)}>{key}</button>)}
                <button onClick={() => editor.current?.undo()} aria-label="Undo"><Icon name="undo" size={18} /></button>
                <button onClick={() => editor.current?.redo()} aria-label="Redo"><Icon name="redo" size={18} /></button>
              </div>
            )}
            {parsed.issues.length > 0 && (
              <ul className="issues">
                {parsed.issues.map((i, n) => <li key={n}><b>Line {i.line + 1}:</b> {i.message}</li>)}
              </ul>
            )}
            {parsed.opaque.length > 0 && parsed.issues.length === 0 && (
              <p className="lab-fine">Line {parsed.opaque.map((l) => l + 1).join(", ")} does something the live preview can't follow. Run it to see what Qiskit does.</p>
            )}
          </>
        )}
      </section>

      {/* Results */}
      <section className={`lab-results${running ? " busy" : ""}${updating && !running ? " updating" : ""}`} aria-label="Results" aria-busy={!!running}>
        <div className="res-head">
          <h4>
            <Icon name={out?.results?.ok || running ? "chart" : blind ? "target" : "eye"} size={16} />
            {running ? "Qiskit" : out?.results?.ok ? `Qiskit, ${spec.shots ?? 1000} shots` : blind ? "Target" : "Live preview"}
            {(running || (updating && !blind)) && <span className="spin" aria-hidden />}
          </h4>
          {spec.target && (
            <span key={out?.passed ? "agree" : matched ? "match" : "target"} className={`match${(out?.passed ?? matched) ? " yes" : ""}`}>
              {out?.passed ? <><Icon name="check" size={15} />Qiskit agrees</> : matched ? <><Icon name="check" size={15} />Matches the target</> : blind && !out ? "Run to check" : "Target: dashed bars"}
            </span>
          )}
        </div>
        {out?.results?.ok ? (
          <Bars key={`run-${runs}`} grow measured={!!out.results.counts} counts={out.results.counts ?? undefined} dist={out.results.counts ? undefined : out.results.dist} target={spec.target} nbits={nbits} title="Qiskit results" />
        ) : blind ? (
          <>
            <Bars target={spec.target} nbits={nbits} title="Target" blind />
            <p className="lab-blind"><Icon name="eye-off" size={16} /><span>No live preview here. Run it with Qiskit to see what your circuit gives.</span></p>
          </>
        ) : preview ? (
          <Bars dist={preview.dist} target={spec.target} nbits={nbits} title="Preview" />
        ) : (
          <p className="lab-fine">Fix the code above to see a preview.</p>
        )}
        {!out && !running && !blind && preview && (preview.register === "" || sim?.approx) && (
          <p className="lab-fine">{preview.register === "" ? "No measurement yet: this shows what you'd get if you measured every qubit." : ""}{sim?.approx ? " (Approximate: this circuit uses gates after measuring.)" : ""}</p>
        )}

        {pyErr && (
          <div className="pyerr">
            <b>{pyErr.name}{pyErr.line ? ` on line ${pyErr.line}` : ""}</b>
            <p>{pyErr.hint || pyErr.message}</p>
            <details><summary>Details</summary><pre>{pyErr.traceback}</pre></details>
          </div>
        )}
        {out?.run.stdout && <pre className="stdout">{out.run.stdout}</pre>}
        {out?.run.value?.type === "text" && <pre className="stdout">{out.run.value.data}</pre>}
        {[...(out?.run.figures ?? []), ...(out?.run.value?.type === "png" ? [out.run.value.data] : [])].map((f, i) => (
          <img key={i} className="fig" src={`data:image/png;base64,${f}`} alt="Plot from your code" />
        ))}
        {out?.passed === false && <p className="lab-fine warn">Not quite: Qiskit's result doesn't match the dashed target yet.</p>}

        {running && <RunOverlay status={running} shots={spec.shots ?? 1000} />}

        <div className="run-row">
          <button className="btn primary" onClick={run} disabled={!!running || k.status === "failed"}>
            {running ? <><span className="spin light" aria-hidden />Running…</> : k.status === "failed" ? "Python failed to load"
              : <><Icon name="play" size={16} />{k.status === "ready" ? "Run with Qiskit" : "Run (loading…)"}</>}
          </button>
          <button className="btn ghost" onClick={reset} aria-label="Start over" title="Start over"><Icon name="rotate-ccw" size={16} /><span className="hide-xs">Start over</span></button>
        </div>
        {spec.solution && showSolution === undefined && (
          <div className="sol-row">
            <button className={`btn${solShown ? " on" : ""}`} onClick={(e) => { toggleSolution(); e.currentTarget.blur(); }} aria-pressed={solShown}>{solShown ? <><Icon name="rotate-ccw" size={16} />Back to the start</> : <><Icon name="eye" size={16} />Show solution</>}</button>
          </div>
        )}
      </section>

      {drag?.active && createPortal(
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          {drag.kind === "chip" ? (drag.chip === "measure" ? <MeterIcon /> : CHIP_LABEL[drag.chip]) : "•"}
        </div>,
        document.body,
      )}
    </div>
    </div>
  );
}

/**
 * Covers the results card while Qiskit runs: a shot counter climbing toward the total and bars
 * filling in at random, so the wait reads as the circuit being run again and again.
 */
function RunOverlay({ status, shots }: { status: string; shots: number }) {
  const [n, setN] = useState(0);
  const counting = status === "Running…";
  useEffect(() => {
    if (!counting) { setN(0); return; }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      // Eases toward the total over the minimum run time, never quite reaching it.
      const t = (now - t0) / MIN_RUN_MS;
      setN(Math.min(shots - 1, Math.round(shots * (1 - Math.exp(-3 * t)) / (1 - Math.exp(-3)))));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [counting, shots]);
  return (
    <div className="run-overlay" role="status" aria-live="polite">
      <div className="ro-bars" aria-hidden>{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 110}ms` }} />)}</div>
      {counting ? (
        <>
          <b className="ro-count">{n.toLocaleString()} <small>/ {shots.toLocaleString()} shots</small></b>
          <span className="ro-msg">Running your circuit with Qiskit…</span>
          <span className="ro-track"><i style={{ width: `${(n / shots) * 100}%` }} /></span>
        </>
      ) : (
        <span className="ro-msg">{status}</span>
      )}
    </div>
  );
}

const anchorQ = (op: Op) => (op.kind === "g2" || op.kind === "g3" ? op.a : op.kind === "box" || op.kind === "barrier" ? op.qubits[0] : op.q);

const MeterIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-label="Measure" className="meter-ic">
    <path d="M4 16 A8 8 0 0 1 20 16" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M12 16 L17 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
