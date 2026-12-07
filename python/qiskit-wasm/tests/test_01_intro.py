"""Introductory Qiskit: what a first workshop touches.

Covers circuits and registers, every common single/two/three-qubit gate, measurement,
Statevector, the V2 primitives (StatevectorSampler/Estimator), BasicSimulator, and
basic Operator / Pauli use. Visualizations live in test_04_visualization.py.
"""

import math

import numpy as np
import pytest
from helpers import counts_close

import qiskit
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.primitives import StatevectorEstimator, StatevectorSampler
from qiskit.providers.basic_provider import BasicProvider, BasicSimulator
from qiskit.quantum_info import Operator, Pauli, SparsePauliOp, Statevector

SHOTS = 4000


def test_version_is_2x():
    major = int(qiskit.__version__.split(".")[0])
    assert major == 2, qiskit.__version__


# ── circuits and registers ───────────────────────────────────────────────────


def test_circuit_basics():
    qc = QuantumCircuit(2, 2)
    qc.h(0)
    qc.cx(0, 1)
    qc.measure([0, 1], [0, 1])
    assert qc.num_qubits == 2 and qc.num_clbits == 2
    assert qc.count_ops() == {"h": 1, "cx": 1, "measure": 2}
    assert qc.depth() == 3
    assert qc.size() == 4
    assert qc.num_nonlocal_gates() == 1


def test_named_registers():
    q = QuantumRegister(3, "q")
    c = ClassicalRegister(3, "c")
    qc = QuantumCircuit(q, c, name="ghz")
    qc.h(q[0])
    qc.cx(q[0], q[1])
    qc.cx(q[1], q[2])
    qc.measure(q, c)
    assert qc.name == "ghz"
    assert [r.name for r in qc.qregs] == ["q"]
    assert [r.name for r in qc.cregs] == ["c"]


def test_measure_all_and_remove_final_measurements():
    qc = QuantumCircuit(3)
    qc.h(range(3))
    qc.measure_all()
    assert qc.cregs[0].name == "meas"
    bare = qc.remove_final_measurements(inplace=False)
    assert "measure" not in bare.count_ops()


def test_barrier_reset_id_global_phase():
    qc = QuantumCircuit(2)
    qc.x(0)
    qc.barrier()
    qc.reset(0)
    qc.id(1)
    qc.global_phase = math.pi / 2
    ops = qc.count_ops()
    assert ops["barrier"] == 1 and ops["reset"] == 1 and ops["id"] == 1


# ── gates ────────────────────────────────────────────────────────────────────

SINGLE_QUBIT = ["x", "y", "z", "h", "s", "sdg", "t", "tdg", "sx", "sxdg"]


@pytest.mark.parametrize("gate", SINGLE_QUBIT)
def test_single_qubit_gates_are_unitary(gate):
    qc = QuantumCircuit(1)
    getattr(qc, gate)(0)
    U = Operator(qc).data
    assert np.allclose(U.conj().T @ U, np.eye(2))


@pytest.mark.parametrize("gate", ["rx", "ry", "rz", "p"])
def test_rotation_gates(gate):
    qc = QuantumCircuit(1)
    getattr(qc, gate)(math.pi / 3, 0)
    U = Operator(qc).data
    assert np.allclose(U.conj().T @ U, np.eye(2))


def test_u_gate_matches_h():
    qc = QuantumCircuit(1)
    qc.u(math.pi / 2, 0, math.pi, 0)
    ref = QuantumCircuit(1)
    ref.h(0)
    assert Operator(qc).equiv(Operator(ref))


def test_identities_students_check():
    # HZH = X, HXH = Z, S·S = Z, T^4 = Z
    def op(*gates):
        qc = QuantumCircuit(1)
        for g in gates:
            getattr(qc, g)(0)
        return Operator(qc)

    assert op("h", "z", "h").equiv(op("x"))
    assert op("h", "x", "h").equiv(op("z"))
    assert op("s", "s").equiv(op("z"))
    assert op("t", "t", "t", "t").equiv(op("z"))


@pytest.mark.parametrize("gate", ["cx", "cy", "cz", "ch", "swap", "iswap", "dcx"])
def test_two_qubit_gates(gate):
    qc = QuantumCircuit(2)
    getattr(qc, gate)(0, 1)
    assert Operator(qc).dim == (4, 4)


@pytest.mark.parametrize("gate", ["crx", "cry", "crz", "cp", "rxx", "ryy", "rzz", "rzx"])
def test_parametric_two_qubit_gates(gate):
    qc = QuantumCircuit(2)
    getattr(qc, gate)(0.4, 0, 1)
    U = Operator(qc).data
    assert np.allclose(U.conj().T @ U, np.eye(4))


def test_three_qubit_gates():
    qc = QuantumCircuit(3)
    qc.x([0, 1])
    qc.ccx(0, 1, 2)  # Toffoli
    assert Statevector(qc).probabilities_dict(decimals=9) == {"111": 1.0}

    qc = QuantumCircuit(3)
    qc.x([0, 1])
    qc.cswap(0, 1, 2)  # Fredkin: swaps q1,q2 → 101
    assert Statevector(qc).probabilities_dict(decimals=9) == {"101": 1.0}


def test_mcx():
    qc = QuantumCircuit(4)
    qc.x([0, 1, 2])
    qc.mcx([0, 1, 2], 3)
    assert Statevector(qc).probabilities_dict(decimals=9) == {"1111": 1.0}


# ── statevector ──────────────────────────────────────────────────────────────


