import { Link } from "../../router";
import { Badge } from "../../ui/Badge";
import { KernelStatus } from "../../ui/KernelStatus";
import { useProgress } from "../../lab/progress";
import { BADGES, BONUS, CORE, FOLLOW, type BadgeId } from "./levels";
import { downloadLabNotebook } from "./notebook";

const SHELF: BadgeId[] = ["superposition", "entanglement", "interference", "measurement", "tunneling", "algorithm"];

export function Home() {
  const p = useProgress();
  const earned = SHELF.filter((b) => p.badges[b]).length;
  const next = CORE.find((l) => !p.done[l.id]);

  return (
    <main className="page home">
      <header className="hero">
        <p className="eyebrow">Quantum Programming: Intro to Qiskit</p>
        <h1>Write your first quantum programs</h1>
        <p className="lede">Everything you saw on a whiteboard today is a few lines of Qiskit. Build it here, on this device. Nothing to install.</p>
        <KernelStatus />
      </header>

      <section className="shelf" aria-label="Your badges">
        <div className="shelf-row">
          {SHELF.map((b) => (
            <div key={b} className={`shelf-item${p.badges[b] ? " on" : ""}`}>
              <Badge id={b} earned={!!p.badges[b]} size={52} label={`${BADGES[b].name}${p.badges[b] ? "" : " (locked)"}`} />
              <span>{BADGES[b].name}</span>
            </div>
          ))}
        </div>
        <p className="shelf-count">{earned === 0 ? "Unlock a badge for each idea from today." : `${earned} of ${SHELF.length} unlocked`}</p>
      </section>

      <section>
        <h2 className="sec">During the talk</h2>
        <div className="cards3">
          {FOLLOW.map((f) => (
            <Link key={f.id} to={`/w/qiskit2026/try/${f.id.slice(4)}`} className="card-link">
              <b>{f.title}</b>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="sec">The lab</h2>
        <ol className="path">
          {CORE.map((l) => {
            const done = !!p.done[l.id];
            return (
              <li key={l.id} className={`${done ? "done" : ""}${next?.id === l.id ? " next" : ""}`}>
                <Link to={`/w/qiskit2026/lab/${l.id}`} className="path-node">
                  <span className="path-n">{done ? "✓" : l.n}</span>
                  <span className="path-t">
                    <b>{l.title}</b>
                    <small>{l.badge && BADGES[l.badge].name}</small>
                  </span>
                  {l.badge && <Badge id={l.badge} earned={done} size={40} />}
                </Link>
              </li>
            );
          })}
        </ol>
        <Link to="/w/qiskit2026/sandbox" className="card-link wide sandbox-link"><b>Sandbox</b><small>Free play: any gates, any number of qubits. No targets.</small></Link>
        <h3 className="sub">Bonus levels</h3>
        <div className="bonus">
          {BONUS.map((l) => (
            <Link key={l.id} to={`/w/qiskit2026/lab/${l.id}`} className={`card-link${p.done[l.id] ? " done" : ""}`}>
              <span className="star">{p.done[l.id] ? "★" : "☆"}</span><b>{l.title}</b>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="sec">After the workshop</h2>
        <div className="stack">
          <Link to="/w/qiskit2026/hardware" className="card-link wide"><b>Run it on a real quantum computer</b><small>Free, from home. The code is ready.</small></Link>
          <Link to="/w/qiskit2026/next" className="card-link wide"><b>Quantum in the real world, and what's next</b><small>Where this is used today, and where to keep learning.</small></Link>
          <button className="card-link wide" onClick={downloadLabNotebook}><b>Download your lab as a notebook</b><small>A .ipynb file for Jupyter or Google Colab.</small></button>
        </div>
      </section>

      <footer className="foot">
        <span>This page saves your progress on this device only.</span>
        <Link to="/w/qiskit2026/slides">Slides</Link>
      </footer>
    </main>
  );
}
