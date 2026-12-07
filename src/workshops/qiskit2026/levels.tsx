/**
 * qiskit2026 lab content: follow-along cells (used during the talk), five core levels that
 * each unlock a badge, target-distribution challenges (no live preview), and bonus levels. Every task is a 1–3 line edit to code that already
 * runs, doable on a phone with the gate chips.
 */
import type { ReactNode } from "react";
import type { BoxDef } from "../../circuit/model";
import type { Chip } from "../../lab/CircuitLab";
import { load, save } from "../../lab/storage";
import { Ket } from "../../ui/math";

/**
 * Whether level pages offer "Show the answer" after the hint. Off during the workshop;
 * flip to true (and push) to release the answers after the session.
 */
export const ANSWERS_RELEASED = false;

export type BadgeId = "superposition" | "entanglement" | "interference" | "measurement" | "algorithm" | "tunneling";

export const BADGES: Record<BadgeId, { name: string; blurb: string }> = {
  superposition: { name: "Superposition", blurb: "A qubit that is 0 and 1 at once, until you look." },
  entanglement: { name: "Entanglement", blurb: "Two qubits that always agree, though each alone is random." },
  interference: { name: "Interference", blurb: "Amplitudes that cancel out, making a random gate certain." },
  measurement: { name: "Measurement", blurb: "Turning qubits into ordinary bits, and reading them in the right order." },
  algorithm: { name: "Code Breaker", blurb: "Found a hidden 4-bit code with one question instead of four." },
  tunneling: { name: "Tunneling", blurb: "Not a gate at all: the idea behind quantum annealers." },
};
/** Challenges get the full gate set (no measure chip: the starters already measure). */
const ALL_GATES: Chip[] = ["h", "x", "y", "z", "s", "t", "ry", "cx", "cz", "swap"];

export const CONCEPTS: BadgeId[] = ["superposition", "entanglement", "interference", "measurement", "tunneling"];

export type Stage = { prompt: ReactNode; target?: Record<string, number>; amps?: (a: [number, number][]) => boolean };

export type Level = {
  id: string;
  /** Short number shown on the path: "1"…"5", "★". */
  n: string;
  title: string;
  badge?: BadgeId;
  bonus?: boolean;
  /** A challenge: hit a target distribution with no live preview (only a Qiskit run shows results). */
  challenge?: boolean;
  /** One line for the cards on the home page. */
  summary: string;
  intro: ReactNode;
  /** A one-line reminder of the idea from the talk, shown above the task. */
  recap?: ReactNode;
  stages: Stage[];
  starter: string;
  chips: Chip[];
  hint: ReactNode;
  solution: string;
  /** The whole finished program, shown on the solution slide. */
  answerCode?: string;
  boxes?: () => BoxDef[];
  /** For levels answered by typing or choosing (code cracker, mystery boxes). */
  answer?: "secret" | "mystery";
  /** Shown after passing. */
  outro: ReactNode;
};

/* ───────────── per-device secrets ───────────── */

const parity = (x: number) => { let p = 0; while (x) { p ^= x & 1; x >>= 1; } return p; };

/** The 4-bit code for "Crack the code": random per device, never 0000, remembered. */
export function secret(): number {
  let s = load<number>("secret");
  if (!s) { s = 1 + Math.floor(Math.random() * 15); save("secret", s); }
  return s;
}
export const secretBits = () => secret().toString(2).padStart(4, "0");

