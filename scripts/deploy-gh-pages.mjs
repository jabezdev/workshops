// Publishes dist/ to the gh-pages branch (GitHub Pages). Run via `npm run deploy:gh`, which builds
// with BASE_PATH=/workshops/ first. Adds a 404.html copy of index.html so deep links like
// /workshops/w/qiskit2026/lab/coin load the app, and .nojekyll so every file is served as is.
import { copyFile, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const remote = execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" }).trim();
const git = (...args) => execFileSync("git", args, { cwd: dist, stdio: "inherit" });

await copyFile(join(dist, "index.html"), join(dist, "404.html"));
await writeFile(join(dist, ".nojekyll"), "");
await rm(join(dist, "_headers"), { force: true }); // Cloudflare-only; GitHub Pages ignores it
await rm(join(dist, ".git"), { recursive: true, force: true });
git("init", "-q", "-b", "gh-pages");
git("add", "-A");
git("commit", "-q", "-m", "Deploy to GitHub Pages");
git("push", "-f", remote, "gh-pages");
await rm(join(dist, ".git"), { recursive: true, force: true });
console.log("Published to the gh-pages branch.");
