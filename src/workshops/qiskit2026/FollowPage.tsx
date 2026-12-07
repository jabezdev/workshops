import { Link } from "../../router";
import { CircuitLab } from "../../lab/CircuitLab";
import { KernelStatus } from "../../ui/KernelStatus";
import { FOLLOW, type FollowAlong } from "./levels";

export function FollowPage({ item }: { item: FollowAlong }) {
  const i = FOLLOW.indexOf(item);
  const next = FOLLOW[i + 1];
  return (
    <main className="page level">
      <nav className="topbar">
        <Link to="/w/qiskit2026" className="back" aria-label="Back">←</Link>
        <span className="tb-title">Follow along, {i + 1} of {FOLLOW.length}</span>
        <KernelStatus compact />
      </nav>
      <div className="level-cols">
        <aside className="level-info">
          <header className="level-head"><div><h1>{item.title}</h1></div></header>
          <p className="intro">{item.lead}</p>
        </aside>
        <div className="level-work">
          <CircuitLab spec={{ id: item.id, starter: item.starter, chips: item.chips }} />
      <div className="win-actions spaced">
        {next ? <Link to={`/w/qiskit2026/try/${next.id.slice(4)}`} className="btn primary">Next: {next.title} →</Link>
          : <Link to="/w/qiskit2026" className="btn primary">To the lab →</Link>}
      </div>
        </div>
      </div>
    </main>
  );
}
