# qiskit-wasm

Qiskit 2.x compiled for the browser (Pyodide / WebAssembly), plus the tests that prove it works
for intro and intermediate workshops. Phase 0 of [PLAN.md](../../PLAN.md).

```bash
npm install
npm run build          # ./build.sh: toolchain in ../../.toolchain, wheel → ./dist   (~5 min warm, longer cold)
npm test               # our intro/intermediate suite inside Pyodide (Node)
npm run test:cpython   # the same suite on regular CPython, as a baseline
npm run test:browser   # headless Chromium: cold/warm load times, desktop vs. throttled phone
./upstream-tests.sh    # Qiskit's own unit tests on CPython and Pyodide; then: node upstream-compare.mjs
```

## Pinned versions

[`versions.env`](versions.env) pins Qiskit, Pyodide, pyodide-build, Rust and Emscripten together.
[`runtime.json`](runtime.json) lists what a kernel loads, and when:

| Group | Loaded | Contents |
|---|---|---|
| `pyodide` | at startup | numpy, scipy, typing-extensions, micropip |
| `pypi` | at startup | rustworkx (ships a Pyodide wheel on PyPI), dill, stevedore |
| our wheel | at startup | `dist/qiskit-*.whl` |
| `pyodide_lazy` / `pypi_lazy` | first plot | matplotlib, pillow, sympy, pylatexenc |
| `on_demand` | when a function needs it | pandas + seaborn (only `plot_state_qsphere`) |

Every wheel is served from our own origin (never PyPI at runtime): deterministic, cacheable,
and required by the cross-origin isolation headers.

## How the build works

`pyodide build` cross-compiles Qiskit's Rust core for `wasm32-unknown-emscripten` with the exact
Rust and Emscripten versions the pinned Pyodide expects. Three small patches are needed; see
[patches/README.md](patches/README.md).

## Known limitations (browser vs. a normal install)

| Limitation | Workaround for course material |
|---|---|
| No **qiskit-aer** (C++/OpenMP). No `AerSimulator`, no Aer noise models. | `StatevectorSampler`/`StatevectorEstimator`, `BasicSimulator`. Teach noise with `quantum_info` channels (`Kraus`, `SuperOp`, `DensityMatrix.evolve`); see `test_noise_without_aer_via_kraus`. |
| **Dynamic circuits** (`if_test`, `while_loop`…) can be built and drawn but not simulated (same as any install without Aer). | Use deferred measurement (controlled gates), as in `test_teleportation_deferred_measurement`. |
| `StatevectorSampler` rejects **mid-circuit measurement / reset** (same as any install). | `BasicSimulator().run(...)` handles them. |
| `plot_gate_map` / `plot_circuit_layout` / `plot_coupling_map` always render through the **Graphviz binary**, even with `qubit_coordinates`. | Not available yet. Planned: a matplotlib-based drawer in the workshop helper package (Phase 2). |
| 32-bit wasm: integers in `for_loop` ranges and register sizes are limited to 32 bits in places. | Irrelevant at teaching scale. |
| No threads / processes. | Patched so primitives run in place; `transpile([...many])` runs serially. |
| No network from Python (`QiskitRuntimeService`, real hardware). | Out of scope for the browser kernel. |
