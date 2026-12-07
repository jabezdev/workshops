"""Intermediate Qiskit: transpilation, parameters, circuit library, richer quantum_info,
backend-style primitives, variational loops, and noise without Aer.

Mirrors what "Fundamentals of quantum algorithms", "Variational algorithm design" and
"Utility-scale"-style intermediate courses use, minus real hardware access.
"""

import math

import numpy as np
import pytest
from helpers import counts_close

from qiskit import QuantumCircuit, qasm2, qasm3, qpy, transpile
from qiskit.circuit import Parameter, ParameterVector
from qiskit.circuit.library import (
    HGate,
    MCXGate,
    PauliEvolutionGate,
    QFTGate,
    UnitaryGate,
    XGate,
    efficient_su2,
    grover_operator,
    n_local,
    qaoa_ansatz,
    real_amplitudes,
    zz_feature_map,
)
from qiskit.primitives import (
    BackendEstimatorV2,
    BackendSamplerV2,
    StatevectorEstimator,
    StatevectorSampler,
)
from qiskit.providers.basic_provider import BasicSimulator
from qiskit.providers.fake_provider import GenericBackendV2
from qiskit.quantum_info import (
    Clifford,
    DensityMatrix,
    Kraus,
    Operator,
    SparsePauliOp,
    Statevector,
    SuperOp,
    average_gate_fidelity,
    concurrence,
    entanglement_of_formation,
    entropy,
    partial_trace,
    process_fidelity,
    random_clifford,
    random_statevector,
    random_unitary,
    state_fidelity,
)
from qiskit.synthesis import OneQubitEulerDecomposer, TwoQubitBasisDecomposer
from qiskit.transpiler import CouplingMap, generate_preset_pass_manager

SHOTS = 4000


def ghz(n, measure=True):
    qc = QuantumCircuit(n)
    qc.h(0)
    for i in range(n - 1):
        qc.cx(i, i + 1)
    if measure:
        qc.measure_all()
    return qc


# ── transpilation ────────────────────────────────────────────────────────────


@pytest.mark.parametrize("level", [0, 1, 2, 3])
def test_transpile_levels_preserve_unitary(level):
    qc = QuantumCircuit(3)
    qc.h(0)
    qc.ccx(0, 1, 2)
    qc.swap(0, 2)
    qc.t(1)
    tqc = transpile(qc, basis_gates=["rz", "sx", "x", "cx"], optimization_level=level, seed_transpiler=1)
    assert set(tqc.count_ops()) <= {"rz", "sx", "x", "cx"}
    assert Operator.from_circuit(tqc).equiv(Operator(qc))


def test_transpile_with_coupling_map_inserts_routing():
    qc = QuantumCircuit(4)
    qc.cx(0, 3)
    qc.cx(1, 2)
    cmap = CouplingMap.from_line(4)
    tqc = transpile(qc, coupling_map=cmap, basis_gates=["cx", "rz", "sx", "x"], seed_transpiler=3)
    for inst in tqc.data:
        if inst.operation.num_qubits == 2:
            a, b = (tqc.find_bit(q).index for q in inst.qubits)
            assert cmap.graph.has_edge(a, b) or cmap.graph.has_edge(b, a)


def test_transpile_many_circuits():
    # parallel_map path: must not try to spawn processes in the browser
    circuits = [ghz(n) for n in range(2, 7)]
    out = transpile(circuits, basis_gates=["cx", "rz", "sx", "x"], optimization_level=2, seed_transpiler=0)
    assert len(out) == 5


def test_generic_backend_and_preset_pass_manager():
    backend = GenericBackendV2(num_qubits=5, seed=42)
    pm = generate_preset_pass_manager(optimization_level=2, backend=backend, seed_transpiler=7)
    isa = pm.run(ghz(4))
    assert isa.num_qubits == 5
    ops = set(isa.count_ops()) - {"measure", "barrier"}
    assert ops <= set(backend.operation_names)
    assert isa.layout is not None
    assert len(isa.layout.final_index_layout()) == 4


