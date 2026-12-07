/**
 * qiskit2026 deck: 20-minute talk + lab + 5-minute wrap-up. Press P for the presenter view
 * (notes and timings), O for the overview, F for fullscreen.
 *
 * Order: cover → recap of the day's ideas → Qiskit and its four steps → build, run, read →
 * bit order → optimize and real hardware → lab. Level solutions are on demand during the lab.
 */
import { Fragment, Steps, useStep } from "../../../slides/Fragment";
import { Badge } from "../../../ui/Badge";
import { BADGES, CONCEPTS, CORE, FOLLOW, type Level } from "../levels";
import { CircuitLab, type LabSpec } from "../../../lab/CircuitLab";
import { kernel } from "../../../kernel/kernel";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { SANDBOX_CHIPS, SANDBOX_STARTER } from "../SandboxPage";
import { AmpBars, Code, Frame, JoinHint, Label, ProbBars, QR, Recap, Stepper, type TimedSlide } from "./ui";
import { CircuitView } from "../../../circuit/CircuitView";
import { parseCircuit } from "../../../circuit/parse";
import { layout } from "../../../circuit/layout";
import { Bloch, gateTurn, type Turn } from "../../../circuit/Bloch";
import { Ket } from "../../../ui/math";
import ibmLogo from "./logos/ibm.svg";
import qiskitLogo from "./logos/qiskit.svg";
import cirqLogo from "./logos/cirq.svg";
import pennylaneLogo from "./logos/pennylane.svg";
import nvidiaLogo from "./logos/nvidia.svg";
import awsLogo from "./logos/aws.svg";
import pampangaSeal from "./logos/pampanga-state-seal.png";
import starlabLogo from "./logos/starlab.png";
import qcspLogo from "./logos/qcsp.png";
import dostLogo from "./logos/dost.svg";
import ibmShot from "./img/ibm-platform.png";
import colabShot from "./img/colab.png";

/** A static circuit drawing from code. */
function Circ({ code, zoom = 2.2, hot = [] as number[] }: { code: string; zoom?: number; hot?: number[] }) {
  const c = parseCircuit(code).circuit!;
  return <div style={{ zoom }}><CircuitView circuit={c} layout={layout(c)} hot={new Set(hot)} /></div>;
}

/**
 * 35/65 slide: the task on the left, the live lab cell on the right. The cell opens on the starter
 * code (what participants see); "Show solution" loads the answer and reveals `answer` on the left.
 */
function LiveSlide({ title, children, answer, lab }: { title: ReactNode; children?: ReactNode; answer?: ReactNode; lab: LabSpec }) {
  useEffect(() => { kernel.boot(); }, []);
  const [shown, setShown] = useState(false);
  return (
    <section className="slide qt live">
      <div className="live-info">
        <h2 className="qt-title">{title}</h2>
        {children}
        {lab.solution && (
          <button className={`live-sol${shown ? " on" : ""}`} data-interactive
            onClick={(e) => { setShown((v) => !v); e.currentTarget.blur(); }}>{shown ? "↺ Back to the start" : "Show solution"}</button>
        )}
        {answer && <div className={`live-answer${shown ? " on" : ""}`} aria-hidden={!shown}>{answer}</div>}
      </div>
      <div className="live-lab" data-interactive>
        <CircuitLab spec={{ ...lab, fresh: true }} showSolution={shown} onSolution={setShown} />
      </div>
    </section>
  );
}

