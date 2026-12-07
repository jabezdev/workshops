import { useEffect, useRef } from "react";

type Pos = { slide: number; step: number; from: string };

/**
 * Keeps every open window of the deck (projector + presenter view) at the same position.
 * Same browser only (BroadcastChannel): enough for "slides on the projector, notes on the laptop".
 */
export function useSync(room: string, slide: number, step: number, apply: (p: { slide: number; step: number }) => void) {
  const id = useRef(Math.random().toString(36).slice(2));
  const ch = useRef<BroadcastChannel | null>(null);
  const applying = useRef(false);
  const cb = useRef(apply);
  cb.current = apply;

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(`deck:${room}`);
    c.onmessage = (e: MessageEvent<Pos>) => {
      if (e.data.from === id.current) return;
      applying.current = true;
      cb.current(e.data);
    };
    ch.current = c;
    return () => c.close();
  }, [room]);

  useEffect(() => {
    if (applying.current) { applying.current = false; return; }
    ch.current?.postMessage({ slide, step, from: id.current } satisfies Pos);
  }, [slide, step]);
}
