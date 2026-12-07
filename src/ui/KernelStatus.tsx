import { useKernel } from "../kernel/kernel";

/** A small pill: Python loading progress, then "Qiskit ready". */
export function KernelStatus({ compact = false }: { compact?: boolean }) {
  const k = useKernel();
  if (k.status === "ready") return <span className="kpill ready" title={`Loaded in ${(k.ms / 1000).toFixed(1)} s`}><i />Qiskit {k.qiskit} ready</span>;
  if (k.status === "failed") return <span className="kpill failed" title={k.error}><i />Python didn't load. Reload the page.</span>;
  return (
    <span className="kpill loading" role="status">
      <i />{compact ? "Loading Python…" : `${k.stage}…`}
      <span className="kbar"><span style={{ width: `${Math.round(k.progress * 100)}%` }} /></span>
    </span>
  );
}
