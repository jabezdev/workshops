#!/usr/bin/env bash
# Runs the same tests on regular CPython with the same Qiskit version from PyPI.
# A test failing here too is a test bug (or an upstream issue), not a wasm problem.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/versions.env"
VENV="$HERE/../../.toolchain/cpython-baseline"
if [ ! -d "$VENV" ]; then uv venv -q -p 3.14 "$VENV"; fi
VIRTUAL_ENV="$VENV" uv pip install -q "qiskit==$QISKIT_VERSION" "rustworkx==0.18.1" matplotlib pillow sympy "pylatexenc==2.11" seaborn pytest
cd "$HERE/tests" && "$VENV/bin/python" -m pytest -p no:cacheprovider -q -rfEs "$@" .
