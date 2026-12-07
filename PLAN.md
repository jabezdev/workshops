# workshops — plan

A browser-only Python notebook for teaching Qiskit, fused with live, synced slides.
Participants open one short link, need no account, and see exactly what the presenter
shows. Activities live inline between slides, results stream to a presenter dashboard,
and after the workshop the same link becomes the self-paced archive.

---

## 0. Decisions (locked)

| Topic | Decision |
|---|---|
| Domain | **`learn.jabez.dev`** |
| Login | **GitHub + Google OAuth** (optional; anonymous by default) |
| Presenter visibility | **Presenter can see each participant's code** (with a notice on the join page) |
| Authoring | **TSX** slides (like presentasyon) + `.py` activity files |
| Qiskit | **2.x, one pinned stable release**, built for Pyodide and tested extensively (see §2) |
| Offline / LAN mode | **Not for now** |
| Devices | **Phones and tablets are first-class**, not just laptops (see §7a) |

## 0a. Current priority (2026-12-06)

**Ship the content and the online lab first; everything live comes later.** For the first
workshop (Qiskit intro + lab, see `workshops/qiskit2026/OUTLINE.md`) the deliverable is a
**static build served from the Cloudflare CDN** (Worker static assets, no server code):
slides, self-paced view, in-browser notebook/activities with local checks, IndexedDB save,
`.ipynb` export. COOP/COEP via `_headers`.

Deferred until after that ships: live sessions/Room DO and presenter sync (§8), login and cloud
save (§9), dashboard (§10), D1. Keep the code shaped so they can be added (Kernel interface,
step model), but build none of it now.

---

## 1. What we're building

| Piece | What it is |
|---|---|
| **Notebook** | Jupyter-like cells (code + markdown) running real Python **in the browser** via Pyodide (WebAssembly). No server-side kernel, no Google account. |
| **Workshop** | An ordered sequence of *steps*: slides and activities, interleaved. One URL per workshop. |
| **Live session** | The presenter starts a session; participants join with a short code/QR and *follow* the presenter step by step (1:1 with the projector). |
| **Activity** | A notebook section with starter code + hidden checks. Running the check reports pass/fail to the session. |
| **Dashboard** | Presenter-only, live grid of participants × activities: who passed, who's stuck, common errors. |
| **Archive** | When the session ends, the same URL works self-paced: slides + activities inline, plus an export (`.ipynb` / zip folder). |
| **Accounts (optional)** | Anonymous by default. Log in only to save progress across devices; anon progress merges on login. |

---

## 2. The one risk to settle first: Qiskit in Pyodide

Everything else is ordinary web engineering. This isn't, so it's **Phase 0, a go/no-go spike**.

- Modern Qiskit (1.x / 2.x) has a compiled **Rust core** (PyO3). It's not guaranteed to be in
  Pyodide's prebuilt package index for the Pyodide version we pick. We need a
  `wasm32-emscripten` wheel. Pyodide's toolchain (`pyodide build`) supports Rust/PyO3
  packages (pydantic-core, cryptography do this), so building one ourselves is realistic.
- **qiskit-aer** (C++/OpenMP) is unlikely to work. We don't need it for teaching: use
  `qiskit.quantum_info.Statevector`, `qiskit.primitives.StatevectorSampler`/`Estimator`, and
  `BasicSimulator`. These cover Bell states, superposition, Deutsch–Jozsa, Grover on a few qubits.
- Drawing: `qc.draw("text")` works anywhere. `qc.draw("mpl")` needs matplotlib (in Pyodide)
  plus `pylatexenc` (pure Python). `plot_histogram` needs matplotlib.

> **Phase 0 done (2026-12-06): go.** Qiskit 2.6.3 builds for Pyodide 314.0.8 with 3 small patches,
> passes 127/127 of our intro/intermediate tests and 64,444 of Qiskit's own tests (only 23 wasm-only
> failures, none relevant to teaching). Phone cold start is ~35 s to a ready kernel, so Phase 1 must
> preload during slides and cache aggressively. Details: `python/qiskit-wasm/RESULTS.md`.

