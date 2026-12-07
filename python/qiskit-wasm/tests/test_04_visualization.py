"""Visualizations students expect to see in a notebook: circuit drawings, histograms,
Bloch spheres and state plots. Each figure is rendered to a real PNG, the same path the
browser kernel uses to show matplotlib output.
"""

import pytest

from qiskit import QuantumCircuit
from qiskit.primitives import StatevectorSampler
from qiskit.providers.fake_provider import GenericBackendV2
from qiskit.quantum_info import DensityMatrix, Statevector
from qiskit.visualization import (
    array_to_latex,
    circuit_drawer,
    plot_bloch_multivector,
    plot_bloch_vector,
    plot_circuit_layout,
    plot_coupling_map,
    plot_distribution,
    plot_gate_map,
    plot_histogram,
    plot_state_city,
    plot_state_hinton,
    plot_state_paulivec,
    plot_state_qsphere,
)


def bell(measure=False):
    qc = QuantumCircuit(2)
    qc.h(0)
    qc.cx(0, 1)
    if measure:
        qc.measure_all()
    return qc


def test_text_drawing():
    text = str(bell(measure=True).draw("text"))
    assert "H" in text and "┤" in text


def test_text_drawing_folds_long_circuits():
    qc = QuantumCircuit(2)
    for _ in range(60):
        qc.h(0)
        qc.cx(0, 1)
    text = str(qc.draw("text", fold=80))
    assert max(len(line) for line in text.splitlines()) <= 80


def test_mpl_drawing(png):
    fig = bell(measure=True).draw("mpl")
    png(fig)


@pytest.mark.parametrize("style", ["iqp", "clifford", "bw", "textbook"])
def test_mpl_styles(png, style):
    png(bell().draw("mpl", style=style))


def test_latex_source():
    src = circuit_drawer(bell(), output="latex_source")
    assert "\\documentclass" in src


def test_histogram_and_distribution(png):
    counts = StatevectorSampler(seed=1).run([bell(measure=True)], shots=500).result()[0].data.meas.get_counts()
    png(plot_histogram(counts))
    png(plot_histogram([counts, {"00": 250, "11": 250}], legend=["run", "ideal"]))
    png(plot_distribution(counts))


def test_bloch(png):
    png(plot_bloch_vector([0, 1, 0]))
    png(plot_bloch_multivector(Statevector(bell())))
    qc = QuantumCircuit(1)
    qc.h(0)
    png(Statevector(qc).draw("bloch"))


@pytest.mark.parametrize("plot", [plot_state_city, plot_state_hinton, plot_state_paulivec])
def test_state_plots(png, plot):
    png(plot(DensityMatrix(bell())))


def test_qsphere(png):
    png(plot_state_qsphere(Statevector(bell())))


def test_statevector_draw_outputs(png):
    sv = Statevector(bell())
    assert "Statevector" in repr(sv.draw("repr"))
    png(sv.draw("city"))
    png(sv.draw("hinton"))


def test_array_to_latex():
    src = array_to_latex(Statevector(bell()).data, source=True)
    assert "frac" in src or "sqrt" in src or "0.7" in src


COORDS_5 = [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]]


def test_gate_maps(png):
    """Known browser limitation: plot_gate_map / plot_coupling_map / plot_circuit_layout always
    render through the Graphviz *binary* (rustworkx.graphviz_draw), which Pyodide can't run,
    even with explicit coordinates. Workshops get our own matplotlib drawer instead (Phase 2)."""
    from qiskit import transpile
    from qiskit.exceptions import MissingOptionalLibraryError

    from helpers import IS_PYODIDE

    backend = GenericBackendV2(num_qubits=5, seed=3)
    tqc = transpile(bell(measure=True), backend, seed_transpiler=1)
    calls = [
        lambda: plot_gate_map(backend, qubit_coordinates=COORDS_5),
        lambda: plot_coupling_map(5, COORDS_5, [[0, 1], [1, 2], [1, 3], [3, 4]]),
        lambda: plot_circuit_layout(tqc, backend, qubit_coordinates=COORDS_5),
    ]
    for call in calls:
        if IS_PYODIDE:
            with pytest.raises(MissingOptionalLibraryError, match="Graphviz"):
                call()
        else:
            png(call())
