import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Cross-origin isolation (SharedArrayBuffer → interrupting a running cell). Production sets
// the same headers in public/_headers.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  // "/" on a domain of its own; "/workshops/" for GitHub Pages (set BASE_PATH when building).
  base: process.env.BASE_PATH ?? "/",
  plugins: [react()],
  server: { headers: isolation, host: true },
  preview: { headers: isolation, host: true },
  worker: { format: "es" },
  test: { include: ["src/**/*.test.ts"] },
});
