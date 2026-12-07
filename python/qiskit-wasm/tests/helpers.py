"""Assertion helpers shared by the tests."""


def counts_close(counts, expected, shots, tol=0.06):
    """Sampled counts match expected probabilities within `tol` (absolute)."""
    keys = set(counts) | set(expected)
    for k in keys:
        got = counts.get(k, 0) / shots
        want = expected.get(k, 0.0)
        assert abs(got - want) <= tol, f"{k}: got {got:.3f}, want {want:.3f} ({counts})"

import sys

IS_PYODIDE = sys.platform == "emscripten"
