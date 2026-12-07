#!/usr/bin/env bash
# Layer 2: Qiskit's own unit tests (from the pinned sdist), on CPython and inside Pyodide.
# Writes JUnit XML to .toolchain/upstream-results/{cpython,pyodide}.xml; compare with
# `node upstream-compare.mjs`. A test failing only in Pyodide is a wasm problem.
# Usage: ./upstream-tests.sh [cpython|pyodide|both] [pytest args...]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/versions.env"
TC="$HERE/../../.toolchain"
SRC="$TC/src/qiskit-$QISKIT_VERSION"
OUT="$TC/upstream-results"
mkdir -p "$OUT"
WHICH="${1:-both}"; shift || true
# The areas intro/intermediate material relies on. (capi = C API, not used from Python.)
DIRS="circuit compiler converters dagcircuit passmanager primitives providers qasm2 qasm3 qpy quantum_info result synthesis transpiler visualization"

if [ "$WHICH" = cpython ] || [ "$WHICH" = both ]; then
  VENV="$TC/cpython-baseline"
  VIRTUAL_ENV="$VENV" uv pip install -q "qiskit==$QISKIT_VERSION" ddt hypothesis pytest pytest-xdist seaborn pylatexenc pillow
  # Run from a dir holding only the tests, so `import qiskit` finds the installed package, not the sdist.
  RUN="$TC/upstream-run"; mkdir -p "$RUN"; ln -sfn "$SRC/test" "$RUN/test"
  ( cd "$RUN" && PYTHONHASHSEED=0 "$VENV/bin/python" -m pytest -p no:cacheprovider -q -n auto --no-header -rN \
      --junitxml="$OUT/cpython.xml" $(for d in $DIRS; do echo test/python/$d; done) "$@" | tail -3 ) || true
fi
if [ "$WHICH" = pyodide ] || [ "$WHICH" = both ]; then
  rm -f "$OUT"/pyodide-*
  ( cd "$HERE" && node upstream-pyodide.mjs $DIRS )
fi
