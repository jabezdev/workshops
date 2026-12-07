/** Builds .ipynb files in the browser, so people can continue in Jupyter or Google Colab. */
import { load } from "../../lab/storage";
import { FOLLOW, LEVELS } from "./levels";

type Cell = { kind: "md" | "code"; text: string };

const lines = (t: string) => t.split("\n").map((l, i, a) => (i < a.length - 1 ? l + "\n" : l));

export function ipynb(cells: Cell[]): string {
  return JSON.stringify({
    nbformat: 4,
    nbformat_minor: 5,
    metadata: { kernelspec: { name: "python3", display_name: "Python 3", language: "python" }, language_info: { name: "python" } },
    cells: cells.map((c, i) => c.kind === "md"
      ? { cell_type: "markdown", id: `c${i}`, metadata: {}, source: lines(c.text) }
      : { cell_type: "code", id: `c${i}`, metadata: {}, execution_count: null, outputs: [], source: lines(c.text) }),
  }, null, 1);
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-ipynb+json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const HARDWARE_CODE = `from qiskit import QuantumCircuit
from qiskit.transpiler import generate_preset_pass_manager
from qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2 as Sampler

# One time only: paste your API key and instance (CRN) from quantum.cloud.ibm.com
# QiskitRuntimeService.save_account(token="YOUR_API_KEY", instance="YOUR_CRN", set_as_default=True)

service = QiskitRuntimeService()
backend = service.least_busy(operational=True, simulator=False)
print("Running on", backend.name)

# The same Bell circuit as in the lab
qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)
qc.measure_all()

# Rewrite the circuit for this chip's gates and wiring
pm = generate_preset_pass_manager(backend=backend, optimization_level=1)
isa_circuit = pm.run(qc)

sampler = Sampler(mode=backend)
job = sampler.run([isa_circuit], shots=1000)
print("Job id:", job.job_id())   # it may wait in a queue

counts = job.result()[0].data.meas.get_counts()
print(counts)   # mostly 00 and 11, plus a few 01/10 from noise`;

export function downloadHardwareNotebook() {
  download("qiskit-real-hardware.ipynb", ipynb([
    { kind: "md", text: "# Run your circuit on a real quantum computer\n\n1. Make a free account at https://quantum.cloud.ibm.com\n2. Copy your API key and instance (CRN) from the dashboard\n3. Run the cells below (in Google Colab or Jupyter)" },
    { kind: "code", text: "%pip install -q qiskit qiskit-ibm-runtime" },
    { kind: "code", text: HARDWARE_CODE },
  ]));
}

export function downloadLabNotebook() {
  const cells: Cell[] = [
    { kind: "md", text: "# Quantum Programming lab (qiskit2026)\n\nYour code from the workshop. Run the first cell once to install Qiskit." },
    { kind: "code", text: "%pip install -q qiskit matplotlib pylatexenc" },
  ];
  for (const f of FOLLOW) {
    cells.push({ kind: "md", text: `## ${f.title}` }, { kind: "code", text: load<string>(`code:${f.id}`) ?? f.starter });
  }
  for (const l of LEVELS) {
    if (l.boxes) continue; // black boxes only exist in the browser lab
    const code = load<string>(`code:${l.id}`) ?? l.starter;
    cells.push(
      { kind: "md", text: `## ${l.bonus ? "Bonus: " : l.challenge ? "Challenge: " : ""}${l.title}` },
      { kind: "code", text: `${code.trimEnd()}\n\nfrom qiskit.primitives import StatevectorSampler\nfrom qiskit.visualization import plot_histogram\ncounts = StatevectorSampler().run([qc], shots=1000).result()[0].data.meas.get_counts()\nplot_histogram(counts)` },
    );
  }
  download("qiskit2026-lab.ipynb", ipynb(cells));
}