def test_coupling_map_helpers():
    assert CouplingMap.from_ring(5).size() >= 5
    assert CouplingMap.from_grid(2, 3).size() > 0
    heavy = CouplingMap.from_heavy_hex(3)
    assert heavy.is_connected()


def test_decompose_and_depth():
    qc = QuantumCircuit(3)
    qc.ccx(0, 1, 2)
    assert qc.decompose().count_ops().get("cx", 0) == 6


# ── parameters ───────────────────────────────────────────────────────────────


def test_parameters_assign_and_bind():
    theta = Parameter("θ")
    qc = QuantumCircuit(1)
    qc.ry(theta, 0)
    assert qc.parameters == {theta}
    bound = qc.assign_parameters({theta: math.pi})
    assert Statevector(bound).probabilities_dict(decimals=9) == pytest.approx({"1": 1.0})
    expr = QuantumCircuit(1)
    expr.rz(2 * theta + 1, 0)
    assert len(expr.parameters) == 1


def test_parameter_vector_sweep_with_estimator():
    params = ParameterVector("x", 2)
    qc = QuantumCircuit(2)
    qc.ry(params[0], 0)
    qc.ry(params[1], 1)
    values = np.array([[0, 0], [math.pi, 0], [math.pi, math.pi]])
    res = StatevectorEstimator().run([(qc, SparsePauliOp("ZZ"), values)]).result()[0]
    assert np.allclose(res.data.evs, [1, -1, 1], atol=1e-9)


def test_parameter_sweep_with_sampler():
    t = Parameter("t")
    qc = QuantumCircuit(1)
    qc.ry(t, 0)
    qc.measure_all()
    values = np.linspace(0, math.pi, 5).reshape(5, 1)
    res = StatevectorSampler(seed=5).run([(qc, values)], shots=200).result()[0]
    assert res.data.meas.shape == (5,)
    first = res.data.meas[0].get_counts()
    last = res.data.meas[4].get_counts()
    assert first == {"0": 200} and last == {"1": 200}


# ── circuit building ─────────────────────────────────────────────────────────


def test_to_gate_control_power_inverse():
    sub = QuantumCircuit(2, name="bell")
    sub.h(0)
    sub.cx(0, 1)
    g = sub.to_gate()
    qc = QuantumCircuit(3)
    qc.append(g.control(1), [0, 1, 2])
    qc.append(g.inverse(), [1, 2])
    assert qc.num_qubits == 3
    assert Operator(XGate().power(2)).equiv(Operator(np.eye(2)))
    assert HGate().control(2).num_qubits == 3


def test_mcx_gate_and_unitary_gate():
    assert MCXGate(3).num_qubits == 4
    U = random_unitary(4, seed=1)
    qc = QuantumCircuit(2)
    qc.append(UnitaryGate(U), [0, 1])
    tqc = transpile(qc, basis_gates=["cx", "u"], optimization_level=1)
    assert Operator(tqc).equiv(U)


def test_initialize_and_prepare_state():
    target = random_statevector(4, seed=2)
    qc = QuantumCircuit(2)
    qc.prepare_state(target, [0, 1])
    assert Statevector(qc).equiv(target)
    qc2 = QuantumCircuit(2)
    qc2.initialize(target, [0, 1])
    assert Statevector(qc2).equiv(target)
    tqc = transpile(qc2, basis_gates=["cx", "u", "reset"])
    assert state_fidelity(Statevector(tqc), target) > 0.99


def test_qasm2_roundtrip_and_qasm3_export():
    qc = ghz(3)
    text = qasm2.dumps(qc)
    assert "OPENQASM 2.0" in text
    again = qasm2.loads(text)
    assert again.count_ops()["cx"] == 2
    q3 = qasm3.dumps(qc)
    assert "OPENQASM 3" in q3


def test_qpy_roundtrip():
    import io

    t = Parameter("t")
    qc = QuantumCircuit(2)
    qc.rx(t, 0)
    qc.cx(0, 1)
    buf = io.BytesIO()
    qpy.dump(qc, buf)
    buf.seek(0)
    (loaded,) = qpy.load(buf)
    assert loaded == qc


