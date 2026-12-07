import { Link } from "../../router";
import { CircuitLab, type Chip } from "../../lab/CircuitLab";
import { KernelStatus } from "../../ui/KernelStatus";

export const SANDBOX_CHIPS: Chip[] = ["h", "x", "y", "z", "s", "t", "cx", "cz", "swap", "measure"];
export const SANDBOX_STARTER = `from qiskit import QuantumCircuit

# Your playground. Change the number of qubits,
# add gates, break things, and run it.
qc = QuantumCircuit(3)
qc.h(0)
qc.cx(0, 1)
qc.cx(1, 2)
qc.measure_all()
`;

export function SandboxPage() {
  return (
    <main className="page level">
      <nav className="topbar">
        <Link to="/w/qiskit2026" className="back" aria-label="Back">←</Link>
        <span className="tb-title">Sandbox</span>
        <KernelStatus compact />
      </nav>
      <div className="level-cols">
        <aside className="level-info">
          <header className="level-head"><div><h1>Sandbox</h1></div></header>
          <p className="intro">No targets, no badges. Try anything: up to 12 qubits in the preview, and plain Python works too.</p>
          <ul className="ideas">
            <li>What does <b>H</b> on every qubit give you?</li>
            <li>Can you make <code>000</code> and <code>111</code> without any H gate? (No.)</li>
            <li>Put <b>X</b> before the H. What changes in the histogram? In the code, <code>print(Statevector(qc))</code> shows the hidden sign.</li>
            <li>Try <code>qc.ry(pi/3, 0)</code> for an unfair coin.</li>
          </ul>
        </aside>
        <div className="level-work">
          <CircuitLab spec={{ id: "sandbox", starter: SANDBOX_STARTER, chips: SANDBOX_CHIPS }} />
        </div>
      </div>
    </main>
  );
}
