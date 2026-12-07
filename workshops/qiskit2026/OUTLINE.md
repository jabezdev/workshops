# qiskit2026 — Quantum Programming (Intro to Qiskit) + Lab

URL: `learn.jabez.dev/w/qiskit2026`

**Slot:** 20 min talk + 30 min lab. Last session of the day.
**Audience:** IT college students + Senior High students. Assume weak or no Python and
**phone-only for many**.

Earlier speakers already covered careers, the five concepts (superposition, entanglement,
tunneling, interference, measurement), complexity, and circuits + Deutsch–Jozsa /
Bernstein–Vazirani on paper. This session teaches almost no new theory. It turns the day's
ideas into code that runs, then points to real hardware and real uses.

> Thread: *"Everything you saw on a whiteboard today is a few lines of Qiskit."*

## Design rules from the constraints

- **Phones first, little typing.** Every lab task is a 1–3 line edit to code that already runs.
  Starter code has `# ✏️` marked blanks, and the editor offers **gate chips** (tap `H`, `X`,
  `Z`, `CX`, `measure` → inserts `qc.h(0)` etc.) on top of the key bar.
- **No Python prerequisite.** Students never write a function, loop, or import. Those are
  given. They only add or change gate lines and read results.
- **Gamified, but not "game time".** Lab steps are **levels** on a short path. Each level
  awards one of the day's **concept badges**. No timer, no leaderboard, no points. Hints are
  free. Progress lives on the device.
- **Show, don't run, real hardware.** One slide with the code and where to run it.

---

## Part 1 — Talk (20 min)

Slides with **3 follow-along cells** (everyone runs the same code with me; no checks).

| Min | Slide(s) | Content |
|---|---|---|
| 0–2 | **Title + join QR** | "Open the link now." Python loads in the background while I talk (~30 s on phones). |
| 2–3 | **Today in five badges** | The five concepts from the day as five badge icons, all locked. "In the lab you'll unlock them by building each one. One of them is special." (Tunneling: see wrap-up.) |
| 3–5 | **What Qiskit is** | IBM's open-source Python SDK, the most used quantum SDK, version 2.x. The workflow in four words: **Build → Optimize → Run → Read results**. |
| 5–10 | **Build** | `QuantumCircuit(2)`, gates are method calls, `draw()`. **Follow-along A:** `qc.h(0)` → superposition, drawn + Bloch sphere. **Follow-along B:** add `qc.cx(0, 1)` → the Bell circuit, next to the afternoon's whiteboard diagram. |
| 10–14 | **Run + read results** | Two ways to look: `Statevector` (peek at amplitudes, *only possible in simulation*) vs. sampler with shots (what hardware gives you). **Follow-along C:** Bell circuit, 1000 shots, histogram: `00` and `11`, never `01`/`10`. Run again: numbers change, pattern doesn't. |
| 14–15 | **The bit-order trap** | Qiskit prints qubit 0 on the **right**. One example. Needed for Level 4. |
| 15–17 | **Optimize: from your circuit to a real chip** | Real chips have few gate types and limited wiring. `transpile` rewrites the circuit: a before/after picture ("4 gates became 15"). Noise makes real histograms messy. (Pre-rendered slide, not live.) |
| 17–19 | **Run it on real hardware (at home)** | The real code (`QiskitRuntimeService`, `SamplerV2`) on a slide, labelled *run this at home*. Only the last line differs from today's code. Where: **IBM Quantum Platform** free plan (QPU minutes per month); also Amazon Braket, Azure Quantum, qBraid. The lab link includes a ready notebook. |
| 19–20 | **How the lab works** | The level path, badges, gate chips, the hint button. "Go." |