/** Three mystery boxes on 3 qubits, each constant or balanced (at least one of each). */
export function mysteries(): { kinds: ("constant" | "balanced")[]; phases: number[][] } {
  const cached = load<{ kinds: ("constant" | "balanced")[]; phases: number[][] }>("mysteries");
  if (cached) return cached;
  const kinds: ("constant" | "balanced")[] = [0, 1, 2].map(() => (Math.random() < 0.5 ? "constant" : "balanced"));
  if (kinds.every((k) => k === kinds[0])) kinds[Math.floor(Math.random() * 3)] = kinds[0] === "constant" ? "balanced" : "constant";
  const phases = kinds.map((k) => {
    if (k === "constant") { const v = Math.random() < 0.5 ? 0 : 1; return Array(8).fill(v); }
    const idx = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5).slice(0, 4);
    return Array.from({ length: 8 }, (_, x) => (idx.includes(x) ? 1 : 0));
  });
  const m = { kinds, phases };
  save("mysteries", m);
  return m;
}

/* ───────────── follow-along (talk) ───────────── */

export type FollowAlong = { id: string; title: string; summary: string; lead: ReactNode; starter: string; chips: Chip[] };

export const FOLLOW: FollowAlong[] = [
  {
    id: "try-a",
    title: "A. Superposition",
    summary: "One qubit, one H gate, and the Bloch sphere.",
    lead: <>One qubit, one H gate. Change the code or tap a gate, and watch the preview and the arrow on the sphere change instantly. Drag the sphere to turn it. Then press <b>Run with Qiskit</b>.</>,
    starter: `from qiskit import QuantumCircuit
from qiskit.quantum_info import Statevector

qc = QuantumCircuit(1)
qc.h(0)

print(Statevector(qc))
`,
    chips: ["h", "x", "z"],
  },
  {
    id: "try-b",
    title: "B. Entanglement",
    summary: "H then CX: the Bell circuit.",
    lead: <>Add a CX after the H and you have the Bell circuit from this afternoon. <code>qc.draw()</code> is how Qiskit draws it.</>,
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)

qc.draw()
`,
    chips: ["h", "x", "cx"],
  },
  {
    id: "try-c",
    title: "C. Measurement",
    summary: "Sample it 1000 times, like real hardware.",
    lead: <>Real quantum computers only give you samples. Run it twice: the numbers change, the pattern doesn't.</>,
    starter: `from qiskit import QuantumCircuit
from qiskit.primitives import StatevectorSampler

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)
qc.measure_all()

