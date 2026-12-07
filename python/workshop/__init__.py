"""Helpers loaded into every workshop kernel (Pyodide).

`run_cell` executes student code like a notebook cell; `results` turns a circuit into the
numbers the lab UI shows (exact distribution + sampled counts); `phase_box` builds the
activities' black boxes.
"""
from __future__ import annotations

import ast
import base64
import io
import json
import sys
import traceback

__all__ = ["run_cell", "results", "phase_box", "namespace"]

_namespaces: dict[str, dict] = {}
_figures: list[str] = []


def namespace(name: str = "main") -> dict:
    """One namespace per activity, like a separate notebook."""
    if name not in _namespaces:
        ns = {"__name__": "__main__"}
        exec("from qiskit import QuantumCircuit\nfrom math import pi", ns)
        _namespaces[name] = ns
    return _namespaces[name]


def reset(name: str) -> None:
    _namespaces.pop(name, None)


def _capture_show():
    """plt.show() → PNG data for the UI (no display in a worker)."""
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return
    if getattr(plt.show, "_workshop", False):
        return

    def show(*_a, **_k):
        for num in plt.get_fignums():
            fig = plt.figure(num)
            _figures.append(_fig_png(fig))
        plt.close("all")

    show._workshop = True
    plt.show = show


def _fig_png(fig) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", bbox_inches="tight", dpi=110)
    return base64.b64encode(buf.getvalue()).decode()


def _rich(value):
    """How to display a cell's last value: a figure, a circuit drawing, or its repr."""
    try:
        from matplotlib.figure import Figure
        if isinstance(value, Figure):
            import matplotlib.pyplot as plt
            png = _fig_png(value)
            plt.close(value)
            return {"type": "png", "data": png}
    except ImportError:
        pass
    try:
        from qiskit import QuantumCircuit
        from qiskit.circuit import InstructionSet
        if isinstance(value, InstructionSet):
            return None
        if isinstance(value, QuantumCircuit):
            return {"type": "text", "data": str(value.draw("text", fold=-1))}
    except ImportError:
        pass
    return {"type": "text", "data": repr(value)}


def _friendly(exc: BaseException) -> str:
    """A one-line hint for errors beginners hit most."""
    name = type(exc).__name__
    msg = str(exc)
    if name == "NameError":
        return f"{msg}. Check the spelling, and that the cell defining it has run."
    if name == "SyntaxError":
        return "Python couldn't read this line. Look for a missing bracket, comma or quote."
    if name == "IndentationError":
        return "The spaces at the start of a line don't line up."
    if "index" in msg.lower() and "out of range" in msg.lower():
        return "You used a qubit or bit number that the circuit doesn't have."
    return ""


def run_cell(code: str, ns_name: str = "main") -> str:
    """Runs code like a notebook cell. Returns JSON: {ok, value, figures, error}."""
    ns = namespace(ns_name)
    _figures.clear()
    _capture_show()
    out = {"ok": True, "value": None, "figures": [], "error": None, "stdout": ""}
    stdout, sys.stdout, sys.stderr = io.StringIO(), io.StringIO(), io.StringIO()
    real = sys.__stdout__, sys.__stderr__
    sys.stdout = sys.stderr = stdout
    try:
        tree = ast.parse(code, "<cell>", "exec")
        last = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last = ast.Expression(tree.body.pop().value)
        exec(compile(tree, "<cell>", "exec"), ns)
        if last is not None:
            value = eval(compile(last, "<cell>", "eval"), ns)
            if value is not None:
                out["value"] = _rich(value)
        _capture_show()
        try:
            import matplotlib.pyplot as plt
            for num in plt.get_fignums():
                _figures.append(_fig_png(plt.figure(num)))
            plt.close("all")
        except ImportError:
            pass
    except BaseException as exc:  # noqa: BLE001 - report everything to the student
        out["ok"] = False
        tb = traceback.TracebackException.from_exception(exc)
        # Keep only frames from the student's cell.
        tb.stack = traceback.StackSummary.from_list([f for f in tb.stack if f.filename == "<cell>"])
        line = None
        if isinstance(exc, SyntaxError):
            line = exc.lineno
        elif tb.stack:
            line = tb.stack[-1].lineno
        out["error"] = {
            "name": type(exc).__name__,
            "message": str(exc),
            "line": line,
            "hint": _friendly(exc),
            "traceback": "".join(tb.format()),
        }
    finally:
        sys.stdout, sys.stderr = real
    out["stdout"] = stdout.getvalue()[-20000:]
    out["figures"] = list(_figures)
    return json.dumps(out)


def results(name: str = "qc", ns_name: str = "main", shots: int = 1000) -> str:
    """Exact outcome distribution (from the statevector) and sampled counts for circuit `name`.

    Mirrors the lab UI's preview: the `meas` register after measure_all(), else `c`, else (no
    measurements) every qubit.
    """
    from qiskit import QuantumCircuit
    from qiskit.primitives import StatevectorSampler
    from qiskit.quantum_info import Statevector

    ns = namespace(ns_name)
    qc = ns.get(name)
    if not isinstance(qc, QuantumCircuit):
        return json.dumps({"ok": False, "error": f"No circuit called `{name}` yet. Did the code run to the end?"})
    measured = any(inst.operation.name == "measure" for inst in qc.data)
    sv = Statevector(qc.remove_final_measurements(inplace=False))
    amps = [[float(a.real), float(a.imag)] for a in sv.data] if qc.num_qubits <= 6 else None
    if not measured:
        dist = {k: float(v) for k, v in sv.probabilities_dict().items() if v > 1e-12}
        return json.dumps({"ok": True, "register": "", "dist": dist, "counts": None, "amps": amps})

    regs = {r.name: r for r in qc.cregs}
    reg = "meas" if "meas" in regs else qc.cregs[0].name
    # Exact distribution: which qubit each bit of `reg` measures (final measurements).
    bit_of = {}
    for inst in qc.data:
        if inst.operation.name == "measure":
            q = qc.find_bit(inst.qubits[0]).index
            loc = qc.find_bit(inst.clbits[0])
            for r, k in loc.registers:
                if r.name == reg:
                    bit_of[k] = q
    width = regs[reg].size
    dist: dict[str, float] = {}
    for idx, p in enumerate(sv.probabilities()):
        if p < 1e-12:
            continue
        key = "".join(str((idx >> bit_of[k]) & 1) if k in bit_of else "0" for k in reversed(range(width)))
        dist[key] = dist.get(key, 0.0) + float(p)
    dist = {k: round(v, 10) for k, v in dist.items()}

    pub = StatevectorSampler().run([qc], shots=shots).result()[0]
    counts = getattr(pub.data, reg).get_counts()
    return json.dumps({"ok": True, "register": reg, "dist": dist, "counts": counts, "amps": amps})


def phase_box(label: str, phase: list[int], ns_name: str = "main", var: str | None = None):
    """A black box that flips the sign of basis states x with phase[x] == 1."""
    from qiskit.circuit.library import DiagonalGate

    gate = DiagonalGate([-1 if p else 1 for p in phase])
    gate.label = label
    gate.name = label.lower().replace(" ", "_")
    if var:
        namespace(ns_name)[var] = gate
    return gate