def test_statevector_bell():
    qc = QuantumCircuit(2)
    qc.h(0)
    qc.cx(0, 1)
    sv = Statevector(qc)
    assert np.allclose(sv.data, [1 / math.sqrt(2), 0, 0, 1 / math.sqrt(2)])
    probs = sv.probabilities_dict()
    assert probs.keys() == {"00", "11"}
    assert math.isclose(probs["00"], 0.5)


def test_statevector_little_endian():
    # A classic "gotcha" students meet: qubit 0 is the rightmost bit.
    qc = QuantumCircuit(3)
    qc.x(0)
    assert Statevector(qc).probabilities_dict(decimals=9) == {"001": 1.0}


def test_statevector_constructors():
    assert Statevector.from_label("01").equiv(Statevector([0, 1, 0, 0]))
    plus = Statevector.from_label("+")
    assert np.allclose(plus.data, [1 / math.sqrt(2)] * 2)
    assert Statevector.from_int(3, 4).probabilities_dict(decimals=9) == {"11": 1.0}
    qc = QuantumCircuit(1)
    qc.h(0)
    assert Statevector.from_instruction(qc).equiv(plus)


def test_statevector_evolve_inner_measure():
    sv = Statevector.from_label("0").evolve(Operator.from_label("H"))
    assert math.isclose(abs(sv.inner(Statevector.from_label("+"))), 1.0)
    outcome, post = sv.measure()
    assert outcome in ("0", "1")
    sv.seed(7)
    counts = sv.sample_counts(SHOTS)
    counts_close(dict(counts), {"0": 0.5, "1": 0.5}, SHOTS)


def test_statevector_expectation_value():
    sv = Statevector.from_label("+")
    assert math.isclose(sv.expectation_value(Pauli("X")).real, 1.0)
    assert math.isclose(sv.expectation_value(Pauli("Z")).real, 0.0, abs_tol=1e-12)


def test_statevector_text_and_latex_source():
    sv = Statevector.from_label("+0")
    assert "Statevector" in repr(sv)
    assert "0.7071" in str(sv.draw("text"))
    latex = sv.draw("latex_source")
    assert "frac" in latex or "sqrt" in latex


# ── sampler / estimator (V2 primitives) ──────────────────────────────────────


def bell(measure=True):
    qc = QuantumCircuit(2)
    qc.h(0)
    qc.cx(0, 1)
    if measure:
        qc.measure_all()
    return qc


def test_statevector_sampler_counts():
    sampler = StatevectorSampler(seed=42)
    result = sampler.run([bell()], shots=SHOTS).result()
    counts = result[0].data.meas.get_counts()
    assert sum(counts.values()) == SHOTS
    counts_close(counts, {"00": 0.5, "11": 0.5}, SHOTS)


def test_sampler_bitstrings_and_named_register():
    qc = QuantumCircuit(2, 2)
    qc.x(1)
    qc.measure([0, 1], [0, 1])
    res = StatevectorSampler(seed=1).run([qc], shots=50).result()[0]
    data = res.data.c  # register named "c" by default
    assert data.get_counts() == {"10": 50}
    assert set(data.get_bitstrings()) == {"10"}
    assert data.num_shots == 50
    assert data.array.shape == (50, 1)


def test_sampler_multiple_pubs():
    a, b = bell(), QuantumCircuit(1)
    b.x(0)
    b.measure_all()
    results = StatevectorSampler(seed=3).run([a, b], shots=100).result()
    assert len(results) == 2
    assert results[1].data.meas.get_counts() == {"1": 100}


def test_statevector_estimator():
    obs = [SparsePauliOp("ZZ"), SparsePauliOp("XX"), SparsePauliOp("IZ")]
    res = StatevectorEstimator().run([(bell(measure=False), obs)]).result()[0]
    assert np.allclose(res.data.evs, [1.0, 1.0, 0.0], atol=1e-9)
    assert res.data.stds.shape == (3,)


def test_sparse_pauli_op():
    H = SparsePauliOp.from_list([("ZZ", 1.0), ("XI", -0.5)])
    assert H.num_qubits == 2
    assert H.to_matrix().shape == (4, 4)
    assert len(H + H.simplify()) >= 2
    assert np.isclose(np.linalg.eigvalsh(H.to_matrix()).min(), -math.sqrt(1.25))


# ── BasicSimulator (the "backend.run" workflow) ──────────────────────────────


def test_basic_simulator_run():
    backend = BasicSimulator()
    tqc = transpile(bell(), backend)
    job = backend.run(tqc, shots=SHOTS, seed_simulator=11)
    counts = job.result().get_counts()
    counts_close(counts, {"00": 0.5, "11": 0.5}, SHOTS)


def test_basic_provider_lookup():
    backend = BasicProvider().get_backend("basic_simulator")
    assert backend.name == "basic_simulator"


# ── operators ────────────────────────────────────────────────────────────────


def test_operator_from_circuit_and_label():
    qc = QuantumCircuit(1)
    qc.x(0)
    assert Operator(qc).equiv(Operator.from_label("X"))
    assert Operator(qc).equiv(Pauli("X"))


def test_pauli_algebra():
    X, Y, Z = Pauli("X"), Pauli("Y"), Pauli("Z")
    assert (X.dot(Y)).equiv(Z)  # XY = iZ, equal up to phase
    assert not X.commutes(Z)
    assert X.commutes(X)


def test_circuit_compose_inverse_tensor():
    a = QuantumCircuit(1)
    a.h(0)
    a.s(0)
    ident = a.compose(a.inverse())
    assert Operator(ident).equiv(Operator(QuantumCircuit(1)))
    two = a.tensor(a)
    assert two.num_qubits == 2