def test_dynamic_circuit_construction():
    qc = QuantumCircuit(2, 2)
    qc.h(0)
    qc.measure(0, 0)
    with qc.if_test((qc.clbits[0], 1)):
        qc.x(1)
    qc.measure(1, 1)
    assert "if_else" in qc.count_ops()
    with pytest.raises(Exception):
        qc.c_if  # removed in 2.x: students reading 1.x tutorials hit this


# ── circuit library ──────────────────────────────────────────────────────────


def test_qft_gate_matches_dft():
    n = 3
    qc = QuantumCircuit(n)
    qc.append(QFTGate(n), range(n))
    U = Operator(qc).data
    N = 2**n
    w = np.exp(2j * np.pi / N)
    dft = np.array([[w ** (j * k) for k in range(N)] for j in range(N)]) / math.sqrt(N)
    assert np.allclose(U, dft) or Operator(U).equiv(Operator(dft))


def test_qft_and_inverse_are_identity():
    qc = QuantumCircuit(4)
    qc.append(QFTGate(4), range(4))
    qc.append(QFTGate(4).inverse(), range(4))
    assert Operator(qc).equiv(Operator(np.eye(16)))


def test_ansatz_functions():
    ra = real_amplitudes(3, reps=2)
    assert ra.num_parameters == 9
    su2 = efficient_su2(3, reps=1)
    assert su2.num_parameters == 12
    nl = n_local(3, ["ry"], "cz", reps=1)
    assert nl.num_parameters == 6
    fm = zz_feature_map(2, reps=1)
    assert fm.num_parameters == 2


def test_qaoa_ansatz_and_evolution_gate():
    H = SparsePauliOp.from_list([("ZZI", 1), ("IZZ", 1)])
    ansatz = qaoa_ansatz(H, reps=2)
    assert ansatz.num_parameters == 4
    evo = PauliEvolutionGate(H, time=0.5)
    qc = QuantumCircuit(3)
    qc.append(evo, range(3))
    assert transpile(qc, basis_gates=["cx", "rz", "sx", "x"]).count_ops()["cx"] > 0


def test_grover_operator_finds_marked_state():
    oracle = QuantumCircuit(2)
    oracle.cz(0, 1)  # marks |11>
    qc = QuantumCircuit(2)
    qc.h([0, 1])
    qc.compose(grover_operator(oracle), inplace=True)
    probs = Statevector(qc).probabilities_dict()
    assert probs["11"] == pytest.approx(1.0)


def test_phase_oracle():
    from qiskit.circuit.library import PhaseOracleGate

    oracle = PhaseOracleGate("a & b")
    qc = QuantumCircuit(2)
    qc.append(oracle, [0, 1])
    d = np.diag(Operator(qc).data)
    assert np.allclose(d, [1, 1, 1, -1])


# ── quantum_info deeper ──────────────────────────────────────────────────────


def test_density_matrix_and_partial_trace():
    rho = DensityMatrix(ghz(2, measure=False))
    reduced = partial_trace(rho, [1])
    assert np.allclose(reduced.data, np.eye(2) / 2)
    assert math.isclose(entropy(reduced), 1.0)
    assert math.isclose(entropy(rho), 0.0, abs_tol=1e-9)
    assert rho.is_valid()
    assert math.isclose(rho.purity().real, 1.0)


def test_entanglement_measures():
    bell = Statevector(ghz(2, measure=False))
    assert math.isclose(concurrence(bell), 1.0)
    assert math.isclose(entanglement_of_formation(bell), 1.0)
    prod = Statevector.from_label("00")
    assert math.isclose(concurrence(prod), 0.0, abs_tol=1e-9)


def test_fidelities():
    a = random_statevector(2, seed=4)
    assert math.isclose(state_fidelity(a, a), 1.0)
    U = random_unitary(2, seed=5)
    assert math.isclose(process_fidelity(U, U), 1.0)
    assert math.isclose(average_gate_fidelity(U, U), 1.0)


