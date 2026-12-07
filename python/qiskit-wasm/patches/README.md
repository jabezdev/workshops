# Qiskit wasm patches

Applied in order by `../build.sh` to the pinned Qiskit sdist. Each one is the smallest change
that lets Qiskit build and run on `wasm32-unknown-emscripten`. None changes results students can observe.

| Patch | Why |
|---|---|
| `0001-no-crossterm-on-emscripten.patch` | `qiskit-circuit` uses `crossterm` only to read the terminal width for the Rust text drawer. `crossterm` pulls in `mio`, which has no wasm backend. On emscripten the width falls back to 80 columns (the same fallback Qiskit uses when no terminal exists). |
| `0002-faer-without-rayon.patch` | `faer`'s default `rayon` feature pulls in `spindle` → `atomic-wait`, which has no emscripten backend. Builds `faer` single-threaded instead. Pyodide has no threads anyway, so nothing is lost. |
| `0003-primitive-job-without-threads.patch` | `PrimitiveJob` (behind `StatevectorSampler`/`Estimator` and `BackendSamplerV2`/`EstimatorV2`) runs each job on a `ThreadPoolExecutor`, which fails in Pyodide with "can't start new thread". On emscripten it now runs the job in place and returns an already-finished future. `job.result()`/`status()` behave the same; `cancel()` has nothing to cancel. |

When bumping `QISKIT_VERSION`, re-apply these (they may need rebasing or may become unnecessary),
rebuild, and run the full test suite.
