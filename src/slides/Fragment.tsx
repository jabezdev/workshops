import { createContext, useContext, type ReactNode } from "react";

/** Content revealed one step at a time, in document order (one arrow-key press each). */
export function Fragment({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <div className={`fragment ${className}`.trim()}>{children}</div>;
}

/** Invisible fragments: steps for slides that animate in React (read the step with useStep). */
export function Steps({ n }: { n: number }) {
  return <>{Array.from({ length: n }, (_, i) => <span key={i} className="fragment step-marker" aria-hidden />)}</>;
}

/** How many fragments of the current slide are revealed (all of them in previews). */
export const StepContext = createContext<number>(Number.MAX_SAFE_INTEGER);
export const useStep = () => useContext(StepContext);
