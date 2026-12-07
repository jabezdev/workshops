# Deployment

**Right now (temporary):** GitHub Pages at <https://jabezdev.github.io/workshops/w/qiskit2026>.
**The real plan:** Cloudflare, on `learn.jabez.dev` (the lab) and `jabez.dev` (the card page).
Move back to Cloudflare before anything in "What GitHub Pages can't do" is needed.

---

## Today: GitHub Pages (temporary)

```sh
npm run deploy:gh
```

That builds with `BASE_PATH=/workshops/` and force-pushes `dist/` to the `gh-pages` branch
(`scripts/deploy-gh-pages.mjs`). It also writes a `404.html` copy of `index.html` so deep links
work, and a `.nojekyll`. Pages serves the `gh-pages` branch root.

What points at GitHub Pages and must change when moving to Cloudflare:

| File | Value now | Change to |
|---|---|---|
| `src/workshops/qiskit2026/slides/config.ts` | `JOIN_URL` / `JOIN_SHORT` = `jabezdev.github.io/workshops/...` | `https://learn.jabez.dev/w/qiskit2026` / `learn.jabez.dev/w/qiskit2026` |
| `sites/jabez.dev/public/index.html` | card links to `https://jabezdev.github.io/workshops/w/qiskit2026` | `https://learn.jabez.dev/w/qiskit2026` |

The QR codes on the slides are generated from `JOIN_URL`, so they follow that one change.

### What GitHub Pages can't do

- **No custom headers.** `public/_headers` (COOP/COEP) is ignored, so the page is not
  cross-origin isolated: no `SharedArrayBuffer`, so **a running cell can't be interrupted**
  (`kernel.ts` falls back gracefully; everything else works). Caching of the 47 MB Python
  runtime is GitHub's default (10 min) instead of `immutable`, so repeat visits re-validate.
- **No server code.** Nothing from the live-session plan (Durable Objects, D1, login) can run.
- **Path prefix.** The app lives under `/workshops/`; routing handles it via `import.meta.env.BASE_URL`
  (`src/router.tsx`), so no code changes are needed when moving to a domain root.
- **Unknown paths return HTTP 404** (the `404.html` fallback still renders the app).
- `jabez.dev` is **not** hosted here. The "Can't scan? Go to jabez.dev" hint on the slides only
  works once `sites/jabez.dev` is deployed (below).

---

## The plan: Cloudflare (see PLAN.md §0a and §3)

### 1. The lab: `learn.jabez.dev`

One **Worker with Static Assets** (not Pages: Durable Objects can't live in a Pages project, and
the live-session phase needs them). Config is already in `wrangler.jsonc`:

- `assets.directory: ./dist`, `not_found_handling: single-page-application`
- route `learn.jabez.dev` as a custom domain

```sh
npx wrangler login        # once
npm run deploy            # = npm run build (BASE_PATH unset → "/") && wrangler deploy
```

`public/_headers` then applies:
- `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`
  (cross-origin isolation → cell interrupt via `SharedArrayBuffer`)
- `/py/*` and `/assets/*` cached `immutable` for a year (the runtime filenames are versioned)

Checks after deploying:
- `https://learn.jabez.dev/w/qiskit2026` loads, the status pill reaches "Qiskit ready".
- DevTools console: `crossOriginIsolated === true`.
- A deep link (`/w/qiskit2026/lab/coin`) loads directly.
- Workers static assets have a **25 MiB per-file limit**. Largest file today: scipy wheel, 14 MB.
  If the Qiskit or SciPy wheel ever passes 25 MiB, move `public/py/` to R2 (PLAN.md §3).

### 2. The card page: `jabez.dev`

A separate tiny static Worker in `sites/jabez.dev/` (one HTML file, no build):

```sh
cd sites/jabez.dev
npx wrangler deploy       # route jabez.dev as a custom domain (wrangler.jsonc)
```

The domain must be on the same Cloudflare account. Update the card's link (table above) first.

### 3. Later phases (not built yet)

From PLAN.md: live sessions and presenter sync (Room Durable Object, §8), login and cloud save
(§9), presenter dashboard (§10), D1 for users/sessions/attempts. They all ride on the same
Worker, which is why the lab is a Worker and not a Pages project.

---

## Switching back from GitHub Pages: checklist

1. Change `JOIN_URL` / `JOIN_SHORT` and the `jabez.dev` card link (table above).
2. `npm run deploy` (lab) and `cd sites/jabez.dev && npx wrangler deploy` (card page).
3. Run the checks under "The lab".
4. Optional: turn off GitHub Pages (repo Settings → Pages) and delete the `gh-pages` branch,
   so there's only one live copy.
