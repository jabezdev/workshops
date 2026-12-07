"""The textbook algorithms intro and intermediate workshops build by hand.

Each test builds the circuit the way a student would and checks the answer by sampling,
so it exercises circuit building, transpilation and the primitives together.
"""

import math

import numpy as np
import pytest
from helpers import counts_close

from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate, UnitaryGate, grover_operator
from qiskit.primitives import StatevectorSampler
from qiskit.providers.basic_provider import BasicSimulator
from qiskit.quantum_info import Statevector, partial_trace, random_statevector, state_fidelity

SHOTS = 2000


def sample(qc, shots=SHOTS, seed=1):
    pub = StatevectorSampler(seed=seed).run([qc], shots=shots).result()[0]
    # first classical register, whatever it's called
    return getattr(pub.data, qc.cregs[0].name).get_counts()


def test_superposition_coin():
    qc = QuantumCircuit(1)
    qc.h(0)
    qc.measure_all()
    counts_close(sample(qc), {"0": 0.5, "1": 0.5}, SHOTS)


@pytest.mark.parametrize("n", [3, 5, 8])
def test_ghz(n):
    qc = QuantumCircuit(n)
    qc.h(0)
    for i in range(n - 1):
        qc.cx(i, i + 1)
    qc.measure_all()
    counts_close(sample(qc), {"0" * n: 0.5, "1" * n: 0.5}, SHOTS)


@pytest.mark.parametrize("bits", ["00", "01", "10", "11"])
def test_superdense_coding(bits):
    qc = QuantumCircuit(2)
    qc.h(0)
    qc.cx(0, 1)
    if bits[1] == "1":
        qc.x(0)
    if bits[0] == "1":
        qc.z(0)
    qc.cx(0, 1)
    qc.h(0)
    qc.measure_all()
    assert sample(qc) == {bits[::-1]: SHOTS}  # little-endian: q0 is the rightmost bit


def test_teleportation_deferred_measurement():
    psi = random_statevector(2, seed=21)
    qc = QuantumCircuit(3)
    qc.prepare_state(psi, 0)
    qc.h(1)
    qc.cx(1, 2)
    qc.cx(0, 1)
    qc.h(0)
    qc.cx(1, 2)  # corrections as controlled gates (deferred measurement)
    qc.cz(0, 2)
    received = partial_trace(Statevector(qc), [0, 1])
    assert state_fidelity(received, psi) == pytest.approx(1.0)


@pytest.mark.parametrize("kind", ["constant0", "constant1", "balanced"])
def test_deutsch_jozsa(kind):
    n = 3
    qc = QuantumCircuit(n + 1, n)
    qc.x(n)
    qc.h(range(n + 1))
    if kind == "constant1":
        qc.x(n)
    elif kind == "balanced":
        for i in range(n):
            qc.cx(i, n)
    qc.h(range(n))
    qc.measure(range(n), range(n))
    counts = sample(qc)
    if kind.startswith("constant"):
        assert counts == {"000": SHOTS}
    else:
        assert "000" not in counts


@pytest.mark.parametrize("secret", ["101", "1101"])
def test_bernstein_vazirani(secret):
    n = len(secret)
    qc = QuantumCircuit(n + 1, n)
    qc.x(n)
    qc.h(range(n + 1))
    for i, bit in enumerate(reversed(secret)):
        if bit == "1":
            qc.cx(i, n)
    qc.h(range(n))
    qc.measure(range(n), range(n))
    assert sample(qc) == {secret: SHOTS}


def test_simon_outputs_orthogonal_to_secret():
    s = "11"
    n = 2
    qc = QuantumCircuit(2 * n, n)
    qc.h(range(n))
    qc.cx(0, 2)
    qc.cx(1, 3)
    qc.cx(0, 2)  # f(x) = f(x ⊕ 11)
    qc.cx(0, 3)
    qc.h(range(n))
    qc.measure(range(n), range(n))
    for y in sample(qc):
        dot = sum(int(a) * int(b) for a, b in zip(y, s)) % 2
        assert dot == 0


@pytest.mark.parametrize("marked", ["101", "011"])
def test_grover_3_qubits(marked):
    n = 3
    oracle = QuantumCircuit(n)
    zeros = [i for i, b in enumerate(reversed(marked)) if b == "0"]
    if zeros:
        oracle.x(zeros)
    oracle.h(n - 1)
    oracle.mcx(list(range(n - 1)), n - 1)
    oracle.h(n - 1)
    if zeros:
        oracle.x(zeros)
    G = grover_operator(oracle)
    iterations = math.floor(math.pi / 4 * math.sqrt(2**n))
    qc = QuantumCircuit(n)
    qc.h(range(n))
    for _ in range(iterations):
        qc.compose(G, inplace=True)
    qc.measure_all()
    counts = sample(qc)
    assert max(counts, key=counts.get) == marked
    assert counts[marked] / SHOTS > 0.9


def test_quantum_phase_estimation():
    # U = P(2π·φ) with φ = 1/8 → 3 counting qubits read "001"
    phi = 1 / 8
    t = 3
    qc = QuantumCircuit(t + 1, t)
    qc.x(t)
    qc.h(range(t))
    for k in range(t):
        qc.cp(2 * math.pi * phi * 2**k, k, t)
    qc.append(QFTGate(t).inverse(), range(t))
    qc.measure(range(t), range(t))
    counts = sample(qc)
    assert counts == {"001": SHOTS}


def test_qft_on_basis_state_gives_uniform_magnitudes():
    qc = QuantumCircuit(3)
    qc.x(0)
    qc.append(QFTGate(3), range(3))
    probs = Statevector(qc).probabilities()
    assert np.allclose(probs, 1 / 8)


def test_algorithms_run_on_basic_simulator_too():
    # same BV circuit via the "backend.run" workflow some courses still teach
    qc = QuantumCircuit(4, 3)
    qc.x(3)
    qc.h(range(4))
    qc.cx(0, 3)
    qc.cx(2, 3)
    qc.h(range(3))
    qc.measure(range(3), range(3))
    backend = BasicSimulator()
    counts = backend.run(transpile(qc, backend), shots=500).result().get_counts()
    assert counts == {"101": 500}


def test_mid_circuit_measurement_and_reset():
    q, c = QuantumRegister(1), ClassicalRegister(2, "c")
    qc = QuantumCircuit(q, c)
    qc.x(0)
    qc.measure(0, 0)
    qc.reset(0)
    qc.measure(0, 1)
    # StatevectorSampler refuses mid-circuit measurements; BasicSimulator handles them.
    # (Dynamic circuits with if_test need Aer, which isn't available in the browser.)
    with pytest.raises(Exception, match="mid-circuit"):
        sample(qc)
    backend = BasicSimulator()
    assert backend.run(qc, shots=100).result().get_counts() == {"01": 100}


def test_custom_unitary_oracle():
    # students sometimes build oracles straight from a matrix
    U = np.diag([1, 1, 1, -1])
    qc = QuantumCircuit(2)
    qc.h([0, 1])
    qc.append(UnitaryGate(U, label="oracle"), [0, 1])
    sv = Statevector(qc)
    assert sv.data[3] == pytest.approx(-0.5)
