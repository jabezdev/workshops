# workshops

Browser-only Qiskit workshops: slides + an in-browser lab (Pyodide + a self-built Qiskit wheel).
Static site, served from the Cloudflare CDN at `learn.jabez.dev`. See `PLAN.md` for the bigger plan.

## Commands

| | |
|---|---|
| `npm run dev` | Assemble the Python runtime into `public/py/`, then start Vite (http://localhost:5173) |
| `npm test` | Unit tests (circuit parser, simulator, code edits) |
| `node scripts/e2e-levels.mjs` | Plays every lab level on a phone viewport (dev server must be running) |
| `node scripts/shoot-slides.mjs <dir>` | Screenshots every slide |
| `npm run build` | Production build into `dist/` |
| `npm run deploy` | Build and deploy to Cloudflare by hand (normally CI does this on push to `main`) |

The Qiskit wheel comes from `python/qiskit-wasm/dist/`. If it's missing, `npm run runtime` downloads it from the
`qiskit-wasm-<version>` GitHub release; to change it, rebuild with `python/qiskit-wasm/build.sh` (see DEPLOYMENT.md).

## Layout

- `src/circuit/` code ⇄ circuit: parser, layout, JS simulator (instant preview), code edits, SVG view
- `src/lab/` the lab cell (circuit + CodeMirror + results), storage, progress
- `src/kernel/` Pyodide in a Web Worker
- `src/slides/` slide engine (ported from presentasyon)
- `src/workshops/qiskit2026/` content: levels, pages, slides
- `python/workshop/` helper package loaded into every kernel