def test_clifford():
    qc = QuantumCircuit(2)
    qc.h(0)
    qc.cx(0, 1)
    cliff = Clifford(qc)
    assert Operator(cliff.to_circuit()).equiv(Operator(qc))
    assert random_clifford(3, seed=1).num_qubits == 3


def test_noise_without_aer_via_kraus():
    """Teaching noise with quantum_info channels, since Aer doesn't run in the browser."""
    p = 0.2
    I, X = np.eye(2), np.array([[0, 1], [1, 0]])
    bit_flip = Kraus([math.sqrt(1 - p) * I, math.sqrt(p) * X])
    rho = DensityMatrix.from_label("0").evolve(bit_flip)
    assert rho.probabilities_dict(decimals=9) == pytest.approx({"0": 0.8, "1": 0.2})
    assert SuperOp(bit_flip).is_cptp()

    def depolarizing(p):
        Y, Z = np.array([[0, -1j], [1j, 0]]), np.diag([1, -1])
        return Kraus([math.sqrt(1 - 3 * p / 4) * I] + [math.sqrt(p / 4) * P for P in (X, Y, Z)])

    noisy_bell = DensityMatrix(ghz(2, measure=False)).evolve(depolarizing(0.1), [0])
    assert noisy_bell.purity().real < 1.0


def test_synthesis_decomposers():
    U = random_unitary(2, seed=8)
    circ = OneQubitEulerDecomposer("U3")(U)
    assert Operator(circ).equiv(U)
    from qiskit.circuit.library import CXGate

    U4 = random_unitary(4, seed=9)
    circ2 = TwoQubitBasisDecomposer(CXGate())(U4)
    assert Operator(circ2).equiv(U4)
    assert circ2.count_ops().get("cx", 0) <= 3


# ── backend-style primitives ─────────────────────────────────────────────────


def test_backend_sampler_v2_on_basic_simulator():
    backend = BasicSimulator()
    sampler = BackendSamplerV2(backend=backend, options={"seed_simulator": 3})
    tqc = transpile(ghz(3), backend)
    counts = sampler.run([tqc], shots=SHOTS).result()[0].data.meas.get_counts()
    counts_close(counts, {"000": 0.5, "111": 0.5}, SHOTS)


def test_backend_estimator_v2_on_basic_simulator():
    backend = BasicSimulator()
    est = BackendEstimatorV2(backend=backend, options={"seed_simulator": 3, "default_precision": 0.01})
    qc = ghz(2, measure=False)
    tqc = transpile(qc, backend)
    obs = SparsePauliOp("ZZ").apply_layout(tqc.layout)
    ev = est.run([(tqc, obs)]).result()[0].data.evs
    assert abs(float(ev) - 1.0) < 0.05


def test_generic_backend_run_falls_back_without_aer():
    backend = GenericBackendV2(num_qubits=3, seed=1)
    tqc = transpile(ghz(3), backend, seed_transpiler=1)
    with pytest.warns(Warning) if not _has_aer() else _nullcontext():
        counts = backend.run(tqc, shots=1000, seed_simulator=1).result().get_counts()
    assert sum(counts.values()) == 1000


def _has_aer():
    try:
        import qiskit_aer  # noqa: F401

        return True
    except ImportError:
        return False


def _nullcontext():
    import contextlib

    return contextlib.nullcontext()


# ── a variational loop (VQE-style) ───────────────────────────────────────────


def test_vqe_style_minimize():
    from scipy.optimize import minimize

    H = SparsePauliOp.from_list([("ZZ", 1.0), ("XI", 0.5), ("IX", 0.5)])
    ansatz = real_amplitudes(2, reps=2)
    est = StatevectorEstimator()

    def cost(x):
        return float(est.run([(ansatz, H, x)]).result()[0].data.evs)

    x0 = np.full(ansatz.num_parameters, 0.1)
    res = minimize(cost, x0, method="COBYLA", options={"maxiter": 300})
    exact = np.linalg.eigvalsh(H.to_matrix()).min()
    assert res.fun == pytest.approx(exact, abs=0.05)
