"""Shared setup for the in-browser Qiskit tests.

The same files run on Pyodide (node run-tests.mjs) and on CPython (./cpython-baseline.sh),
so a failure in only one of them points at the wasm build, not at the test.
"""

import io

import matplotlib

matplotlib.use("Agg")  # headless, the same backend the browser kernel uses

import pytest


@pytest.fixture
def png():
    """Render a matplotlib Figure to PNG bytes and check it's a real image."""

    def render(fig):
        import matplotlib.pyplot as plt

        buf = io.BytesIO()
        fig.savefig(buf, format="png")
        plt.close(fig)
        data = buf.getvalue()
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        assert len(data) > 1000
        return data

    return render