*If running late:* drop the Optimize slide (it's also in the self-paced version).

## Part 2 — Lab (30 min)

**25 min of levels, then a 5-min wrap-up from the stage.**

### The path

Five core levels (~4–5 min each) and bonus levels for fast finishers. Each level: one short
instruction card, a **target** (usually "make your histogram look like this" with a picture),
starter code that runs, a `▶ Check` button, a hint, and a solution behind the hint.

| Level | Name | Badge | Task (what they edit) | Check |
|---|---|---|---|---|
| 1 | **Coin flip** | Superposition | Add one gate so the qubit is a fair coin. Run 1000 shots. | ~50/50 `0`/`1` |
| 2 | **Twins** | Entanglement | Make two qubits always agree: histogram shows only `00` and `11`. | `Statevector` = Bell Φ+ |
| 3 | **Cancel out** | Interference | Circuit is `H ? H`. Pick the middle gate so the result is **always `1`**. Then explain why `H H` alone gives `0`. | output is `1` with prob. 1 |
| 4 | **Bit-order detective** | Measurement | Make the histogram show only `01`. Then only `10`. (The trap from the talk.) | both targets matched |
| 5 | **Crack the code** | Code Breaker (algorithm trophy) | A box hides a secret 4-bit code. Classically you'd need 4 tries. Add the `H` layers before and after the box (Bernstein–Vazirani) and read the secret in **one shot**. Type it in. | their answer = hidden secret (randomised per device) |

Bonus levels (no badge needed to finish; each gives a ⭐ on the path):

| Bonus | Name | Task |
|---|---|---|
| B1 | **Fake or fair?** | Three mystery boxes. Run Deutsch–Jozsa once on each and label it *constant* or *balanced*. |
| B2 | **Team entanglement** | Extend Level 2 to 5 qubits (GHZ): only `00000` and `11111`. |
| B3 | **Other twins** | Build the other three Bell states (only `01`/`10`; a minus sign you can see in the `Statevector`). |
| B4 | **Sandbox** | Free-play notebook with the gate cheat-sheet. |

### The fifth badge (tunneling)

Tunneling can't be earned in the lab: it isn't a gate-model idea. It's used by **quantum
annealers**. It unlocks at the wrap-up when that slide comes up (or by opening the wrap-up page
self-paced). Students get a "why didn't I get this?" moment, and the talk answers it.

### End screen

The wrap-up page shows a badge card: "N of 5 concepts" + the Code Breaker trophy (easy to screenshot).
Links: real hardware notebook, learning resources, the self-paced link.

### My role during the lab

Walk the room. At ~15 min, if many are stuck on Level 4/5, pause and do the bit-order example
once on the projector.

## Part 3 — Wrap-up (last 5 min of the lab slot)

| Slide | Content |
|---|---|
| **The fifth badge** | Tunneling → annealers (D-Wave) used for optimization pilots. Badge unlocks. |
| **Quantum in real life, today** | Three examples, one line each: **post-quantum cryptography** is already switched on in browsers (the clearest real-world impact, and it's a software change); **finance trials** on real hardware (e.g. HSBC + IBM bond trading, 2025); **chemistry** with quantum + supercomputers (IBM + RIKEN, available as a Qiskit add-on). Plus one honest line: most "advantage" today is narrow or still debated. |
| **Next steps** | Run on IBM hardware this week (notebook ready) · IBM Quantum Learning (free courses) · IBM Quantum Challenge / Qiskit Global Summer School · the link stays live. QR. |

**Before the talk:** re-check the real-life examples and add anything from the last few
months. My list is based on what I know as of mid-2026. In particular, see what came of IBM's
"quantum advantage by end of 2026" goal.

The self-paced version adds a longer **"Quantum in the real world"** reading page (the hardware
race, error correction, certified randomness, more examples) for anyone who wants more after
the session.

---

## Status (2026-12-07)

Built: participant app (`/w/qiskit2026`), 17-slide deck (`/w/qiskit2026/slides`, P = presenter
view with notes and timings), 3 follow-along cells, 5 core + 3 bonus levels, hardware page with a
Colab notebook, wrap-up page, lab notebook export. Every level is tested end to end with its
solution (`scripts/e2e-levels.mjs`). The sandbox bonus (B4) was dropped: every level is already a
free-form editor.

Before the event: fill in `src/workshops/qiskit2026/slides/config.ts` (event name, date) and
re-check the real-world slide and wrap-up page.

## Build checklist (static site on the Cloudflare CDN)

No live sync, login, or dashboard (see PLAN.md §0a). Badges and progress are stored on the device.

- **Slides:** ~14 (talk) + 3 (wrap-up), plus the self-paced "real world" page.
- **Follow-along cells:** 3 (A, B, C).
- **Levels:** 5 core + 4 bonus, each `README.md` + `starter.py` + `solution.py` + `check.py`
  + `meta` (badge, target picture, hint).
- **Platform features this needs beyond the notebook:** level path + badge state
  (IndexedDB), target-histogram card, gate chips in the key bar, hint/solution reveal, end
  screen badge card.
- **Helper package (`python/workshop`):** `check` decorator, `secret_box()` (per-device random
  secret), `mystery_boxes()`, histogram comparison helper.
- **Export:** "IBM hardware" `.ipynb` with the runtime cell, and a full notebook of their lab.
- **Pre-rendered images:** transpile before/after, noisy vs. clean histogram.

## Still open

- Event name and date for the title slide and badge card.
