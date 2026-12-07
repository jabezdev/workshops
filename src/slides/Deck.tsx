import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SLIDE_H, SLIDE_W, useScaleToFit } from "./useScaleToFit";
import { useSync } from "./useSync";
import { PresenterView } from "./Presenter";
import type { Presentation } from "./types";
import { StepContext } from "./Fragment";

/** `presenter`: the speaker view (current + next slide, notes, timer), opened with P. */
type Props = { slug: string; presentation: Presentation; presenter?: boolean };

/** Step value meaning "show all fragments" (used when going back a slide). */
const ALL = Number.MAX_SAFE_INTEGER;

const readHash = (count: number) => {
  const n = parseInt(location.hash.replace(/^#\/?/, ""), 10);
  return Number.isFinite(n) ? Math.min(Math.max(n - 1, 0), count - 1) : 0;
};

export function Deck({ slug, presentation, presenter = false }: Props) {
  const { slides, chrome: Chrome } = presentation;
  const count = slides.length;
  const scale = useScaleToFit();
  const [index, setIndex] = useState(() => readHash(count));
  const [step, setStep] = useState(0);
  const [fragCount, setFragCount] = useState(0);
  const [overview, setOverview] = useState(false);
  /** The slide picker popover (opened from the slide number in the chrome). */
  const [picker, setPicker] = useState(false);
  const slideRef = useRef<HTMLDivElement>(null);

  // Count fragments on the active slide and show the first `step` of them.
  useLayoutEffect(() => {
    const frags = slideRef.current?.querySelectorAll<HTMLElement>(".fragment") ?? [];
    setFragCount(frags.length);
    const shown = Math.min(step, frags.length);
    if (step === ALL) setStep(frags.length);
    frags.forEach((el, i) => el.classList.toggle("visible", i < shown));
  }, [index, step]);

  const go = useCallback(
    (i: number, s = 0) => {
      const next = Math.min(Math.max(i, 0), count - 1);
      setIndex(next);
      setStep(s);
      history.replaceState(null, "", `#/${next + 1}`);
    },
    [count],
  );

  // Mirror the position across every open copy of the deck.
  useSync(slug, index, step, (r) => go(r.slide, r.step));

  const forward = useCallback(() => {
    if (step < fragCount) setStep(step + 1);
    else if (index < count - 1) go(index + 1);
  }, [step, fragCount, index, count, go]);

  const back = useCallback(() => {
    if (step > 0) setStep(step - 1);
    else if (index > 0) go(index - 1, ALL);
  }, [step, index, go]);

  // Interactive slides: no click, swipe or key navigation, only the previous/next buttons in the chrome.
  const navOnly = useRef(false);
  navOnly.current = !!slides[index].nav;

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea, [contenteditable], [data-interactive]")) return;
      // Interactive slides move only with the on-screen previous/next buttons.
      const locked = navOnly.current;
      switch (e.key) {
        case "ArrowRight": case "ArrowDown": case " ": case "PageDown": case "Enter":
          if (locked) break;
          e.preventDefault(); forward(); break;
        case "ArrowLeft": case "ArrowUp": case "PageUp": case "Backspace":
          if (locked) break;
          e.preventDefault(); back(); break;
        case "Home": go(0); break;
        case "End": go(count - 1, ALL); break;
        case "o": case "O": case "Escape":
          setPicker(false);
          setOverview((v) => (e.key === "Escape" ? false : !v)); break;
        case "p": case "P":
          if (!presenter) window.open(`${location.pathname}?presenter${location.hash}`, `presenter-${slug}`, "width=1280,height=800");
          break;
        case "f": case "F":
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forward, back, go, count, presenter, slug]);

  // Back/forward buttons or manually edited hash
  useEffect(() => {
    const onHash = () => go(readHash(count));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [go, count]);

  // Touch swipe
  useEffect(() => {
    let x0: number | null = null;
    const start = (e: TouchEvent) => { x0 = navOnly.current || (e.target as Element).closest?.("[data-interactive]") ? null : e.touches[0].clientX; };
    const end = (e: TouchEvent) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) (dx < 0 ? forward : back)();
      x0 = null;
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [forward, back]);

  const onClick = (e: React.MouseEvent) => {
    if (slides[index].nav) return;
    if ((e.target as Element).closest("a, button, input, [data-interactive]")) return;
    if (e.clientX > window.innerWidth / 3) forward();
    else back();
  };

  if (overview) {
    return (
      <div className="overview">
        <a className="overview-home" href={`${import.meta.env.BASE_URL}w/qiskit2026`}>← Back to the lab</a>
        {slides.map((S, i) => (
          <button
            key={i}
            className={`overview-item${i === index ? " current" : ""}`}
            onClick={() => { go(i); setOverview(false); }}
          >
            <div className="overview-canvas">
              <S />
              {Chrome && <Chrome index={i} count={count} />}
            </div>
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
    );
  }

  const Active = slides[index];
  if (presenter) {
    return (
      <PresenterView
        slides={slides} chrome={Chrome} index={index} step={Math.min(step, fragCount)} fragCount={fragCount}
        slideRef={slideRef} forward={forward} back={back}
      />
    );
  }
  return (
    <div className="stage" onClick={onClick}>
      <div
        className="canvas"
        ref={slideRef}
        style={{
          width: SLIDE_W,
          height: SLIDE_H,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <div className="slide-enter" key={index}>
          <StepContext.Provider value={Math.min(step, fragCount)}><Active /></StepContext.Provider>
        </div>
        {picker && (
          <div className="picker-backdrop" data-interactive onClick={(e) => { e.stopPropagation(); setPicker(false); }}>
            <div className="picker" role="dialog" aria-label="Jump to a slide" onClick={(e) => e.stopPropagation()}>
              {slides.map((S, i) => (
                <button key={i} className={`picker-item${i === index ? " current" : ""}`} onClick={() => { go(i); setPicker(false); }}>
                  <div className="picker-canvas" aria-hidden><S />{Chrome && <Chrome index={i} count={count} />}</div>
                  <span>{i + 1}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {Chrome && <Chrome index={index} count={count} onPick={() => setPicker((v) => !v)}
          nav={slides[index].nav ? { prev: back, next: forward, atStart: index === 0 && step === 0, atEnd: index === count - 1 && step >= fragCount } : undefined} />}
      </div>
      <div className="progress" style={{ width: `${((index + 1) / count) * 100}%` }} />
      <div className="counter">{index + 1} / {count}</div>
    </div>
  );
}
