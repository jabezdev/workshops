/** Outcome histogram: one bar per bitstring, optional dashed "target" outlines behind. */
export function Bars({ dist, counts, target, nbits, title, grow, measured, blind }: {
  /** Probabilities (0–1). Used when `counts` is absent. */
  dist?: Record<string, number>;
  counts?: Record<string, number> | null;
  target?: Record<string, number>;
  nbits: number;
  title?: string;
  /** Bars grow up from zero, one after another (new results). */
  grow?: boolean;
  /** Classical results (after measurement): drawn black. Otherwise the statevector's probabilities: purple. */
  measured?: boolean;
  /** Nothing to show yet, only the target: label each bar with its target value. */
  blind?: boolean;
}) {
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 1;
  const val = (k: string) => (counts ? (counts[k] ?? 0) / total : dist?.[k] ?? 0);
  let keys: string[];
  if (nbits <= 3) keys = Array.from({ length: 1 << nbits }, (_, i) => i.toString(2).padStart(nbits, "0"));
  else keys = [...new Set([...Object.keys(counts ?? dist ?? {}), ...Object.keys(target ?? {})])].filter((k) => val(k) > 0.0005 || (target?.[k] ?? 0) > 0).sort();
  if (keys.length > 24) keys = keys.sort((a, b) => val(b) - val(a)).slice(0, 24).sort();
  return (
    <figure className={`bars${grow ? " grow" : ""}${measured ? " measured" : " state"}${blind ? " blind" : ""}`} aria-label={title}>
      <div className="bars-plot" style={{ gridTemplateColumns: `repeat(${keys.length}, minmax(28px, 1fr))` }}>
        {keys.map((k, i) => {
          const v = val(k), tv = target?.[k] ?? 0;
          return (
            <div key={k} className={`bar${v < 0.0005 && !(blind && tv > 0) ? " zero" : ""}`} style={{ ["--i" as string]: i }}>
              <div className="bar-track">
                {target && tv > 0 && <span className="bar-target" style={{ height: `${tv * 100}%` }} />}
                <span className="bar-fill" style={{ height: `${Math.max(v * 100, v > 0 ? 1.5 : 0)}%` }} />
                <span className="bar-v" style={{ bottom: `${Math.max(v, tv) * 100}%` }}>{counts ? (counts[k] ?? 0) : blind && !tv ? "" : `${Math.round((blind ? tv : v) * 100)}%`}</span>
              </div>
              <span className="bar-k">{k}</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
