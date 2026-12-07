// Runs Qiskit's own test suite inside Pyodide. Called by upstream-tests.sh.
import { loadPyodide } from "pyodide";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const runtime = JSON.parse(readFileSync(join(here, "runtime.json"), "utf8"));
const wheel = readdirSync(join(here, "dist")).find((f) => f.startsWith("qiskit-") && f.endsWith(".whl"));
const { UPSTREAM_SRC: src, UPSTREAM_OUT: out, UPSTREAM_DIRS: dirs } = process.env;

const py = await loadPyodide();
// Raw writes, so pytest's progress dots don't each become a line.
const dec = new TextDecoder();
py.setStdout({ write: (b) => { process.stdout.write(dec.decode(b)); return b.length; } });
py.setStderr({ write: (b) => { process.stderr.write(dec.decode(b)); return b.length; } });
await py.loadPackage([...runtime.pyodide, ...runtime.pyodide_lazy, ...runtime.on_demand.pyodide, "pytest"], { messageCallback: () => {} });
py.FS.mkdirTree("/wheels");
py.FS.writeFile(`/wheels/${wheel}`, readFileSync(join(here, "dist", wheel)));
const micropip = py.pyimport("micropip");
await micropip.install(py.toPy([...runtime.pypi, ...runtime.pypi_lazy, ...runtime.on_demand.pypi, "ddt", "hypothesis"]));
await micropip.install(`emfs:/wheels/${wheel}`);

// Mount only the tests: importing `qiskit` must resolve to the installed wheel, not the sdist source.
py.FS.mkdirTree("/upstream/test");
py.FS.mount(py.FS.filesystems.NODEFS, { root: join(src, "test") }, "/upstream/test");
py.FS.mkdirTree("/out");
py.FS.mount(py.FS.filesystems.NODEFS, { root: dirname(out) }, "/out");
const targets = [
  ...(dirs ?? "").split(/\s+/).filter(Boolean).map((d) => `test/python/${d}`),
  ...(process.env.UPSTREAM_FILES ?? "").split(/\s+/).filter(Boolean),
];
py.globals.set("pytest_args", py.toPy(["-p", "no:cacheprovider", "-q", "--no-header", "-rN", `--junitxml=/out/${out.split("/").pop()}`, ...targets, ...process.argv.slice(2)]));
const code = await py.runPythonAsync(`
import os, sys, pytest
os.chdir("/upstream")
sys.path.insert(0, "/upstream")
int(pytest.main(list(pytest_args)))
`);
process.exit(code);
