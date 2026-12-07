# Deployment

Live on Cloudflare: the lab at <https://learn.jabez.dev/w/qiskit2026>, the card page at <https://jabez.dev>.
**Push to `main` and it deploys** (GitHub Actions, `.github/workflows/deploy.yml`, about 2 minutes).

---

## How a change goes live

| Event | What runs |
|---|---|
| Push to `main` | `npm test` → `npm run build` → `wrangler deploy` (lab). If `sites/jabez.dev/` changed in the push, that Worker is deployed too. |
| Pull request | `npm test` + `npm run build` only, nothing is deployed. |
| Actions tab → *deploy* → *Run workflow* | Redeploys both, whatever changed. |

Each deploy is a Worker version tagged with the commit SHA. **Rollback:** Cloudflare dashboard →
Workers & Pages → `learn` → Deployments → pick an earlier version → Deploy (or
`npx wrangler rollback`). Then fix forward with a normal push.

### Where the Qiskit wheel comes from

The wheel takes the Rust + Emscripten toolchain to build (`python/qiskit-wasm/build.sh`), which CI
doesn't do. It's published once per Qiskit version as a GitHub **release asset**, tag
`qiskit-wasm-<QISKIT_VERSION>`. `scripts/fetch-runtime.mjs` uses the local
`python/qiskit-wasm/dist/qiskit-<version>-*.whl` if there is one, otherwise downloads it from that release.
Everything else in `public/py/` comes from npm (`pyodide`), jsDelivr and PyPI, pinned, and CI caches it.

When you bump Qiskit or rebuild the wheel:

```sh
cd python/qiskit-wasm && ./build.sh && npm test            # build + full test suite
V=$(grep ^QISKIT_VERSION versions.env | cut -d= -f2)
gh release create "qiskit-wasm-$V" dist/qiskit-$V-*.whl --title "Qiskit $V (wasm)" --notes "Built by python/qiskit-wasm/build.sh"
# rebuilt the same version? replace the asset instead:
# gh release upload "qiskit-wasm-$V" dist/qiskit-$V-*.whl --clobber
```

Publish the release **before** pushing the `versions.env` change, or that CI run fails at the build step.

---

## One-time setup (done once, kept here for reference)

1. **Domain:** `jabez.dev` is a zone on the Cloudflare account (nameservers `*.ns.cloudflare.com`).
2. **API token:** Cloudflare dashboard → My Profile → API Tokens → Create Token → template
   **Edit Cloudflare Workers**. Account resources: your account. Zone resources: `jabez.dev`.
   Add one more permission: **Zone → DNS → Edit** (custom domains create DNS records).
3. **GitHub secrets** (repo Settings → Secrets and variables → Actions):
   - `CLOUDFLARE_API_TOKEN`: the token above
   - `CLOUDFLARE_ACCOUNT_ID`: dashboard → Workers & Pages → Account ID (right sidebar)
4. **Wheel release:** `qiskit-wasm-2.6.3` (command above).
5. First push to `main` creates both Workers and their custom domains (`learn.jabez.dev`, `jabez.dev`).

Deploying by hand still works: `npx wrangler login` once, then `npm run deploy` (lab) or
`cd sites/jabez.dev && npx wrangler deploy` (card).

## Checks after the first deploy

- `https://learn.jabez.dev/w/qiskit2026` loads, the status pill reaches "Qiskit ready".
- DevTools console: `crossOriginIsolated === true` (from `public/_headers`: COOP/COEP, so a
  running cell can be interrupted). `/py/*` and `/assets/*` respond with `Cache-Control: … immutable`.
- A deep link (`/w/qiskit2026/lab/coin`) loads directly (`not_found_handling: single-page-application`).
- `https://jabez.dev` shows the card and it links to the lab.

## Limits to keep in mind

- Workers static assets: **25 MiB per file**, 20,000 files. Largest file today: the SciPy wheel,
  14 MB. If a wheel ever passes 25 MiB, move `public/py/` to R2 (PLAN.md §3).
- The lab is a **Worker with Static Assets**, not a Pages project, because the live-session phase
  (PLAN.md §8–10: Room Durable Object, D1, login) needs Durable Objects on the same Worker.

## Old GitHub Pages copy

`npm run deploy:gh` (builds with `BASE_PATH=/workshops/`, force-pushes `dist/` to `gh-pages`) still
works but no longer gets updates, and can't send headers (no cross-origin isolation). Once
Cloudflare is confirmed working, turn Pages off (repo Settings → Pages) and delete the `gh-pages`
branch so there's only one live copy.