/** The solution slide for a lab level. */
function solution(level: Level, n: number): TimedSlide {
  const last = level.stages[level.stages.length - 1];
  const S: TimedSlide = () => (
    <LiveSlide title={<>Level {n}: {level.title}</>}
      lab={{ id: `slide-${level.id}`, starter: level.starter, solution: level.answerCode, chips: level.chips, boxes: level.boxes?.(), target: last.target, amps: last.amps }}
      answer={<>
        <p className="live-key"><span>The key line</span><code>{level.solution.split("\n")[0].replace(/\s+#.*$/, "")}</code></p>
        <p className="live-why">{level.outro}</p>
      </>}>
      {level.badge && <div className="live-badge"><Badge id={level.badge} earned size={96} /><span>{BADGES[level.badge].name}</span></div>}
      <div className="live-task">{level.stages.map((st, i) => <p key={i}>{st.prompt}</p>)}</div>
    </LiveSlide>
  );
  S.nav = true;
  S.notes = `ON DEMAND: show this only if many people are stuck on Level ${n}, ${level.title}.

It opens on the starter code, exactly what they see. Ask the room what to add, try their ideas live, then press "Show solution": it loads the answer and reveals the key line and why it works.`;
  return S;
}

/* ───────────────────────── Part 1: talk ───────────────────────── */

const Title: TimedSlide = () => (
  <section className="slide qt s-title">
    <div>
      <h1 className="t-main">Your first <em>quantum programs</em>, with Qiskit</h1>
      <p className="t-join">Scan this now. Python takes a moment to load.</p>
      <JoinHint className="t-hint" />
    </div>
    <div className="t-qr"><QR size={760} /></div>
  </section>
);
Title.secs = 60;
Title.notes = `Get phones out FIRST. Python + Qiskit is a ~35 MB download and takes ~30 s on a phone, so it must start loading now, while I talk.

"Scan this. If you can't, type jabez.dev and tap the first link. No account, nothing to install. Leave the tab open."

Check the room: hands up if the page says "Qiskit ready" (green dot at the top). Venue Wi-Fi is the risk. If it's slow, people can pair up on one device.`;

const AboutMe: TimedSlide = () => (
  <Frame className="s-me">
    <div className="me">
      <div>
        <h1 className="me-hi">Hi, I'm <em>Jab</em></h1>
        <p className="me-sub">Engr. Jabez Ayson, ECE, ECT</p>
      </div>
      <div className="me-list">
        <Fragment className="me-row wide">
          <div className="me-logo"><img src={starlabLogo} alt="STARLab: Space Technologies and Applications Research Laboratory" /></div>
          <div>
            <h3>Data Scientist at STARLab</h3>
            <p><b>Adamson University</b></p>
            <span className="me-tag"><img src={dostLogo} alt="DOST" />STArQE: Quantum Algorithms Development for E-Vehicle and Renewable Energy</span>
          </div>
        </Fragment>
        <Fragment className="me-row">
          <div className="me-logo"><img src={qcspLogo} alt="QCSP" style={{ width: 96, imageRendering: "auto" }} /></div>
          <div>
            <h3>Member, QCSP</h3>
            <p>Quantum Computing Society of the Philippines</p>
          </div>
        </Fragment>
        <Fragment className="me-row">
          <div className="me-logo"><img src={pampangaSeal} alt="Pampanga State University" /></div>
          <div>
            <h3>Registered Electronics Engineer and Electronics Technician</h3>
            <p>Graduated from <b>Pampanga State University</b></p>
          </div>
        </Fragment>
      </div>
    </div>
  </Frame>
);
AboutMe.secs = 45;
AboutMe.notes = `Quick intro, 30–45 seconds. Phones should be loading Python in the background from the previous slide.

STARLab: Space Technologies and Applications Research Laboratory at Adamson University. STArQE is a DOST-PCIEERD-funded project: "Quantum Algorithms Development for E-Vehicle and Renewable Energy". (Check the wording you want to use for it.)

QCSP: Quantum Computing Society of the Philippines.

Registered ECE and ECT, graduated from Pampanga State University.`;

const FiveBadges: TimedSlide = () => (
  <Frame title="Today in five ideas" sub="You've heard all five today. A quick recap, then we build them in code.">
    <div className="five">
      {CONCEPTS.map((b, i) => (
        <Fragment key={b} className="five-item">
          <Badge id={b} earned={false} size={190} />
          <h3>{BADGES[b].name}</h3>
          {i === 4 && <p className="q">One of these is special.</p>}
        </Fragment>
      ))}
    </div>
  </Frame>
);
FiveBadges.secs = 45;
FiveBadges.notes = `Click through the five. Name each one and point back to the earlier talk that covered it. The next three slides recap them in one minute each.

On tunneling: "You'll notice something odd about this one in the lab." Don't explain. The wrap-up does (tunneling is an annealer idea, not a gate).`;

/* ── Recap 1: one qubit on the Bloch sphere (interactive) ── */

const RECAP_GATES = ["h", "x", "z", "s"] as const;
function QubitPlayground() {
  const [gates, setGates] = useState<string[]>([]);
  const turns = gates.map((g) => gateTurn(g)!) as Turn[];
  const press = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => { fn(); e.currentTarget.blur(); };
  return (
    <div className="qp" data-interactive>
      <Bloch turns={turns} size={560} />
      <div className="qp-side">
        <div className="qp-btns">
          {RECAP_GATES.map((g) => (
            <button key={g} className="qp-g" onClick={press(() => setGates((a) => [...a, g]))}>{g.toUpperCase()}</button>
          ))}
          <button className="qp-reset" onClick={press(() => setGates([]))}>Reset</button>
        </div>
        <p className="qp-hist"><Ket>0</Ket>{gates.map((g, i) => <span key={i}> → <b>{g.toUpperCase()}</b></span>)}</p>
      </div>
    </div>
  );
}

const RecapQubit: TimedSlide = () => (
  <Frame title="A qubit: an arrow on a sphere" className="recap-qubit">
    <div className="rq">
      <div className="rq-text">
        <p>It starts at <Ket>0</Ket>, the top.</p>
        <p><b>H</b> tips it onto the equator: half 0, half 1. <span className="q">Superposition.</span></p>
        <p><b>X</b> flips it over. <b>Z</b> and <b>S</b> turn it around the middle.</p>
        <p>Measuring snaps it to the top or the bottom. The closer the arrow is to a pole, the likelier that answer.</p>
      </div>
      <QubitPlayground />
    </div>
  </Frame>
);
RecapQubit.secs = 75;
RecapQubit.notes = `Live: click the gate buttons. Drag the sphere to turn it.

1. H: the arrow swings to the equator. Bars: 50/50. "That's superposition."
2. H again: it swings back to |0⟩. Plant this: "two H's undo each other". Level 3 is built on it.
3. Reset, then X: straight to the bottom, |1⟩.
4. H then Z: the arrow spins around the equator to the other side. Probabilities don't change (still 50/50) but the state did. That hidden difference is what interference uses.

The same sphere is on their phones in follow-along A, Level 1 and Level 3.`;

/* ── Recap 2: two qubits ── */

const RecapTwo: TimedSlide = () => (
  <Frame title="Two qubits: entanglement and measurement">
    <div className="r2">
      <div className="r2-col">
        <Label>Two separate coins</Label>
        <ProbBars labels={["00", "01", "10", "11"]} probs={[0.25, 0.25, 0.25, 0.25]} h={200} />
      </div>
      <Fragment className="r2-col">
        <Label q>Two entangled qubits</Label>
        <ProbBars labels={["00", "01", "10", "11"]} probs={[0.5, 0, 0, 0.5]} h={200} />
      </Fragment>
    </div>
    <Fragment><p className="statement-sm">Each one alone is a coin flip. <em>Together, they always agree.</em> Measuring picks one answer, and it stays picked.</p></Fragment>
  </Frame>
);
RecapTwo.secs = 60;
RecapTwo.notes = `Two independent coins: all four outcomes, 25% each.

Click: entangled. Only 00 and 11. Measure one qubit and you know the other instantly. That's entanglement.

Measurement: once you look, you get ordinary bits. You can't go back and look at the superposition. We'll see this again in code.`;

/* ── Recap 3a: interference, the plain version (waves) ── */

/** One sine wave across `w` px, amplitude `a`, flipped when `inv`. */
const wave = (w: number, y: number, a: number, inv = false) => {
  let d = "";
  for (let x = 0; x <= w; x += 4) d += `${x ? "L" : "M"}${x} ${(y - (inv ? -1 : 1) * a * Math.sin((x / w) * 4 * Math.PI)).toFixed(1)}`;
  return d;
};

function WavePanel({ title, inv, result }: { title: string; inv?: boolean; result: string }) {
  const W = 560;
  return (
    <div className="wv">
      <Label q={!inv}>{title}</Label>
      <svg viewBox={`0 0 ${W + 150} 330`} width={W + 150} height={330} aria-hidden>
        <text x="0" y="58" className="wv-l">Wave A</text>
        <path d={wave(W, 50, 26)} className="wv-a" transform="translate(140 0)" />
        <text x="0" y="148" className="wv-l">Wave B</text>
        <path d={wave(W, 140, 26, inv)} className={`wv-b${inv ? " inv" : ""}`} transform="translate(140 0)" />
        <path d="M140 196 H700" className="wv-rule" />
        <text x="0" y="268" className="wv-l strong">Together</text>
        <path d={inv ? `M0 260 H${W}` : wave(W, 260, 52)} className="wv-sum" transform="translate(140 0)" />
      </svg>
      <p className="wv-r">{result}</p>
    </div>
  );
}

const RecapWaves: TimedSlide = () => (
  <Frame title="Interference: like waves" sub="Two waves meet. What you get depends on whether they line up.">
    <div className="wvs">
      <WavePanel title="In step" result="They add up: a bigger wave." />
      <Fragment><WavePanel title="Out of step" inv result="They cancel: nothing left." /></Fragment>
    </div>
    <Fragment><p className="statement-sm">Qubits do the same. A quantum program is arranged so the <em>wrong answers cancel</em> and the <em>right answer adds up</em>.</p></Fragment>
  </Frame>
);
RecapWaves.secs = 45;
RecapWaves.notes = `The simple version first. Everyone has seen water waves or noise-cancelling headphones.

Left: two waves in step, crest on crest: you get a bigger wave.
Click. Right: one is flipped, crest on trough: they wipe each other out. That's how noise-cancelling headphones work.

Click. That's the whole trick of a quantum algorithm: set things up so the wrong answers cancel and the right one adds up. The next slide shows it with two H gates.`;

/* ── Recap 3b: interference as paths that add or cancel ── */

function Paths() {
  const z = useStep() >= 1;
  // Node positions
  const S = { x: 110, y: 230 }, m0 = { x: 450, y: 110 }, m1 = { x: 450, y: 350 }, e0 = { x: 790, y: 110 }, e1 = { x: 790, y: 350 };
  const edge = (a: { x: number; y: number }, b: { x: number; y: number }, sign: "+" | "−", k: string) => {
    const mx = a.x + (b.x - a.x) * 0.36, my = a.y + (b.y - a.y) * 0.36;
    return (
      <g key={k} className={`ip-e${sign === "−" ? " neg" : ""}`}>
        <path d={`M${a.x + 34} ${a.y}L${b.x - 34} ${b.y}`} />
        <circle cx={mx} cy={my} r={20} /><text x={mx} y={my + 9} textAnchor="middle">{sign}</text>
      </g>
    );
  };
  const node = (p: { x: number; y: number }, label: string, k: string, extra = "") => (
    <g key={k} className={`ip-n ${extra}`.trim()}>
      <circle cx={p.x} cy={p.y} r={34} />
      <text x={p.x} y={p.y + 12} textAnchor="middle">{label}</text>
    </g>
  );
  return (
    <>
    <Steps n={1} />
    <svg viewBox="0 0 1100 460" width={1100} height={460} className="ip" aria-label="Paths through two H gates. The two paths to one answer cancel; the two paths to the other add up.">
      <text x={280} y={36} className="ip-gate" textAnchor="middle">H</text>
      <text x={620} y={36} className="ip-gate" textAnchor="middle">H</text>
      {z && <text x={450} y={36} className="ip-gate q" textAnchor="middle">Z</text>}
      {edge(S, m0, "+", "a")}{edge(S, m1, "+", "b")}
      {edge(m0, e0, "+", "c")}{edge(m0, e1, "+", "d")}
      {edge(m1, e0, z ? "−" : "+", "e")}{edge(m1, e1, z ? "+" : "−", "f")}
      {node(S, "0", "s")}{node(m0, "0", "m0")}{node(m1, "1", "m1", z ? "flip" : "")}{node(e0, "0", "e0")}{node(e1, "1", "e1")}
      <g className={`ip-out${z ? " off" : ""}`}><text x={850} y={84}>{z ? "+ and − cancel" : "+ and + add up"}</text><text x={850} y={152} className="big">{z ? "0%" : "100%"}</text></g>
      <g className={`ip-out${z ? "" : " off"}`}><text x={850} y={324}>{z ? "+ and + add up" : "+ and − cancel"}</text><text x={850} y={392} className="big">{z ? "100%" : "0%"}</text></g>
    </svg>
    </>
  );
}

const RecapInterference: TimedSlide = () => (
  <Frame title="Interference in a circuit" sub="A qubit can reach an answer along two paths. Each path carries a + or a − sign.">
    <Paths />
    <p className="qt-fine ip-note">Each H splits a path in two. Same signs add up (in step); opposite signs cancel (out of step).</p>
  </Frame>
);
RecapInterference.secs = 60;
RecapInterference.notes = `Two H gates in a row. Each H splits every path into two. Follow the paths from 0 to the end:
• To 0: + and +. They add up: always 0.
• To 1: + and −. They cancel: never 1.
That's why H then H gives back 0 (we saw it on the sphere).

Click: put a Z in the middle. Z flips the sign of the |1⟩ path. Now the paths to 0 cancel and the paths to 1 add up: always 1.

This is EXACTLY Level 3 of the lab. Don't give it away too hard; just leave the picture in their heads.`;

/* ── Qiskit ── */

const LOGO_ROW: [string, string, string][] = [
  [cirqLogo, "Cirq", "Google"],
  [pennylaneLogo, "", "Xanadu"],
  [nvidiaLogo, "CUDA-Q", "NVIDIA"],
  [awsLogo, "Braket", "Amazon"],
];

const WhatIsQiskit: TimedSlide = () => (
  <Frame title="Qiskit: quantum programs in Python" sub="Open source, from IBM. The most widely used quantum SDK. Version 2.x."
    aside={<div className="brand"><img src={ibmLogo} alt="IBM" className="brand-ibm" /><span className="brand-x" /><img src={qiskitLogo} alt="" className="brand-qk" /><span className="brand-name">Qiskit</span></div>}>
    <div className="eco">
      <Fragment className="eco-item main"><Label q>Qiskit SDK</Label><h3>Build and optimize circuits</h3><p>What we use today, running right in your browser.</p></Fragment>
      <Fragment className="eco-item"><Label>Qiskit Runtime</Label><h3>Run on IBM hardware</h3><p>Real quantum computers, over the cloud.</p></Fragment>
      <Fragment className="eco-item"><Label>Aer</Label><h3>Fast simulators</h3><p>Including realistic noise.</p></Fragment>
      <Fragment className="eco-item"><Label>Add-ons</Label><h3>Chemistry, optimization…</h3><p>Ready-made tools for applications.</p></Fragment>
    </div>
    <div className="sdks">
      <span className="sdks-l">Other SDKs, same ideas</span>
      {LOGO_ROW.map(([src, name, by]) => (
        <span key={by} className="sdk"><img src={src} alt={name || "PennyLane"} />{name && <b>{name}</b>}<small>{by}</small></span>
      ))}
    </div>
  </Frame>
);
WhatIsQiskit.secs = 60;
WhatIsQiskit.notes = `Keep it short. The point: Qiskit is just a Python library. If you can write Python, you can write a quantum program.

The SDK builds circuits. Runtime sends them to real machines. Aer simulates fast with noise (not available in the browser, which is fine for today). Add-ons are where real applications live: we'll see one at the end.

Bottom row: other SDKs exist (Cirq from Google, PennyLane from Xanadu, CUDA-Q from NVIDIA, Amazon Braket). Learning one makes the next easy.`;

/* Small pictures for the four steps. */
const StepArt = {
  build: () => <Circ code={"qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)"} zoom={1.25} />,
  optimize: () => (
    <svg viewBox="0 0 330 120" width={330} height={120} className="sa">
      <rect x="8" y="38" width="44" height="44" rx="6" className="sa-box" /><text x="30" y="68" textAnchor="middle" className="sa-t">H</text>
      <path d="M66 60 H108" className="sa-arrow" /><path d="M100 52 L110 60 L100 68" className="sa-arrow" />
      {["Rz", "√X", "Rz"].map((g, i) => (
        <g key={i}><rect x={122 + i * 70} y="38" width="56" height="44" rx="6" className="sa-box q" /><text x={150 + i * 70} y="67" textAnchor="middle" className="sa-t sm">{g}</text></g>
      ))}
    </svg>
  ),
  run: () => (
    <svg viewBox="0 0 330 120" width={330} height={120} className="sa">
      <rect x="40" y="20" width="80" height="80" rx="8" className="sa-chip" />
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${52 + i * 19} 8 V20 M${52 + i * 19} 100 V112 M28 ${32 + i * 19} H40 M120 ${32 + i * 19} H132`} className="sa-pin" />)}
      <circle cx="80" cy="60" r="14" className="sa-q" />
      <text x="160" y="76" className="sa-big">× 1000</text>
    </svg>
  ),
  read: () => (
    <svg viewBox="0 0 330 120" width={330} height={120} className="sa">
      {[[0.5, "00"], [0, "01"], [0, "10"], [0.5, "11"]].map(([p, l], i) => (
        <g key={i}>
          <rect x={40 + i * 66} y={92 - (p as number) * 150} width="44" height={Math.max((p as number) * 150, 3)} rx="3" className={p ? "sa-bar" : "sa-bar zero"} />
          <text x={62 + i * 66} y="116" textAnchor="middle" className="sa-l">{l}</text>
        </g>
      ))}
      <path d="M30 94 H300" className="sa-base" />
    </svg>
  ),
};

const Workflow: TimedSlide = () => (
  <Frame title="Every quantum program has four steps">
    <div className="flow">
      {([
        ["1", "Build", "Write the circuit: qubits and gates.", "qc = QuantumCircuit(2)", StepArt.build],
        ["2", "Optimize", "Rewrite it to fit a real chip.", "transpile(qc, backend)", StepArt.optimize],
        ["3", "Run", "Simulator or real hardware, many shots.", "sampler.run([qc])", StepArt.run],
        ["4", "Read results", "Count the answers.", "get_counts()", StepArt.read],
      ] as const).map(([n, t, d, c, Art]) => (
        <Fragment key={n} className="flow-item">
          <div className="flow-art"><Art /></div>
          <span className="flow-n">{n}</span>
          <h3>{t}</h3>
          <p>{d}</p>
          <code>{c}</code>
        </Fragment>
      ))}
    </div>
  </Frame>
);
Workflow.secs = 45;
Workflow.notes = `IBM calls this "Qiskit patterns": map, optimize, execute, post-process. Same idea, friendlier words.

Today we do Build, Run and Read in the browser. Optimize and real hardware we'll see on slides, and you can try them at home. Watch the purple bar at the top of the next slides: it shows which step we're on.`;

const BELL = `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)
qc.measure_all()`;

const Build: TimedSlide = () => (
  <Frame title="Build: one line of code, one gate" step={[1]}>
    <Stepper code={BELL} reveal={[2, 3, 4, 5]} show="amps"
      frame={["Your circuit goes here", <>Two qubits, both start at <Ket>0</Ket></>]}
      notes={{
        2: <Recap id="superposition">H puts qubit 0 halfway between 0 and 1.</Recap>,
        3: <Recap id="entanglement">CX links qubit 1 to qubit 0. Now they always agree.</Recap>,
        4: <Recap id="measurement">Measuring turns the qubits into ordinary bits.</Recap>,
      }} />
  </Frame>
);
Build.secs = 150;
Build.notes = `The key slide. Click one line at a time; each click adds the gate and shows the state after it.

0. (Slide opens) The dashed box: "This is where our circuit will live. Right now it's empty."
1. QuantumCircuit(2): two wires appear in the box. Two qubits, both start at |00⟩. Amplitude 1 on 00.
2. qc.h(0): superposition (recap note appears under the code). Two bars of 0.71 (that's 1/√2; squared, 50%). Note the label |01⟩: qubit 0 is the RIGHTMOST digit. Plant this now, it comes back.
3. qc.cx(0, 1): entanglement. The |01⟩ bar moves to |11⟩. Qubit 1 now copies qubit 0.
4. measure_all(): we only ever get 00 or 11.

Callback: "This is the Bell circuit from this afternoon's whiteboard. Four lines."`;

const TryAB: TimedSlide = () => (
  <Frame title="Your turn: follow along A and B" dark>
    <div className="try">
      <div className="try-steps">
        <p><b>Open A. Superposition</b> on the lab page.</p>
        <p>Change <code>qc.h(0)</code> to <code>qc.x(0)</code>. Watch the arrow and the bars move as you type.</p>
        <p>Tap a gate button, then tap a wire. The code writes itself.</p>
        <p>Then open <b>B. Entanglement</b> and press <b>Run with Qiskit</b>.</p>
      </div>
      <div className="try-qr"><QR size={380} /><JoinHint /></div>
    </div>
  </Frame>
);
TryAB.secs = 120;
TryAB.notes = `Give them 2 minutes. Do it yourself on the projector (next slide is live).

Point out the two-way sync: typing code redraws the circuit instantly; tapping gates writes code. The preview is instant; "Run with Qiskit" runs the real Qiskit.

On A they also get the Bloch sphere: they can drag it to turn it.

Walk around. If someone's Python is still loading, the preview already works.`;

const SolutionAB: TimedSlide = () => (
  <LiveSlide title="Follow along A and B"
    lab={{ id: "slide-try-ab", starter: FOLLOW[0].starter, solution: FOLLOW[1].starter.replace("qc.draw()", "qc.measure_all()"), chips: ["h", "x", "z", "cx"] }}
    answer={<>
      <div className="live-task">
        <p><b>B.</b> H then CX: only <code>00</code> and <code>11</code>. Each qubit alone is a coin flip, yet they always agree.</p>
      </div>
      <p className="live-why">Try it live: delete the CX (tap it, then ×) and watch <code>01</code> and <code>10</code> come back.</p>
    </>}>
    <div className="live-task">
      <p><b>A.</b> One H gate: the arrow lies on the equator, two equal bars. With X instead, it points straight down: always 1.</p>
    </div>
  </LiveSlide>
);
SolutionAB.secs = 60;
SolutionAB.notes = `Live. It opens on follow-along A, exactly as they have it. Change H to X and back; drag the sphere.

Then "Show solution": it loads B (two qubits, H + CX + measure). Delete the CX to show the difference between superposition and entanglement: without CX, all four outcomes appear.`;

const PeekVsSample: TimedSlide = () => (
  <Frame title="Run and read: two ways to look" step={[3, 4]}>
    <div className="pvs">
      <div className="pvs-col">
        <Label q>Peek inside (simulator only)</Label>
        <Code code="Statevector(qc)" size={36} />
        <AmpBars labels={["00", "01", "10", "11"]} amps={[Math.SQRT1_2, 0, 0, Math.SQRT1_2]} h={180} />
        <p>The exact amplitudes. A real quantum computer can <b>never</b> show you this.</p>
      </div>
      <Fragment className="pvs-col">
        <Label q>Sample it (simulator or real chip)</Label>
        <Code code="sampler.run([qc], shots=1000)" size={36} />
        <div className="pvs-out">
          <pre className="pvs-dict">{"{'00': 503, '11': 497}"}</pre>
          <ProbBars labels={["00", "01", "10", "11"]} probs={[0.503, 0, 0, 0.497]} counts h={150} />
        </div>
        <p>Counts of each answer: all real hardware gives you. Run again: the numbers change, the pattern doesn't.</p>
      </Fragment>
    </div>
  </Frame>
);
PeekVsSample.secs = 90;
PeekVsSample.notes = `Both are for the Bell circuit from the Build slide.

Left: the statevector is a simulator's privilege. Callback to measurement: looking collapses the state, so hardware can't show amplitudes.

Click. Right: "shots" = how many times we run the circuit. Quantum programs are statistical: you read the answer from the histogram.

Ask: "Who got exactly 500/500 on follow-along B?" Nobody. That's sampling. And never 01 or 10: that's entanglement.

(In full code: StatevectorSampler() makes the sampler, and .result()[0].data.meas.get_counts() reads the counts. It's on their lab page, follow-along C.)`;

/* ── Bit order: three qubits, colour-coded ── */

function BitOrderCircuit() {
  const wy = (q: number) => 60 + q * 86;
  return (
    <svg viewBox="0 0 700 260" width={700} height={260} className="bo-cv" aria-label="Three-qubit circuit with an X gate on qubit 0, then every qubit measured">
      {[0, 1, 2].map((q) => (
        <g key={q} className={`bo-w q${q}`}>
          <text x="40" y={wy(q) + 10} textAnchor="end" className="bo-wl">q{q}</text>
          <path d={`M56 ${wy(q)} H430`} className="bo-wire" />
          <path d={`M470 ${wy(q) - 3} H680 M470 ${wy(q) + 3} H680`} className="bo-wire c" />
          <rect x="406" y={wy(q) - 26} width="52" height="52" rx="6" className="bo-box" />
          <path d={`M418 ${wy(q) + 8} A14 14 0 0 1 446 ${wy(q) + 8} M432 ${wy(q) + 8} L442 ${wy(q) - 10}`} className="bo-m" />
        </g>
      ))}
      <g className="bo-w q0">
        <rect x="160" y={wy(0) - 30} width="60" height="60" rx="6" className="bo-box fill" />
        <text x="190" y={wy(0) + 11} textAnchor="middle" className="bo-gt">X</text>
      </g>
    </svg>
  );
}

const BitOrder: TimedSlide = () => (
  <Frame title="The bit-order trap" sub="Qiskit writes qubit 0 on the right.">
    <div className="order">
      <div className="order-left">
        <BitOrderCircuit />
        <Code code={`qc = QuantumCircuit(3)\nqc.x(0)        # flip qubit 0\nqc.measure_all()`} size={36} lineClass={{ 1: "c-q0" }} />
      </div>
      <div className="order-out">
        <Label>Result: 100 or 001?</Label>
        <Fragment>
          <p className="bitstr"><span className="q2">0</span><span className="q1">0</span><span className="q0">1</span></p>
          <p className="order-lab"><span className="q2">qubit 2</span><span className="q1">qubit 1</span><span className="q0">qubit 0</span></p>
        </Fragment>
      </div>
    </div>
    <Fragment><Recap id="measurement">Like place value: the rightmost digit is position 0. You'll need this in Levels 4 and 5.</Recap></Fragment>
  </Frame>
);
BitOrder.secs = 60;
BitOrder.notes = `Ask before clicking: "We flipped qubit 0. What do we see: 100 or 001?" Most say 100.

It's 001. Qiskit is "little-endian": qubit 0 is the least significant bit, written on the right, exactly like place value. The colours match: purple is qubit 0 everywhere.

This is the #1 bug in beginners' Qiskit code, and it's Level 4 of the lab.`;

const RealChips: TimedSlide = () => (
  <Frame title="Optimize: from your circuit to a real chip" sub="Real chips only know a few kinds of gates. Qiskit rewrites your circuit to fit." step={[2]}>
    <div className="opt">
      <div><Label>You write</Label><Circ code={`qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)`} zoom={1.9} /><p className="opt-n">2 gates</p></div>
      <div className="opt-arrow"><span>transpile →</span></div>
      <Fragment>
        <Label q>The chip runs</Label>
        <Circ code={`qc = QuantumCircuit(2)\nqc.rz(pi/2, 0)\nqc.sx(0)\nqc.rz(pi/2, 0)\nqc.rz(pi/2, 1)\nqc.sx(1)\nqc.rz(pi/2, 1)\nqc.cz(0, 1)\nqc.rz(pi/2, 1)\nqc.sx(1)\nqc.rz(pi/2, 1)`} zoom={1.3} />
        <p className="opt-n">10 gates</p>
      </Fragment>
    </div>
    <Fragment className="noise2">
      <p className="statement-sm">More gates, more chances for noise. <em>Error correction</em> is the big race.</p>
      <div className="noise2-bars">
        <div><Label>Simulator</Label><ProbBars labels={["00", "01", "10", "11"]} probs={[0.5, 0, 0, 0.5]} h={110} /></div>
        <div><Label q>Real chip</Label><ProbBars labels={["00", "01", "10", "11"]} probs={[0.47, 0.03, 0.02, 0.48]} h={110} /></div>
      </div>
    </Fragment>
  </Frame>
);
RealChips.secs = 75;
RealChips.notes = `Real hardware can't do an "H" directly. Each H becomes Rz, √X, Rz, and a CX becomes a CZ with H's around the target. If two qubits aren't wired together, Qiskit also inserts SWAPs. This is for a chip whose native gates are Rz, √X and CZ, like IBM's Heron; the exact output depends on the device and Qiskit version.

The code is one line: transpile(qc, backend), or a pass manager. That's what "optimization level" controls.

Click: noise. Heat, stray signals and imperfect gates flip qubits, so real histograms show small 01 and 10 bars (these numbers vary by device and day). Every extra gate adds error, so shorter is better. Callback to the careers talk: error correction, control electronics and better qubits are where a lot of the jobs are.`;

const Hardware: TimedSlide = () => (
  <Frame title="Run it on a real quantum computer, at home" step={[3]}>
    <div className="hw3">
      <div className="hw-card">
        <span className="hw-n">1</span>
        <h3>Make a free account</h3>
        <div className="hw-shot"><img src={ibmShot} alt="IBM Quantum Platform home page" /><i className="ring" style={{ left: "89.5%", top: "0.5%", width: "10%", height: "10.5%" }} /></div>
        <p><b>quantum.cloud.ibm.com</b>, then Sign in. The free plan has minutes on real chips every month.</p>
      </div>
      <div className="hw-card">
        <span className="hw-n">2</span>
        <h3>Copy your API key</h3>
        <div className="hw-shot mock">
          <p className="mk-h">API key</p>
          <div className="mk-row"><span className="mk-in">••••••••••••••••••••••••</span><span className="mk-btn">Copy</span></div>
          <p className="mk-h">Instance (CRN)</p>
          <div className="mk-row"><span className="mk-in sm">crn:v1:bluemix:public:quantum…</span></div>
        </div>
        <p>From your dashboard. It's the password for your account: keep it to yourself.</p>
      </div>
      <div className="hw-card">
        <span className="hw-n">3</span>
        <h3>Run the notebook in Colab</h3>
        <div className="hw-shot"><img src={colabShot} alt="Google Colab home page" /><i className="ring" style={{ left: "25.5%", top: "34.5%", width: "24.3%", height: "10.2%" }} /></div>
        <p>Download it from the lab page (<b>Run it on a real quantum computer</b>), Upload notebook, paste your key, Run all.</p>
      </div>
    </div>
    <div className="clouds">
      <span className="clouds-l">Other clouds with real hardware</span>
      <div><b>Amazon Braket</b><small>IonQ, Rigetti, IQM, QuEra…</small></div>
      <div><b>Azure Quantum</b><small>Quantinuum, IonQ, Pasqal…</small></div>
      <div><b>qBraid</b><small>Many devices, Qiskit included</small></div>
    </div>
  </Frame>
);
Hardware.secs = 75;
Hardware.notes = `We're not running on hardware today (queues, accounts, time). But it's genuinely this close: make a free account, copy your API key, and the same circuit runs on a real chip. The notebook on the lab page is ready; only a few lines differ from today's code (connect, pick the least busy machine, transpile, run).

Step 2 is a simplified drawing, not a real screenshot.

Re-check the IBM free plan details before the talk; they change.`;

const LabIntro: TimedSlide = () => (
  <Frame title="The lab: five levels, five badges" dark>
    <div className="labintro">
      <ol className="lv">
        {CORE.map((l) => (
          <li key={l.id}>
            {l.badge && <Badge id={l.badge} earned size={86} />}
            <span><b>{l.title}</b><small>{l.badge && BADGES[l.badge].name}</small></span>
          </li>
        ))}
      </ol>
      <div className="how">
        <p><b>Tap</b> a gate, then tap a wire. Or <b>drag</b> it. Or <b>type</b>.</p>
        <p><b>Run with Qiskit</b> to unlock the badge. Hints are free.</p>
        <p><b>Level 5:</b> H gates before <i>and</i> after the secret box reveal the code in one shot.</p>
        <div className="how-qr"><QR size={300} /><JoinHint /></div>
      </div>
    </div>
  </Frame>
);
LabIntro.secs = 60;
LabIntro.notes = `Lab: 25 minutes, then 5 minutes wrap-up.

No timer, no leaderboard. Work alone or in pairs. Hints and answers are one tap away; using them is fine. Finished? Try the bonus levels.

Level 5 is Bernstein–Vazirani from this afternoon. The one-line tip on the slide is all they need.

Walk the room. At ~15 min, if many are stuck on Level 4 or 5, pause and show that level's solution slide (they come right after the next slide).`;

const LabRunning: TimedSlide = () => (
  <Frame title="Lab time" sub="25 minutes. Hands up if you're stuck.">
    <div className="labrun">
      <ol className="lv light">
        {CORE.map((l, i) => (
          <li key={l.id}>
            <span className="lv-n">{i + 1}</span>
            <span><b>{l.title}</b><small>{l.badge && BADGES[l.badge].name}</small></span>
          </li>
        ))}
        <li><span className="lv-n">★</span><span><b>Bonus</b><small>Fake or fair?, Team entanglement, The other twins</small></span></li>
      </ol>
      <div className="how-qr big"><QR size={560} /><JoinHint /></div>
    </div>
  </Frame>
);
LabRunning.secs = 25 * 60;
LabRunning.notes = `Leave this up during the lab.

Common snags:
• Level 3: people try X between the H's. That gives 0 again (X does nothing to |+⟩). The answer is Z. The Bloch sphere on their phone shows why.
• Level 4: 01 means qubit 0 = 1.
• Level 5: you need H on all four qubits BEFORE and AFTER the box. qc.h(range(4)) does all four at once.
• Python still loading on a phone: the instant preview works without it; only "Run with Qiskit" waits.

The next five slides are the level solutions, on demand. Skip past them to the wrap-up.`;

/* ───────────────────────── Part 3: wrap-up ───────────────────────── */

const Tunneling: TimedSlide = () => (
  <Frame title="The fifth badge: tunneling" sub="Why couldn't you earn it in the lab?">
    <div className="tun">
      <svg viewBox="0 0 900 420" width="900" height="420" className="tun-art" aria-label="An energy landscape with a ball tunneling through a barrier into a deeper valley">
        <path d="M20 120 C120 120 140 300 230 300 C320 300 330 90 420 90 C510 90 520 380 640 380 C760 380 780 140 880 140" className="tun-land" />
        <circle cx="230" cy="275" r="24" className="tun-ball" />
        <g className="fragment"><path d="M260 280 C340 280 520 350 610 355" className="tun-path" markerEnd="url(#tunarrow)" /><circle cx="640" cy="355" r="24" className="tun-ball q" /></g>
        <defs><marker id="tunarrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#5a3ed6" /></marker></defs>
      </svg>
      <div className="tun-text">
        <p>Tunneling isn't a gate. It's how <b>quantum annealers</b> (like D-Wave's) search: the system passes <em>through</em> barriers to reach lower-energy answers.</p>
        <Fragment><p>Good fit: optimization, like scheduling and routing. Different machine, same quantum physics.</p></Fragment>
        <Fragment><p className="q"><b>Open "Quantum in the real world" on the lab page to unlock it.</b></p></Fragment>
      </div>
    </div>
  </Frame>
);
Tunneling.secs = 60;
Tunneling.notes = `Payoff for "one of these is special". Gate-model computers (what Qiskit programs) are built from gates; tunneling is the working principle of annealers, a different kind of quantum computer aimed at optimization.

The badge unlocks when they open the wrap-up page, which also has the real-world examples and next steps.`;

const RealWorld: TimedSlide = () => (
  <Frame title="Quantum in the real world, today">
    <div className="rw">
      <Fragment className="rw-item"><Label q>Already deployed</Label><h3>Post-quantum cryptography</h3><p>New encryption standards (NIST, 2024) are already switched on in major browsers and websites, before big quantum computers exist. A software change.</p></Fragment>
      <Fragment className="rw-item"><Label>Trials on real hardware</Label><h3>Finance</h3><p>HSBC and IBM reported better bond-trading predictions with a quantum step (2025). JPMorgan and Quantinuum produced certified random numbers.</p></Fragment>
      <Fragment className="rw-item"><Label>Quantum + supercomputer</Label><h3>Chemistry</h3><p>IBM and RIKEN pair a quantum processor with the Fugaku supercomputer to study molecules, using a Qiskit add-on.</p></Fragment>
    </div>
    <Fragment><p className="statement-sm">The honest part: most "quantum advantage" claims are still narrow or debated. <em>The race is error correction.</em></p></Fragment>
  </Frame>
);
RealWorld.secs = 120;
RealWorld.notes = `RE-CHECK BEFORE THE TALK: these reflect what was public as of mid-2026. Add anything new, especially whatever came of IBM's "quantum advantage by end of 2026" target.

1. PQC: the biggest real-world effect of quantum computing so far happened without a working large quantum computer. "Harvest now, decrypt later" is why.
2. Finance: real-hardware trials. Present as trials, not products.
3. Chemistry: quantum-centric supercomputing. The add-on is pip-installable, same Qiskit they used today.

Honesty slide: quantum won't speed up everything (callback to the complexity talk).`;

const Next: TimedSlide = () => (
  <section className="slide qt s-close">
    <div className="close-lines">
      <p>Run it on a real chip: <b>quantum.cloud.ibm.com</b></p>
      <p>Keep learning: <b>IBM Quantum Learning</b> (free)</p>
      <p>Build in public: Qiskit is on <b>GitHub</b></p>
      <p className="ask">Questions?</p>
    </div>
    <div className="t-qr"><QR size={600} /><JoinHint /><p className="muted">Your lab stays here, and downloads as a notebook.</p></div>
  </section>
);
Next.secs = 60;
Next.notes = `Close with three concrete actions, then Q&A.

The link stays live: their progress is saved on their device, and they can download everything as a .ipynb to continue in Colab or Jupyter.`;

const Sandbox: TimedSlide = () => (
  <LiveSlide title="Sandbox" lab={{ id: "slide-sandbox", starter: SANDBOX_STARTER, chips: SANDBOX_CHIPS }}>
    <div className="live-task">
      <p>Every gate, any number of qubits, no targets.</p>
      <p>Open <b>Sandbox</b> on the lab page.</p>
    </div>
    <p className="live-why">Questions from the room? Build the circuit here, live.</p>
  </LiveSlide>
);
Sandbox.notes = `Backup for Q&A: build whatever circuit someone asks about. Participants have the same page under "Sandbox" on the lab home.`;

export const SLIDES: TimedSlide[] = [
  Title, AboutMe, FiveBadges, RecapQubit, RecapTwo, RecapWaves, RecapInterference,
  WhatIsQiskit, Workflow, Build, TryAB, SolutionAB, PeekVsSample, BitOrder, RealChips, Hardware,
  LabIntro, LabRunning, ...CORE.map((l, i) => solution(l, i + 1)),
  Tunneling, RealWorld, Next, Sandbox,
];
// Slides with circuits, code or controls: arrow buttons in the bottom bar, no click-to-advance.
for (const s of [RecapQubit, RecapInterference, Build, SolutionAB, PeekVsSample, BitOrder, RealChips, Sandbox]) s.nav = true;
/** Dark slides (for the chrome bar colour). */
export const DARK_SLIDES = [TryAB, LabIntro].map((s) => SLIDES.indexOf(s));