sampler = StatevectorSampler()
result = sampler.run([qc], shots=1000).result()
counts = result[0].data.meas.get_counts()
print(counts)
`,
    chips: ["h", "x", "cx", "measure"],
  },
];

/* ───────────── levels ───────────── */

export const LEVELS: Level[] = [
  {
    id: "coin", n: "1", title: "Coin flip", badge: "superposition",
    summary: "Turn a sure 0 into a fair coin.",
    recap: <><b>Superposition:</b> a qubit can be 0 and 1 at once until it's measured. On the sphere, that's the arrow pointing sideways, halfway between <Ket>0</Ket> (top) and <Ket>1</Ket> (bottom).</>,
    intro: <>A qubit starts as <Ket>0</Ket>, so measuring it always gives 0. Add <b>one gate</b> so it becomes a fair coin: 0 half the time, 1 half the time.</>,
    stages: [{ prompt: <>Make the result 50% <code>0</code> and 50% <code>1</code>.</>, target: { 0: 0.5, 1: 0.5 } }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)
# ✏️ Add one gate here

qc.measure_all()
`,
    chips: ["h", "x", "z"],
    hint: <>The Hadamard gate, <b>H</b>, puts a qubit into an equal superposition of 0 and 1. Tap <b>H</b>, then tap the wire.</>,
    solution: "qc.h(0)",
    answerCode: "from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(1)\nqc.h(0)\nqc.measure_all()\n",
    outro: <>That's superposition: until it's measured, the qubit holds both possibilities. Each run picks one at random.</>,
  },
  {
    id: "twins", n: "2", title: "Twins", badge: "entanglement",
    summary: "Two qubits that always agree.",
    recap: <><b>Entanglement:</b> two qubits linked so their results always match, even though each one alone is random.</>,
    intro: <>Qubit 0 is already a coin flip. Link qubit 1 to it so the two <b>always agree</b>: you only ever see <code>00</code> or <code>11</code>.</>,
    stages: [{ prompt: <>Only <code>00</code> and <code>11</code>, half each.</>, target: { "00": 0.5, "11": 0.5 } }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)
qc.h(0)
# ✏️ Link qubit 1 to qubit 0

qc.measure_all()
`,
    chips: ["h", "x", "cx"],
    hint: <><b>CX</b> (controlled-X) flips the target qubit when the control is 1. Tap <b>CX</b>, tap qubit 0 (control), then qubit 1 (target). In code: <code>qc.cx(0, 1)</code>.</>,
    solution: "qc.cx(0, 1)",
    answerCode: "from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\nqc.measure_all()\n",
    outro: <>This is a Bell state. Each qubit on its own is a 50/50 coin, yet they always match. That correlation is entanglement.</>,
  },
  {
    id: "cancel", n: "3", title: "Cancel out", badge: "interference",
    summary: "One gate that makes H, H give 1.",
    recap: <><b>Interference:</b> like waves, the paths to an answer can add up or cancel out. Watch the arrow on the sphere: each gate turns it, and where it ends up is what you measure.</>,
    intro: <>Two H gates in a row give <code>0</code> every time: the second H undoes the first. Put <b>one gate between them</b> so the result is <b>always <code>1</code></b>.</>,
    stages: [{ prompt: <>Make the result <code>1</code>, 100% of the time.</>, target: { 1: 1 } }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)
qc.h(0)
# ✏️ One gate here

qc.h(0)
qc.measure_all()
`,
    chips: ["x", "z", "s", "h"],
    hint: <>X looks like the obvious choice, but try it: nothing changes! You need a gate that flips the <i>sign</i> of the <Ket>1</Ket> part. That's <b>Z</b>.</>,
    solution: "qc.z(0)",
    answerCode: "from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(1)\nqc.h(0)\nqc.z(0)\nqc.h(0)\nqc.measure_all()\n",
    outro: <>Z flipped a minus sign you can't see in a measurement, and the second H turned it into a certain answer. The paths to 0 cancel and the paths to 1 add up: interference.</>,
  },
  {
    id: "order", n: "4", title: "Bit-order detective", badge: "measurement",
    summary: "Read results the way Qiskit writes them.",
    recap: <><b>Measurement:</b> measuring turns each qubit into an ordinary bit, 0 or 1. Qiskit writes qubit 0 as the rightmost digit, like place value.</>,
    intro: <>Qiskit writes results with <b>qubit 0 on the right</b>. So <code>01</code> means qubit 1 = 0 and qubit 0 = 1. Use that to hit two targets.</>,
    stages: [
      { prompt: <>Step 1: make the result <code>01</code>.</>, target: { "01": 1 } },
      { prompt: <>Step 2: now change it so the result is <code>10</code>.</>, target: { "10": 1 } },
    ],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)
# ✏️ Flip one qubit

