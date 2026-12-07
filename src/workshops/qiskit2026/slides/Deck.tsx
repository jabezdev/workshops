import { useEffect } from "react";
import { Deck as Engine } from "../../../slides/Deck";
import { SLIDES, DARK_SLIDES } from "./slides";
import { Chrome, DARK } from "./ui";
import "../../../slides/deck.css";

DARK_SLIDES.forEach((i) => DARK.add(i));

// Prefix each slide's notes with its time budget and the running total.
let t = 0;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
for (const s of SLIDES) {
  if (!s.secs || s.notes?.startsWith("⏱")) continue;
  t += s.secs;
  s.notes = `⏱ ${clock(s.secs)}, ends at ${clock(t)}\n\n${s.notes ?? ""}`;
}

export default function Deck() {
  useEffect(() => {
    document.documentElement.classList.add("deck-mode");
    document.title = "Quantum Programming Slides";
    return () => document.documentElement.classList.remove("deck-mode");
  }, []);
  const presenter = new URLSearchParams(location.search).has("presenter");
  return (
    <div className="deck-root">
      <Engine slug="qiskit2026" presentation={{ slides: SLIDES, chrome: Chrome }} presenter={presenter} />
    </div>
  );
}
