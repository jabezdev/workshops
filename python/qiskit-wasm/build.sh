#!/usr/bin/env bash
# Builds a Pyodide (wasm32-emscripten) wheel of the pinned Qiskit version into ./dist.
# Everything it installs lives in <repo>/.toolchain (git-ignored); nothing touches your system.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
TC="$ROOT/.toolchain"
source "$HERE/versions.env"
mkdir -p "$TC" "$HERE/dist"

export RUSTUP_HOME="$TC/rustup" CARGO_HOME="$TC/cargo"
export PYODIDE_XBUILDENV_PATH="$TC/xbuildenv"

# 1. pyodide-build in its own venv
if [ ! -x "$TC/venv/bin/pyodide" ]; then
  uv venv -q -p 3.14 "$TC/venv"
  VIRTUAL_ENV="$TC/venv" uv pip install -q "pyodide-build==$PYODIDE_BUILD_VERSION"
fi
source "$TC/venv/bin/activate"
pyodide xbuildenv install "$PYODIDE_VERSION" >/dev/null

# 2. Rust toolchain + emscripten target
if [ ! -x "$CARGO_HOME/bin/rustup" ]; then
  curl -sSf https://sh.rustup.rs | sh -s -- -y -q --no-modify-path --profile minimal --default-toolchain "$RUST_TOOLCHAIN"
fi
"$CARGO_HOME/bin/rustup" toolchain install --profile minimal "$RUST_TOOLCHAIN"
"$CARGO_HOME/bin/rustup" target add --toolchain "$RUST_TOOLCHAIN" wasm32-unknown-emscripten
export RUSTUP_TOOLCHAIN="$RUST_TOOLCHAIN"
export PATH="$CARGO_HOME/bin:$PATH"

# 3. Emscripten
if [ ! -d "$TC/emsdk" ]; then git clone -q --depth 1 https://github.com/emscripten-core/emsdk.git "$TC/emsdk"; fi
"$TC/emsdk/emsdk" install "$EMSCRIPTEN_VERSION" >/dev/null
"$TC/emsdk/emsdk" activate "$EMSCRIPTEN_VERSION" >/dev/null
source "$TC/emsdk/emsdk_env.sh" >/dev/null 2>&1

# 4. Qiskit sdist → wheel
SRC="$TC/src/qiskit-$QISKIT_VERSION"
if [ ! -d "$SRC" ]; then
  mkdir -p "$TC/src"
  curl -sSL "https://files.pythonhosted.org/packages/source/q/qiskit/qiskit-$QISKIT_VERSION.tar.gz" | tar xz -C "$TC/src"
  # Small wasm compatibility patches (see patches/README.md).
  for p in "$HERE"/patches/*.patch; do patch -d "$SRC" -p1 --no-backup-if-mismatch < "$p"; done
fi
cd "$SRC"
export QISKIT_BUILD_PROFILE=release
# Fat LTO with 1 codegen unit is slow and memory-hungry; it gives the smallest wasm, which matters on phones.
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-$(nproc)}"
time pyodide build --outdir "$HERE/dist"
ls -la "$HERE/dist"