qc.measure_all()
`,
    chips: ["x", "h"],
    hint: <>X flips a qubit from 0 to 1. For <code>01</code>, flip qubit <b>0</b> (the rightmost digit). For <code>10</code>, move it to qubit <b>1</b>: drag the X gate to the other wire, or change the number in the code.</>,
    solution: "qc.x(1)   # for 10 (qc.x(0) gives 01)",
    answerCode: "from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(2)\nqc.x(1)   # gives 10; qc.x(0) would give 01\nqc.measure_all()\n",
    outro: <>Measurement turns qubits into ordinary bits, and Qiskit lists them right to left. This trips up professionals too, so you've just saved yourself a real bug.</>,
  },
  {
    id: "crack", n: "5", title: "Crack the code", badge: "algorithm", answer: "secret",
    summary: "Learn a hidden 4-bit code in one run.",
    recap: <><b>Bernstein–Vazirani:</b> H gates before and after the box make every wrong answer cancel out (interference), so only the secret is left.</>,
    intro: <>The <b>secret box</b> hides a 4-bit code. Classically you'd need 4 questions to learn it. The <b>Bernstein–Vazirani</b> algorithm from this afternoon needs <b>one</b>. Wrap the box in H gates, run it, and read the code.</>,
    stages: [{ prompt: <>Put H on all 4 qubits <b>before and after</b> the box, run with Qiskit, then type the code you see.</> }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(4)
# ✏️ Step 1: H on qubits 0, 1, 2 and 3

qc.append(secret_box, [0, 1, 2, 3])
# ✏️ Step 2: H on every qubit again

qc.measure_all()
`,
    chips: ["h", "x", "z"],
    boxes: () => [{ name: "secret_box", label: "Secret", nq: 4, phase: Array.from({ length: 16 }, (_, x) => parity(x & secret())) }],
    hint: <>You need 8 H gates: 4 before the box, 4 after. Typing is faster: <code>qc.h(range(4))</code> puts H on all four qubits at once.</>,
    solution: "qc.h(range(4))   # before the box\nqc.h(range(4))   # and after it",
    answerCode: "from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(4)\nqc.h(range(4))\nqc.append(secret_box, [0, 1, 2, 3])\nqc.h(range(4))\nqc.measure_all()\n",
    outro: <>One run, and the whole code came out. Interference made every wrong answer cancel. This speed-up is small, but it's the same idea behind the algorithms that matter.</>,
  },

  /* ───── challenges: a target distribution, no live preview ───── */
  {
    id: "die", n: "1", title: "Four-sided die", challenge: true,
    summary: "Every 2-bit result equally likely.",
    intro: <>Make a fair four-sided die out of 2 qubits: <code>00</code>, <code>01</code>, <code>10</code> and <code>11</code> should each come up a quarter of the time.</>,
    stages: [{ prompt: <>25% each for <code>00</code>, <code>01</code>, <code>10</code>, <code>11</code>.</>, target: { "00": 0.25, "01": 0.25, "10": 0.25, "11": 0.25 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(2)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>Each qubit needs to be its own fair coin. No entanglement needed.</>,
    solution: "qc.h(0)\nqc.h(1)",
    outro: <>Two independent coins give four equal outcomes. With <i>n</i> qubits and an H on each, you get all 2<sup>n</sup> results equally: the starting point of most quantum algorithms.</>,
  },
  {
    id: "heads", n: "2", title: "Heads up", challenge: true,
    summary: "Qubit 1 always 1, qubit 0 a coin flip.",
    intro: <>Only <code>10</code> and <code>11</code>, half each. Remember which digit belongs to which qubit.</>,
    stages: [{ prompt: <>50% <code>10</code>, 50% <code>11</code>.</>, target: { "10": 0.5, "11": 0.5 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(2)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>The left digit is qubit 1, and it never changes: it's always 1. The right digit (qubit 0) is the coin.</>,
    solution: "qc.x(1)\nqc.h(0)",
    outro: <>One qubit fixed, one in superposition. Reading results right to left is now second nature.</>,
  },
  {
    id: "skip", n: "3", title: "Skip a seat", challenge: true,
    summary: "Entangle qubits 0 and 2, leave 1 alone.",
    intro: <>Three qubits. Make qubits 0 and 2 twins, and leave qubit 1 at 0 the whole time.</>,
    stages: [{ prompt: <>50% <code>000</code>, 50% <code>101</code>.</>, target: { "000": 0.5, "101": 0.5 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(3)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>A CX doesn't have to link neighbours. The control and target can be any two qubits.</>,
    solution: "qc.h(0)\nqc.cx(0, 2)",
    outro: <>Entanglement doesn't care where qubits sit on the page. On real chips it does: distant qubits need extra SWAPs, which add noise.</>,
  },
  {
    id: "opposites", n: "4", title: "Opposites", challenge: true,
    summary: "Qubit 0 always disagrees with the other two.",
    intro: <>Three qubits where qubit 0 is always the odd one out: you should only ever see <code>001</code> or <code>110</code>.</>,
    stages: [{ prompt: <>50% <code>001</code>, 50% <code>110</code>.</>, target: { "001": 0.5, "110": 0.5 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(3)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>Start from a 3-qubit team (<code>000</code>/<code>111</code>), then flip just one qubit at the end.</>,
    solution: "qc.h(0)\nqc.cx(0, 1)\nqc.cx(0, 2)\nqc.x(0)",
    outro: <>Flipping one member of an entangled team flips that bit in every outcome, and the correlation survives.</>,
  },
  {
    id: "parity", n: "5", title: "Even parity", challenge: true,
    summary: "Four outcomes, each with an even number of 1s.",
    intro: <>Only results with an <b>even number of 1s</b>: <code>000</code>, <code>011</code>, <code>101</code>, <code>110</code>, a quarter each. Qubit 2 acts as a check bit.</>,
    stages: [{ prompt: <>25% each for <code>000</code>, <code>011</code>, <code>101</code>, <code>110</code>.</>, target: { "000": 0.25, "011": 0.25, "101": 0.25, "110": 0.25 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(3)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>Make qubits 0 and 1 free coins. Then qubit 2 should be 1 exactly when one of them is 1: two CX gates, both targeting qubit 2.</>,
    solution: "qc.h(0)\nqc.h(1)\nqc.cx(0, 2)\nqc.cx(1, 2)",
    outro: <>Qubit 2 now holds the XOR of the other two. Parity checks like this are the basic building block of quantum error correction.</>,
  },
  {
    id: "loaded", n: "6", title: "Loaded coin", challenge: true,
    summary: "A 75/25 coin. H won't do it.",
    intro: <>H gives a fair coin. This one is loaded: <code>0</code> three times out of four. The <b>RY</b> gate tilts the qubit by any angle you choose: place it, then change its angle in the code.</>,
    stages: [{ prompt: <>75% <code>0</code>, 25% <code>1</code>.</>, target: { 0: 0.75, 1: 0.25 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(1)
# ✏️ Tap RY, then change its angle: try pi/2, pi/4...

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <><code>qc.ry(pi/2, 0)</code> is a fair coin, like H. A smaller angle leans toward 0. The chance of 1 is sin²(angle/2), and you want it to be 1/4.</>,
    solution: "qc.ry(pi/3, 0)",
    outro: <>sin²(π/6) = 1/4. Rotation gates set any probability you like, and that's how quantum machine-learning circuits are tuned.</>,
  },
  {
    id: "loaded-twins", n: "7", title: "Loaded twins", challenge: true,
    summary: "Always agree, but 75/25.",
    intro: <>Combine the last two ideas: two qubits that always agree, with <code>00</code> three times as likely as <code>11</code>.</>,
    stages: [{ prompt: <>75% <code>00</code>, 25% <code>11</code>.</>, target: { "00": 0.75, "11": 0.25 } }],
    starter: `from qiskit import QuantumCircuit
from math import pi

qc = QuantumCircuit(2)
# ✏️ Your gates here

qc.measure_all()
`,
    chips: ALL_GATES,
    hint: <>Load qubit 0 the way you did in <i>Loaded coin</i>, then link qubit 1 to it with a CX.</>,
    solution: "qc.ry(pi/3, 0)\nqc.cx(0, 1)",
    outro: <>Entanglement copies the <i>correlation</i>, whatever the odds. Each qubit alone is now a loaded coin, and they still always match.</>,
  },

  /* ───── bonus ───── */
  {
    id: "mystery", n: "★", title: "Fake or fair?", bonus: true, answer: "mystery",
    summary: "Constant or balanced? One run each.",
    intro: <>Three mystery boxes. Each is either <b>constant</b> (same answer for every input) or <b>balanced</b> (half and half). <b>Deutsch–Jozsa</b> tells them apart in one run: if you measure all zeros, the box is constant.</>,
    stages: [{ prompt: <>Run the circuit with each box (<code>box_a</code>, <code>box_b</code>, <code>box_c</code>) and label it.</> }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(3)
qc.h(range(3))
qc.append(box_a, [0, 1, 2])   # ✏️ try box_b and box_c too
qc.h(range(3))
qc.measure_all()
`,
    chips: ["h", "x"],
    boxes: () => mysteries().phases.map((phase, i) => ({ name: `box_${"abc"[i]}`, label: `Box ${"ABC"[i]}`, nq: 3, phase })),
    hint: <>Change <code>box_a</code> to <code>box_b</code> in the code and run again. All zeros (<code>000</code>) means constant; anything else means balanced.</>,
    solution: "Swap the box name, run, and read: 000 → constant, otherwise balanced.",
    outro: <>A classical computer might need 5 of the 8 inputs to be sure. Deutsch–Jozsa always needs one.</>,
  },
  {
    id: "team", n: "★", title: "Team entanglement", bonus: true,
    summary: "Entangle five qubits at once.",
    intro: <>Twins was 2 qubits. Entangle a team of <b>5</b>: only <code>00000</code> or <code>11111</code>. This is called a GHZ state.</>,
    stages: [{ prompt: <>Only <code>00000</code> and <code>11111</code>.</>, target: { "00000": 0.5, "11111": 0.5 } }],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(5)
qc.h(0)
qc.cx(0, 1)
# ✏️ Keep the chain going

qc.measure_all()
`,
    chips: ["h", "x", "cx"],
    hint: <>Each new qubit copies the one before: <code>qc.cx(1, 2)</code>, <code>qc.cx(2, 3)</code>, <code>qc.cx(3, 4)</code>. Or a loop: <code>for i in range(4): qc.cx(i, i + 1)</code>.</>,
    solution: "for i in range(1, 4):\n    qc.cx(i, i + 1)",
    outro: <>GHZ states are used to test how well real hardware keeps many qubits entangled. Noise makes the other outcomes creep in.</>,
  },
  {
    id: "bell", n: "★", title: "The other twins", bonus: true,
    summary: "The other Bell states, and a hidden sign.",
    intro: <>There are four Bell states. You made <code>00</code>/<code>11</code>. Now make the opposite twins, then one with a hidden minus sign.</>,
    stages: [
      { prompt: <>Step 1: only <code>01</code> and <code>10</code> (the twins always <i>disagree</i>).</>, target: { "01": 0.5, "10": 0.5 } },
      {
        prompt: <>Step 2: back to <code>00</code>/<code>11</code>, but with a minus sign between them: (<Ket>00</Ket> − <Ket>11</Ket>)/√2. You won't see it in the histogram!</>,
        target: { "00": 0.5, "11": 0.5 },
        amps: (a) => a[0][0] * a[3][0] + a[0][1] * a[3][1] < -0.4,
      },
    ],
    starter: `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)
# ✏️ Add a gate somewhere

qc.measure_all()
`,
    chips: ["x", "z", "h", "cx"],
    hint: <>Step 1: an X on qubit 1 (before or after the CX). Step 2: a Z on qubit 0 right after the H adds the minus sign. The checker looks at the amplitudes, not just the counts.</>,
    solution: "Step 1: qc.x(1)\nStep 2: qc.z(0) after qc.h(0)",
    outro: <>Two states with identical histograms can still be different. That hidden sign is exactly what interference uses.</>,
  },
];

export const CORE = LEVELS.filter((l) => !l.bonus && !l.challenge);
export const CHALLENGES = LEVELS.filter((l) => l.challenge);
export const BONUS = LEVELS.filter((l) => l.bonus);