**Spike checklist (1–2 days):**
1. `micropip.install("qiskit")` on the latest Pyodide. Does a usable wheel resolve?
2. If not, build the wheel with `pyodide build` (pin the Qiskit version) and self-host it.
3. Run: build a Bell circuit → `StatevectorSampler` → `plot_histogram` → `draw("mpl")`.
4. Measure cold load (Pyodide + numpy + scipy + matplotlib + qiskit) and warm load from cache.

**Fallbacks, in order:**
- (a) Self-built wheel. The expected outcome.
- (b) Pin an older Qiskit that resolves. Teaching APIs are stable enough.
- (c) Server kernel on **Cloudflare Containers / Sandbox SDK** for the code cells only. Same UI,
  different executor behind the same `Kernel` interface (see §5). Costs money, needs abuse limits.

Design the kernel behind an interface from day one so (c) is a swap, not a rewrite.

**Pinning policy.** Pin one exact Qiskit 2.x version (`QISKIT_VERSION` in
`python/qiskit-wasm/versions.env`), plus the exact Pyodide version it was built against. Pick
the latest *patch* of a minor line that has had a few releases. Patch releases are bug-fix-only, so
that's the stable choice. Upgrading is deliberate: rebuild the wheel, run the full test suite (§2a),
then bump. Students learn current 2.x APIs, not deprecated 1.x ones.

### 2a. Qiskit-in-browser test suite

"Tested extensively" means three layers, all runnable from one command:

1. **Smoke tests in Node + Pyodide.** Import every public module students touch, then run
   teaching scenarios end to end: Bell/GHZ states, superposition, measurement and sampling,
   `Statevector`/`Operator`/`DensityMatrix`, `StatevectorSampler`/`StatevectorEstimator`,
   `BasicSimulator`, `transpile` at all optimisation levels, parameterised circuits, QASM 2/3
   export, Deutsch–Jozsa, Bernstein–Vazirani, Grover (2–3 qubits), QFT, teleportation, text
   and `mpl` drawings, `plot_histogram`, `plot_bloch_multivector`.
2. **Qiskit's own unit tests (curated subset)** run inside Pyodide: `quantum_info`, `circuit`,
   `primitives`, `transpiler`, `qasm2`, `visualization` (non-image). Record pass/fail/skip
   per module and treat known wasm limitations (threads, multiprocessing) as documented skips.
3. **Browser test** in headless Chromium: cold and warm load times, a full activity run, and
   memory use, including a throttled "mid-range phone" profile.

---

## 3. Cloudflare architecture

**Use one Worker with Static Assets, not Pages + Pages Functions.** Cloudflare has been moving
Pages features into Workers, and the key reason here: **Durable Objects can't be defined
inside a Pages project**. One Worker can serve the SPA from the CDN, the API, and the DOs, all
in one deploy. Static assets on Workers get the same edge caching and free asset requests as Pages.

```
                 ┌──────────────────────── Cloudflare ─────────────────────────┐
 Browser ──────▶ │ Worker (single deploy)                                      │
  SPA (React)    │  ├─ static assets: SPA, Pyodide runtime, qiskit wheel       │
  Pyodide in a   │  ├─ /api/*   (Hono) auth, notebooks, sessions, export      │
  Web Worker     │  └─ /live/:code  → WebSocket → Durable Object "Room"       │
                 │                                                             │
                 │  Durable Object  Room (one per live session)               │
                 │    presenter position, roster, live results (hot state)    │
                 │    WebSocket Hibernation API, so idle rooms cost ~nothing   │
                 │                                                             │
                 │  D1   users, saved notebooks, sessions, attempts (durable) │
                 │  R2   (later) exports, large wheels if > 25 MiB asset limit │
                 └─────────────────────────────────────────────────────────────┘
```

