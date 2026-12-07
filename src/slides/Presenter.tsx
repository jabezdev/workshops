import { useEffect, useRef, useState, type RefObject } from "react";
import { SLIDE_H, SLIDE_W } from "./useScaleToFit";
import type { Presentation, SlideComponent } from "./types";
import { StepContext } from "./Fragment";

/** Scale that fits a 1920×1080 slide inside the element's box. */
function useBoxScale(ref: RefObject<HTMLElement | null>) {
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / SLIDE_W, el.clientHeight / SLIDE_H));
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();
    return () => observer.disconnect();
  }, [ref]);
  return scale;
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Speaker view: the current slide, the next one, this slide's notes and a timer.
 * It shares the deck's position through sync, so it can sit on a second screen (or
 * beside the shared window) and drive the audience view.
 */
export function PresenterView({ slides, chrome: Chrome, index, step, fragCount, slideRef, forward, back }: {
  slides: SlideComponent[]; chrome?: Presentation["chrome"]; index: number; step: number; fragCount: number;
  slideRef: RefObject<HTMLDivElement | null>; forward: () => void; back: () => void;
}) {
  const curBox = useRef<HTMLDivElement>(null);
  const nextBox = useRef<HTMLDivElement>(null);
  const curScale = useBoxScale(curBox);
  const nextScale = useBoxScale(nextBox);
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const Current = slides[index];
  const Next = slides[index + 1];
  const notes = Current.notes?.trim();

  return (
    <div className="presenter">
      <div className="pv-main">
        <div className="pv-box" ref={curBox}>
          <div
            className="canvas" ref={slideRef}
            style={{ width: SLIDE_W, height: SLIDE_H, transform: `translate(-50%, -50%) scale(${curScale})` }}
          >
            <StepContext.Provider value={step}><Current key={index} /></StepContext.Provider>
            {Chrome && <Chrome index={index} count={slides.length} />}
          </div>
        </div>
        <div className="pv-bar">
          <button onClick={back}>← Back</button>
          <span>Slide <b>{index + 1}</b> / {slides.length}{fragCount > 0 && <>, step {step} / {fragCount}</>}</span>
          <button onClick={forward}>Next →</button>
        </div>
      </div>
      <aside className="pv-side">
        <div className="pv-timer">
          <span>{clock(now - start)}</span>
          <button onClick={() => { setStart(Date.now()); setNow(Date.now()); }}>Reset</button>
        </div>
        <p className="pv-label">Next</p>
        <div className="pv-box pv-next" ref={nextBox}>
          {Next ? (
            <div className="canvas" style={{ width: SLIDE_W, height: SLIDE_H, transform: `translate(-50%, -50%) scale(${nextScale})` }}>
              <Next />
              {Chrome && <Chrome index={index + 1} count={slides.length} />}
            </div>
          ) : <p className="pv-end">End of deck</p>}
        </div>
        <p className="pv-label">Notes</p>
        <div className="pv-notes">
          {notes ? notes.split(/\n\s*\n/).map((para, i) => <p key={i}>{para}</p>) : <p className="pv-empty">No notes for this slide.</p>}
        </div>
      </aside>
    </div>
  );
}
