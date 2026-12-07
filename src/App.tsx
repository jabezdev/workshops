import { lazy, Suspense, useEffect } from "react";
import { navigate, usePath } from "./router";
import { kernel } from "./kernel/kernel";
import { Home } from "./workshops/qiskit2026/Home";
import { LevelPage } from "./workshops/qiskit2026/LevelPage";
import { FollowPage } from "./workshops/qiskit2026/FollowPage";
import { HardwarePage } from "./workshops/qiskit2026/HardwarePage";
import { NextPage } from "./workshops/qiskit2026/NextPage";
import { SandboxPage } from "./workshops/qiskit2026/SandboxPage";
import { LEVELS, FOLLOW } from "./workshops/qiskit2026/levels";

const Slides = lazy(() => import("./workshops/qiskit2026/slides/Deck"));
export const BASE = "/w/qiskit2026";

export function App() {
  const path = usePath();
  const rel = path.startsWith(BASE) ? path.slice(BASE.length).replace(/\/$/, "") : null;
  const slides = rel === "/slides";

  // Start loading Python right away (the projector's slide deck doesn't need it).
  useEffect(() => { if (!slides) kernel.boot(); }, [slides]);
  useEffect(() => { if (rel === null) navigate(BASE, true); }, [rel]);

  if (rel === null) return null;
  if (slides) return <Suspense fallback={null}><Slides /></Suspense>;
  const level = /^\/lab\/([\w-]+)$/.exec(rel);
  if (level) {
    const l = LEVELS.find((x) => x.id === level[1]);
    if (l) return <LevelPage key={l.id} level={l} />;
  }
  const follow = /^\/try\/([\w-]+)$/.exec(rel);
  if (follow) {
    const f = FOLLOW.find((x) => x.id === `try-${follow[1]}`);
    if (f) return <FollowPage key={f.id} item={f} />;
  }
  if (rel === "/hardware") return <HardwarePage />;
  if (rel === "/next") return <NextPage />;
  if (rel === "/sandbox") return <SandboxPage />;
  return <Home />;
}