- **Dev:** Vite + `@cloudflare/vite-plugin`, which runs the Worker, DO, and D1 locally in
  `workerd` alongside the React dev server. One `npm run dev`.
- **Headers:** `COOP: same-origin` + `COEP: require-corp` (via the Worker, or `_headers` for
  assets) to enable `SharedArrayBuffer`, which makes **interrupting a running cell** possible
  without killing the kernel. This is why Pyodide and all assets must be **self-hosted on the same
  origin** (no jsDelivr), so isolation doesn't block them.
- **Caching:** a service worker (as in presentasyon's PWA) caches Pyodide and the wheels after
  first load, so a second visit or a flaky venue Wi-Fi starts in seconds.
- **Domain:** **`learn.jabez.dev`**. As a subdomain, its cross-origin isolation headers and auth
  cookies stay out of the main site.

---

## 4. Reuse from presentasyon

presentasyon already has the hard UX parts: `Deck`, `Fragment` step reveals, `useScaleToFit`
(a fixed 16:9 stage scaled to any screen), the presenter view with notes, `useSync` (absolute
positions, seq/ack, resend, last-writer-wins), the components (`Slide`, `Bullets`, `Cards`,
…), and per-deck `theme.css`.

**Plan: copy `engine/`, `components/`, `styles/base.css` into this repo** and adapt them. Don't
depend on presentasyon at first; the two will diverge, since slides here become one step type
among several. Two real changes:

1. **Transport:** `useSync`'s Node `ws` relay becomes the Room DO. Keep its message
   semantics (absolute `{step, fragment}`, seq/ack), which already survive reconnects and redeploys.
2. **Authority:** in presentasyon anyone can navigate everyone. Here **only the presenter
   drives**. Participants follow, but can *detach* to look back, with a "↩ Back to live" button.

If the shared code stabilises later, extract it into a small package both repos import.

---

## 5. Frontend structure

React + TypeScript + Vite, React Router (SPA).

```
src/
  app/                routes, layout, auth context
  engine/             from presentasyon: Deck, Fragment, scale-to-fit, presenter view
  components/         slide components (from presentasyon) + <Activity/>, <Callout/>
  notebook/
    Notebook.tsx      cell list, run all, restart, keyboard (Shift+Enter, etc.)
    Cell.tsx          CodeMirror 6 (Python), markdown cells (react-markdown + KaTeX)
    outputs/          stdout/stderr stream, PNG (matplotlib), HTML reprs, tracebacks
    store.ts          notebook state, IndexedDB persistence, debounced cloud sync
  kernel/
    Kernel.ts         interface: run(code) → stream of outputs, interrupt(), restart()
    pyodide.worker.ts Pyodide in a Web Worker (UI never freezes), preloads qiskit
    PyodideKernel.ts  implements Kernel via the worker (Comlink or postMessage)
  live/
    useRoom.ts        WebSocket to the Room DO (evolved useSync)
    JoinPage.tsx      enter code / scan QR
  dashboard/          presenter grid, per-activity stats, error clusters
workshops/            CONTENT, one folder per workshop (see §6)
worker/
  index.ts            Hono app: routes + static assets fallback
  room.ts             Room Durable Object
  auth.ts             OAuth + session cookies
  db/migrations/      D1 SQL migrations
python/
  workshop/           tiny Python helper package loaded into every kernel:
                      check helpers, result reporting, pretty asserts
```

**Kernel details**
- One Pyodide instance per open notebook, run in a Web Worker. State persists across cells like Jupyter.
- Output capture: redirect `sys.stdout`/`stderr`. Patch matplotlib to the `agg` backend and
  emit `plt.show()` as a PNG data URL. Support `_repr_html_` / `_repr_png_` for rich reprs.
- Interrupt via `pyodide.setInterruptBuffer` (needs the COOP/COEP setup above). Restart = new worker.
- Show a clear loading state ("Loading Python… Loading Qiskit…") with progress. Start
  loading as soon as the join page opens, before the first activity.

---

## 6. Content model (authoring)

Same spirit as presentasyon (a folder per workshop, TSX, theme.css, images), with activities
as plain `.py` files so you write them in a real editor and can test them with real Python.

```
workshops/qiskit2026/
  meta.json            title, date, tags, description
  index.tsx            the step order
  theme.css
  images/
  slides/
    01-title.tsx
    02-what-is-a-qubit.tsx
  activities/
    bell-state/
      README.md        instructions shown above the cells
      starter.py       cells split by "# %%" markers (VS Code / Jupytext style)
      solution.py      revealed on demand (or by presenter) after N attempts
      check.py         hidden checks, run against the user's namespace
```

```tsx
// workshops/qiskit2026/index.tsx
export default defineWorkshop({
  steps: [
    slide(Title),
    slide(WhatIsAQubit),
    activity("bell-state"),   // full notebook inline at this point in the flow
    slide(Entanglement),
    sandbox(),                // free-play notebook, no checks
  ],
});
```

**Checks** run client-side in the same kernel, after the user's code:

```python
# check.py
from workshop import check

@check("Circuit has 2 qubits")
def _(ns): assert ns["qc"].num_qubits == 2

@check("Produces a Bell state")
def _(ns):
    from qiskit.quantum_info import Statevector
    sv = Statevector(ns["qc"].remove_final_measurements(inplace=False))
    assert sv.equiv(Statevector.from_label("00").evolve(...))  # or compare probabilities
```

Client-side checks can be bypassed by a determined student. That's fine for a workshop: the
goal is feedback, not grading. If grading ever matters, re-run checks on the server kernel (fallback c).

A build step (Vite plugin) validates each workshop: every `activity()` folder exists, and
optionally runs `solution.py` + `check.py` under CPython + Qiskit in CI, so a Qiskit upgrade
that breaks an activity fails the build instead of failing on stage.

---

## 7. Views and routes

| Route | Who | What |
|---|---|---|
| `/` | everyone | workshop library (from presentasyon's library) |
| `/join` · `/j/:code` | participants | join a live session (code like `QK-4821`, QR on the title slide) |
| `/w/:slug` | everyone | **the workshop.** Live mode if joined to a session, otherwise self-paced |
| `/w/:slug/present` | presenter | stage view, the same 16:9 render participants see |
| `/w/:slug/presenter` | presenter | notes, next step, timer, controls, mini dashboard |
| `/w/:slug/dashboard` | presenter | full results dashboard (live or past session) |
| `/play` | everyone | blank scratch notebook (the "just a Colab" use case) |
| `/me` | logged-in | saved notebooks and workshop progress |

**1:1 view.** Slides render on a fixed 16:9 stage scaled to fit, so a participant's laptop shows
exactly the projector's frame, fragments included. On an **activity step**, the projector shows
the activity (your notebook, so you can live-code) while each participant gets *their own* editable
copy of the same activity. Same content, own kernel.

**Follow vs. detached.** Participants follow by default. Scrolling back or opening another step
detaches them, and a pill shows "Live: slide 14 · ↩ Back to live". Presenter controls: lock follow
(no detaching), reveal solution, pause/resume submissions.

**Self-paced / archive.** No live session means a vertical, scrollable document: slides as framed
cards in order, activities inline as notebooks. This is the shareable post-workshop link.
"Download" gives a zip with one `.ipynb` per activity, slide PDFs/images, and a README, for people
who prefer a folder or want to run it in Jupyter/Colab later.

---

## 7a. Phones and tablets

Some participants won't have a laptop, so every view must work well on a phone (≥ 360 px wide)
and a tablet, in portrait and landscape, with touch only.

**Python on mobile.** Pyodide + Qiskit runs on modern iOS Safari and Android Chrome, but it's a
large download (~30–50 MB before compression) and uses a few hundred MB of memory. So:
- Show download size and progress, and start loading on the join page, while you're still on slides.
- Cache aggressively (service worker) so a reload or a backgrounded tab doesn't re-download.
- iOS kills memory-heavy background tabs. Persist notebook state to IndexedDB on every
  run/edit so a reload loses nothing, and re-run setup cells automatically on reload.
- Load matplotlib lazily, on first plot, to cut startup cost.
- Test on a real older iPhone and a mid-range Android before each workshop. Phase 0 measures this.

**Layout**
- **Slides:** the 16:9 stage fills the width. In portrait it sits on top with notes/controls
  below. Pinch-zoom on a slide for small text, swipe only when detached (in follow mode the presenter drives).
- **Notebook:** single column, full-width cells, outputs scroll horizontally inside the cell (circuit
  diagrams are wide) rather than the page. Tap a run button on each cell instead of relying on Shift+Enter.
- **Editor:** CodeMirror 6 works with mobile keyboards. Add a **key bar** above the keyboard
  with the characters phones hide: `Tab` `(` `)` `[` `]` `:` `=` `.` `_` `"` `#`, plus undo/redo and Run.
  Turn off autocorrect/autocapitalise in code cells. Use a large font (≥ 16 px, which also stops iOS zoom-on-focus).
- **Activities on a phone:** collapsible instructions at the top, a sticky "Run checks" bar at the
  bottom, check results as a compact list. Instructions/notebook can be toggled as two tabs on small screens.
- **Tablets:** in landscape, slide/instructions on the left and notebook on the right (split view).
  Hardware keyboards get desktop shortcuts.
- **Touch targets** ≥ 44 px, safe-area insets for notches, no hover-only UI.
- **Live pill** ("Live: slide 14 · ↩ Back to live") stays thumb-reachable at the bottom.
- **Dashboard** is presenter-only and tuned for laptop/tablet, but stays readable on a phone (card list instead of grid).

---

## 8. Live sessions: the Room Durable Object

One DO instance per session, addressed by session code.

**State (in memory + DO storage):**
- `position`: `{ step, fragment }` (presenter-only writes)
- `participants`: `participantId → { name, joinedAt, lastSeen, currentStep, detached }`
- `results`: `activityId → participantId → { passed, attempts, lastError, firstPassAt, checks[] }`
- `settings`: follow lock, solutions revealed, submissions open

**Messages** (JSON over WebSocket, Hibernation API):
- presenter → room: `goto {step, fragment, seq}`, `settings {…}`
- participant → room: `hello {participantId, name}`, `where {step, detached}`,
  `attempt {activityId, passed, checks[], errorKind, durationMs}`
- room → participants: `state {position, settings}`
- room → presenter(s): `roster`, `result` deltas (throttled ~2/s)

Presenter auth on the socket is a role claim in the session cookie, checked at upgrade.

**Durability:** the DO writes attempts to D1 in batches (alarm every few seconds + on session
end), so dashboards for past sessions come from D1 and the DO can be evicted freely.

**Limits:** per-connection rate limit (as presentasyon's relay does), cap participants per room,
max message size, and attempts capped per activity per minute.

---

## 9. Identity, accounts and saving

- **Anonymous by default.** First visit: the Worker issues a signed, httpOnly
  `anon_id` cookie. Participants get a friendly generated name ("Curious Qubit 12"),
  editable, so your dashboard is readable without anyone signing up.
- **Local first.** Notebook state always saves to IndexedDB, with no account needed. Refresh-safe.
- **Login (optional):** GitHub + Google OAuth (most students already have one), implemented
  with a small OAuth library (e.g. Arctic) + session rows in D1, or Better Auth with its D1
  adapter. Optional magic link later if needed.
- **Merge on login:** anon notebooks and attempts get re-parented to the user (`anon_id → user_id`).
- **Cloud save:** logged-in notebooks sync to D1 (debounced, last-write-wins with an
  `updated_at` guard; conflicts are rare for single-user notebooks).
- **Presenter role:** `users.role = 'presenter'` set for your account only. Optionally put
  Cloudflare Access in front of `/api/presenter/*` as a second lock at no extra cost.

**D1 schema (first cut)**

```sql
users(id, email, name, avatar_url, role, created_at)
oauth_accounts(provider, provider_user_id, user_id)
auth_sessions(id, user_id, expires_at)
notebooks(id, owner_user_id, owner_anon_id, workshop_slug, activity_id, title, cells_json, updated_at)
live_sessions(id, code, workshop_slug, presenter_user_id, started_at, ended_at)
participants(id, live_session_id, anon_id, user_id, display_name, joined_at)
attempts(id, participant_id, activity_id, passed, checks_json, error_kind, duration_ms, code_json, created_at)
code_snapshots(participant_id, activity_id, cells_json, updated_at)   -- latest per participant+activity
```

Privacy: the join page says plainly what the presenter can see: display name, progress,
pass/fail, errors, **and their code**.

**Code snapshots.** Each check run (and a debounced snapshot every ~10 s while editing during a live
session) sends the activity's cells to the Room DO. The presenter can open any participant's
current code read-only from the dashboard, and optionally put a (names-hidden) snippet on the projector to
discuss a common mistake. Snapshots are stored in D1 (`code_snapshots`) for past sessions.

---

## 10. Presenter dashboard

- **Live grid:** rows = participants, columns = activities, cells = not started / trying (n
  attempts) / passed (time to pass). Sort by "stuck longest".
- **Per activity:** % passed over time, median time to pass, which check fails most.
- **Error clusters:** group by exception type + failing check name (e.g. "34% `qc` not
  defined", "12% wrong measurement count"). This tells you what to explain on stage.
- **Who's where:** how many are following vs. detached, and on which step.
- **Their code:** click a participant to see their current cells and last error, live.
  "Show on projector" puts the snippet on stage without the name.
- **Projector-safe:** a "show class progress" toggle that renders aggregate-only stats (no
  names) as an overlay on the stage view.
- Past sessions: same dashboard from D1, plus CSV export.

---

## 11. Phases

| # | Phase | Done when |
|---|---|---|
| 0 | **Qiskit-in-Pyodide spike** | A Bell circuit runs, samples and draws in the browser; load times measured; wheel strategy decided |
| 1 | **Notebook MVP** | `/play` works: cells, run/interrupt/restart, matplotlib output, IndexedDB save; deployed to the subdomain on one Worker |
| 2 | **Workshop content + self-paced view** | presenter engine/components ported; `qiskit2026` workshop renders slides + inline activities; checks run and show pass/fail locally; zip/.ipynb export |
| 3 | **Live sessions** | Room DO; join by code/QR; presenter drives, participants follow/detach; presenter view with notes |
| 4 | **Results + dashboard** | attempts flow to the DO and D1; live grid, error clusters, past-session view |
| 5 | **Accounts + cloud save** | OAuth login, anon→user merge, notebooks sync, `/me` |
| 6 | **Hardening** | rate limits, PWA caching of Pyodide/wheels, CI that runs every activity's solution against its checks, accessibility pass, real-device phone/tablet pass, load test a 60-person room |

Mobile isn't a phase of its own: every phase's UI is done only when it works on phone and tablet (§7a).

Phases 1–3 are enough to run a real workshop (no dashboard yet). Phase 4 is the "see their
performance" goal.

---

## 12. Open questions

All of the first round are answered (see §0). Still to decide later:
- Display-name policy: free text, or generated names only (avoids inappropriate names on a projector)?
- How long to keep past sessions' code snapshots (e.g. 90 days)?
