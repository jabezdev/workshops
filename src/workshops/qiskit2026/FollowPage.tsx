import { Link } from "../../router";
import { CircuitLab } from "../../lab/CircuitLab";
import { KernelStatus } from "../../ui/KernelStatus";
import { Icon } from "../../ui/Icon";
import { TopBar } from "../../ui/TopBar";
import { FOLLOW, type FollowAlong } from "./levels";

export function FollowPage({ item }: { item: FollowAlong }) {
  const i = FOLLOW.indexOf(item);
  const next = FOLLOW[i + 1];
  return (
    <main className="page level">
      <TopBar title={`Follow along ${i + 1} of ${FOLLOW.length}`}><KernelStatus compact /></TopBar>
      <div className="level-cols">
        <aside className="level-info">
          <header className="level-head">
            <span className="level-disc" aria-hidden><Icon name="book" size={24} /></span>
            <div><h1>{item.title}</h1><p className="level-meta"><span>{item.summary}</span></p></div>
          </header>
          <p className="intro">{item.lead}</p>
        </aside>
        <div className="level-work">
          <CircuitLab spec={{ id: item.id, starter: item.starter, chips: item.chips }} />
      <div className="win-actions spaced">
        {next ? <Link to={`/w/qiskit2026/try/${next.id.slice(4)}`} className="btn primary">Next: {next.title}<Icon name="arrow-right" size={18} /></Link>
          : <Link to="/w/qiskit2026" className="btn primary">To the lab<Icon name="arrow-right" size={18} /></Link>}
      </div>
        </div>
      </div>
    </main>
  );
}
