# Phase 0 results: Qiskit in the browser

**Verdict: go.** Qiskit **2.6.3** (the latest 2.x patch, pinned) builds for Pyodide **314.0.8** with
three small patches and passes every intro/intermediate check we wrote, plus 99.96% of Qiskit's own
test suite. Measured 2026-12-06.

## 1. Our intro + intermediate suite (`npm test`)

| Run | Result |
|---|---|
| Pyodide (Node) | **127 / 127 passed** |
| CPython 3.14 + PyPI Qiskit 2.6.3 (baseline) | 127 / 127 passed |

What it covers (`tests/`):

- **Intro** (`test_01_intro.py`): circuits and registers, `measure_all`, barrier/reset/id; every
  common gate (X Y Z H S S† T T† √X, RX/RY/RZ/P/U, CX CY CZ CH SWAP iSWAP, CRX/CRY/CRZ/CP, RXX/RYY/RZZ/RZX,
  CCX, CSWAP, MCX); gate identities; `Statevector` (constructors, little-endian order, evolve,
  measure, sample_counts, expectation values, text/LaTeX); `StatevectorSampler` / `StatevectorEstimator`
  (counts, bitstrings, named registers, multiple PUBs); `SparsePauliOp`; `BasicSimulator` / `BasicProvider`;
  `Operator`, `Pauli`; compose/inverse/tensor.
- **Intermediate** (`test_02_intermediate.py`): `transpile` at levels 0–3 (unitary preserved),
  coupling-map routing, many circuits at once, `GenericBackendV2` + `generate_preset_pass_manager`,
  `CouplingMap` helpers; `Parameter`/`ParameterVector` with sampler and estimator sweeps; `to_gate`,
  `control`, `power`, `inverse`, `UnitaryGate`, `prepare_state`/`initialize`; QASM 2 round trip, QASM 3
  export, QPY round trip; dynamic-circuit construction (`if_test`); `QFTGate`, `real_amplitudes`,
  `efficient_su2`, `n_local`, `zz_feature_map`, `qaoa_ansatz`, `PauliEvolutionGate`, `grover_operator`,
  `PhaseOracleGate`; `DensityMatrix`, `partial_trace`, entropy, concurrence, fidelities, `Clifford`;
  noise via `Kraus`/`SuperOp`; Euler and two-qubit decomposers; `BackendSamplerV2` / `BackendEstimatorV2`;
  a VQE-style `scipy.optimize.minimize` loop.
- **Algorithms** (`test_03_algorithms.py`): coin flip, GHZ (3/5/8), superdense coding, teleportation,
  Deutsch–Jozsa, Bernstein–Vazirani, Simon, Grover (3 qubits), QPE, QFT, mid-circuit measure + reset.
- **Visualization** (`test_04_visualization.py`): text and `mpl` drawings (all 4 styles), LaTeX source,
  `plot_histogram`, `plot_distribution`, Bloch vector/multivector, city/hinton/paulivec/qsphere,
  `array_to_latex`, all rendered to real PNGs.

## 2. Qiskit's own unit tests (`./upstream-tests.sh`)

64,866 tests from the 2.6.3 sdist, across 15 areas (circuit, compiler, converters, dagcircuit,
passmanager, primitives, providers, qasm2, qasm3, qpy, quantum_info, result, synthesis, transpiler,
visualization).

| | Passed | Failed | Skipped |
|---|---|---|---|
| CPython (baseline) | 64,776 | 22 | 78 |
| **Pyodide** | **64,444** | 40 | 96 |

Only **23 tests fail in Pyodide but pass on CPython**, plus **1 that crashes** the runtime. None
touch intro/intermediate material:

| Count | Cause | Relevant to workshops? |
|---|---|---|
| 11 | **32-bit wasm limits**: a `for_loop` over a range with step 2⁶⁰ through QPY; a 4-billion-bit classical register | No |
| 6 | **No processes**: tests that force multiprocessing (`num_processes=`, parallel `random_clifford`) | No. Normal `transpile` runs serially and passes |
| 3 | `LookaheadSwap` (a non-default router) picks different swaps | No. Default routing (Sabre) passes everything |
| 3 | Test-harness artifacts (warning order, `unittest.mock` import) | No |
| 1 crash | `test_deep_parameter_expression`: 10,000 nested `sin()` overflows the wasm stack | No (see [upstream-crashers.txt](upstream-crashers.txt)) |

## 3. Browser load (`npm run test:browser`)

Headless Chromium, cross-origin isolated (`crossOriginIsolated === true`), everything served
same-origin. "Phone" = 4× CPU slowdown, 12 Mbps, 70 ms latency, 390×844 viewport.

| Profile | Download | Python ready | Qiskit imported | First circuit sampled | First plot drawn |
|---|---|---|---|---|---|
| Desktop, cold | 53 MB | 2.2 s | 7.7 s | 7.8 s | 11.4 s |
| Phone, cold | 53 MB | 11.7 s | 34.5 s | 34.6 s | 48.1 s |
| Phone, warm | 31 MB* | 9.0 s | 24.4 s | 24.5 s | 32.7 s |

\*Headless Chromium's in-memory HTTP cache still re-fetched the large files, so "warm" here mostly measures
CPU work (wasm compile + imports). A service worker cache will make real warm loads network-free.

Startup download is **~32 MB** (Pyodide core 7, scipy 14, Qiskit 6.3, numpy 3, rustworkx 1.3).
The first plot adds ~14 MB (matplotlib 7, sympy 4, fonttools 1, pillow 1). Wheels are already
zip-compressed, so brotli saves little beyond Pyodide's core.

**Implications for Phase 1:**
- Start loading Python on the join page (participants watch slides for minutes before the first activity).
- Service-worker cache all runtime files, so reloads on phones skip the download.
- On a mid-range phone, even warm, it's ~25 s until Qiskit is ready, mostly CPU (import + wasm
  compile). Worth trying: **Pyodide memory snapshots** (boot from a pre-imported state), and
  trimming what loads at startup (check whether `sympy` is needed at all, and whether `scipy` can be lazy).
- Keep matplotlib lazy (only on first plot), as the test already does.

## 4. Known limitations for course authors

See the table in [README.md](README.md#known-limitations-browser-vs-a-normal-install). The two that
matter for intermediate material:

1. **No Aer** → no `AerSimulator` / noise models. Teach noise with `quantum_info` channels.
2. **No gate-map plots** (`plot_gate_map`, `plot_coupling_map`, `plot_circuit_layout`): they always
   render through the Graphviz binary. Plan: a matplotlib-based drawer in the workshop helper package (Phase 2).
