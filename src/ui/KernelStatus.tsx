import { useKernel } from "../kernel/kernel";

/** A small pill: Python loading progress, then "Qiskit ready". */
export function KernelStatus({ compact = false }: { compact?: boolean }) {
  const k = useKernel();
  if (k.status === "ready") return <span className="kpill ready" title={`Loaded in ${(k.ms / 1000).toFixed(1)} s`}><i /><span className="kp-t">{compact ? "Ready" : `Qiskit ${k.qiskit} ready`}</span></span>;
  if (k.status === "failed") return <span className="kpill failed" title={k.error}><i />Python didn't load. Reload the page.</span>;
  return (
    <span className="kpill loading" role="status">
      <i /><span className="kp-t">{compact ? "Loading…" : `${k.stage}…`}</span>
      <span className="kbar"><span style={{ width: `${Math.round(k.progress * 100)}%` }} /></span>
    </span>
  );
}
