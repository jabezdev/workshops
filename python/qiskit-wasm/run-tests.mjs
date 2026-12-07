// Runs ./tests (pytest) inside Pyodide on Node, against the Qiskit wheel in ./dist.
// Usage: node run-tests.mjs [pytest args...]   e.g. node run-tests.mjs -k bell -x
import { loadPyodide } from "pyodide";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const runtime = JSON.parse(readFileSync(join(here, "runtime.json"), "utf8"));
const wheel = readdirSync(join(here, "dist")).find((f) => f.startsWith("qiskit-") && f.endsWith(".whl"));
if (!wheel) throw new Error("No Qiskit wheel in ./dist. Run ./build.sh first.");

const t = (label, t0) => console.log(`[time] ${label}: ${((performance.now() - t0) / 1000).toFixed(2)}s`);
let t0 = performance.now();
const py = await loadPyodide({ stdout: (s) => console.log(s), stderr: (s) => console.error(s) });
t("pyodide boot", t0);

t0 = performance.now();
await py.loadPackage([...runtime.pyodide, ...runtime.pyodide_lazy, ...runtime.on_demand.pyodide, ...runtime.test_only.pyodide], { messageCallback: () => {} });
t("pyodide packages", t0);

t0 = performance.now();
py.FS.mkdirTree("/wheels");
py.FS.writeFile(`/wheels/${wheel}`, readFileSync(join(here, "dist", wheel)));
const micropip = py.pyimport("micropip");
await micropip.install(py.toPy([...runtime.pypi, ...runtime.pypi_lazy, ...runtime.on_demand.pypi, ...runtime.test_only.pypi]));
await micropip.install(`emfs:/wheels/${wheel}`);
t("micropip installs", t0);

t0 = performance.now();
await py.runPythonAsync("import qiskit; print('qiskit', qiskit.__version__)");
t("import qiskit", t0);

py.FS.mkdirTree("/tests");
py.FS.mount(py.FS.filesystems.NODEFS, { root: join(here, "tests") }, "/tests");
const args = process.argv.slice(2);
py.globals.set("pytest_args", py.toPy(["-p", "no:cacheprovider", "-q", "-rfEs", "--durations=10", ...args, "/tests"]));
t0 = performance.now();
const code = await py.runPythonAsync(`
import os, pytest
os.chdir("/tests")
int(pytest.main(list(pytest_args)))
`);
t("pytest", t0);
process.exit(code);
