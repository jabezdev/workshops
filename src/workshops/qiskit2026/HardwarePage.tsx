import { Link } from "../../router";
import { downloadHardwareNotebook, HARDWARE_CODE } from "./notebook";

export function HardwarePage() {
  return (
    <main className="page prose">
      <nav className="topbar">
        <Link to="/w/qiskit2026" className="back" aria-label="Back">←</Link>
        <span className="tb-title">Real hardware</span>
        <span />
      </nav>
      <h1>Run it on a real quantum computer</h1>
      <p className="lede">Today everything ran on a simulator in your browser. Real quantum computers are in the cloud, and some have a free tier. Only the last few lines change.</p>

      <ol className="steps">
        <li><b>Make a free account</b> at <a href="https://quantum.cloud.ibm.com" target="_blank" rel="noreferrer">IBM Quantum Platform</a>. The free (Open) plan gives you some minutes on real IBM quantum processors every month.</li>
        <li><b>Copy your API key</b> and instance from the dashboard.</li>
        <li><b>Open the notebook</b> in Google Colab or Jupyter, paste your key, and run.</li>
      </ol>
      <button className="btn primary" onClick={downloadHardwareNotebook}>Download the notebook (.ipynb)</button>
      <p className="muted small">In Colab: File → Upload notebook.</p>

      <h2>The code</h2>
      <pre className="codeblock">{HARDWARE_CODE}</pre>

      <h2>What will be different</h2>
      <ul>
        <li><b>A queue.</b> You share the machine, so your job may wait a few minutes.</li>
        <li><b>Transpiling.</b> The chip has only a few kinds of gates and limited wiring between qubits, so Qiskit rewrites your circuit first. It usually gets longer.</li>
        <li><b>Noise.</b> You'll see a few <code>01</code> and <code>10</code> results that the simulator never gave. That's why error correction is the big race in the field.</li>
      </ul>

      <h2>Other places to run</h2>
      <ul>
        <li><a href="https://aws.amazon.com/braket/" target="_blank" rel="noreferrer">Amazon Braket</a>: hardware from several companies (IonQ, Rigetti, IQM, QuEra and others).</li>
        <li><a href="https://azure.microsoft.com/products/quantum" target="_blank" rel="noreferrer">Azure Quantum</a>: Microsoft's cloud, with partner hardware.</li>
        <li><a href="https://www.qbraid.com" target="_blank" rel="noreferrer">qBraid</a>: one platform for many devices, with Qiskit support.</li>
      </ul>
    </main>
  );
}
