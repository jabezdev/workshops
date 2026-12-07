import type { ReactNode } from "react";
import { Link } from "../../router";
import { Badge } from "../../ui/Badge";
import { Icon, type IconName } from "../../ui/Icon";
import { KernelStatus } from "../../ui/KernelStatus";
import { useProgress } from "../../lab/progress";
import { BADGES, BONUS, CHALLENGES, CORE, FOLLOW, type BadgeId, type Level } from "./levels";
import { downloadLabNotebook } from "./notebook";

const SHELF: BadgeId[] = ["superposition", "entanglement", "interference", "measurement", "tunneling", "algorithm"];
const W = "/w/qiskit2026";

export function Home() {
  const p = useProgress();
  const earned = SHELF.filter((b) => p.badges[b]).length;
  const doneIn = (ls: Level[]) => ls.filter((l) => p.done[l.id]).length;
  const next = CORE.find((l) => !p.done[l.id]) ?? CHALLENGES.find((l) => !p.done[l.id]) ?? BONUS.find((l) => !p.done[l.id]);
  const started = Object.keys(p.done).length > 0;
  const nextPlace = next && (next.bonus ? "Bonus" : next.challenge ? `Challenge ${CHALLENGES.indexOf(next) + 1}` : `Level ${CORE.indexOf(next) + 1}`);

  return (
    <main className="page home">
      <div className="home-top">
        <header className="hero">
          <h1>Write your first quantum programs</h1>
          <p className="lede">Everything you saw on the whiteboard today is a few lines of Qiskit. Build it here, on this device. Nothing to install.</p>
          <KernelStatus />
        </header>

        <section className="progress-card" aria-label="Your progress">
          <div className="pc-head">
            <h2><Icon name="trophy" size={18} />Your progress</h2>
            <span className="muted">{earned} of {SHELF.length} badges</span>
          </div>
          <div className="shelf-row">
            {SHELF.map((b) => (
              <div key={b} className={`shelf-item${p.badges[b] ? " on" : ""}`}>
                <Badge id={b} earned={!!p.badges[b]} size={46} label={`${BADGES[b].name}${p.badges[b] ? "" : " (locked)"}`} />
                <span>{BADGES[b].name}</span>
              </div>
            ))}
          </div>
          <dl className="pc-stats">
            <div><dt>Levels</dt><dd>{doneIn(CORE)}<small>/{CORE.length}</small></dd></div>
            <div><dt>Challenges</dt><dd>{doneIn(CHALLENGES)}<small>/{CHALLENGES.length}</small></dd></div>
            <div><dt>Bonus</dt><dd>{doneIn(BONUS)}<small>/{BONUS.length}</small></dd></div>
          </dl>
          {next ? (
            <Link to={`${W}/lab/${next.id}`} className="btn primary block">
              <span className="cta-t">{started ? "Continue" : "Start"}: {nextPlace}, {next.title}</span><Icon name="arrow-right" size={18} />
            </Link>
          ) : (
            <Link to={`${W}/next`} className="btn primary block"><span className="cta-t">All done. On to the wrap-up</span><Icon name="arrow-right" size={18} /></Link>
          )}
        </section>
      </div>

      <Section icon="book" title="During the talk" desc="Three quick cells to follow along with the slides.">
        <div className="cards">
          {FOLLOW.map((f, i) => (
            <Link key={f.id} to={`${W}/try/${f.id.slice(4)}`} className="card-link row">
              <span className="disc">{"ABC"[i]}</span>
              <span className="cl-t"><b>{f.title.slice(3)}</b><small>{f.summary}</small></span>
              <Icon name="chevron-right" size={18} className="cl-go" />
            </Link>
          ))}
        </div>
      </Section>

      <div className="home-cols">
        <Section icon="flag" title="The lab" desc="Five levels, one idea each. Every level unlocks a badge." count={[doneIn(CORE), CORE.length]}>
          <ol className="path">
            {CORE.map((l) => {
              const done = !!p.done[l.id];
              return (
                <li key={l.id} className={`${done ? "done" : ""}${next?.id === l.id ? " next" : ""}`}>
                  <Link to={`${W}/lab/${l.id}`} className="path-node">
                    <span className="path-n">{done ? <Icon name="check" size={20} label="Done" /> : l.n}</span>
                    <span className="path-t"><b>{l.title}</b><small>{l.summary}</small></span>
                    {l.badge && <Badge id={l.badge} earned={done} size={40} label={BADGES[l.badge].name} />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </Section>

        <Section icon="target" title="Challenges" count={[doneIn(CHALLENGES), CHALLENGES.length]}
          desc={<>Make Qiskit produce each target distribution. There's <b>no live preview</b>: you only find out when you run it.</>}>
          <div className="cards two">
            {CHALLENGES.map((l) => {
              const done = !!p.done[l.id];
              return (
                <Link key={l.id} to={`${W}/lab/${l.id}`} className={`card-link chal${done ? " done" : ""}`}>
                  <MiniBars target={l.stages[l.stages.length - 1].target!} />
                  <span className="cl-t">
                    <b>{done ? <Icon name="check" size={16} className="ok" label="Solved" /> : <span className="chal-n">{l.n}</span>}{l.title}</b>
                    <small>{l.summary}</small>
                  </span>
                </Link>
              );
            })}
          </div>
        </Section>
      </div>

      <div className="home-cols">
        <Section icon="star" title="Bonus levels" desc="Bigger ideas: Deutsch–Jozsa, a 5-qubit GHZ state, and a hidden minus sign." count={[doneIn(BONUS), BONUS.length]}>
          <div className="cards">
            {BONUS.map((l) => {
              const done = !!p.done[l.id];
              return (
                <Link key={l.id} to={`${W}/lab/${l.id}`} className={`card-link row${done ? " done" : ""}`}>
                  <Icon name="star" size={22} filled={done} className="star" label={done ? "Done" : undefined} />
                  <span className="cl-t"><b>{l.title}</b><small>{l.summary}</small></span>
                  <Icon name="chevron-right" size={18} className="cl-go" />
                </Link>
              );
            })}
          </div>
        </Section>

        <div>
          <Section icon="flask" title="Free play" desc="Any gates, any number of qubits. No targets.">
            <Link to={`${W}/sandbox`} className="card-link row sandbox-link">
              <Icon name="flask" size={22} className="star" />
              <span className="cl-t"><b>Open the sandbox</b><small>Up to 12 qubits in the circuit view; plain Python works too.</small></span>
              <Icon name="chevron-right" size={18} className="cl-go" />
            </Link>
          </Section>

          <Section icon="sparkles" title="After the workshop" desc="Keep going from home.">
            <div className="cards">
              <Link to={`${W}/hardware`} className="card-link row">
                <Icon name="cpu" size={22} className="star" />
                <span className="cl-t"><b>Run it on a real quantum computer</b><small>Free, from home. The code is ready.</small></span>
                <Icon name="chevron-right" size={18} className="cl-go" />
              </Link>
              <Link to={`${W}/next`} className="card-link row">
                <Icon name="globe" size={22} className="star" />
                <span className="cl-t"><b>Quantum in the real world</b><small>Where it's used today, and where to keep learning.</small></span>
                <Icon name="chevron-right" size={18} className="cl-go" />
              </Link>
              <button className="card-link row" onClick={downloadLabNotebook}>
                <Icon name="download" size={22} className="star" />
                <span className="cl-t"><b>Download your lab as a notebook</b><small>A .ipynb file for Jupyter or Google Colab.</small></span>
              </button>
            </div>
          </Section>
        </div>
      </div>

      <footer className="foot">
        <span><Icon name="info" size={15} />Your progress is saved on this device only.</span>
        <Link to={`${W}/slides`}><Icon name="slides" size={15} />Slides</Link>
      </footer>
    </main>
  );
}

function Section({ icon, title, desc, count, children }: { icon: IconName; title: string; desc: ReactNode; count?: [number, number]; children: ReactNode }) {
  return (
    <section className="hsec">
      <div className="hsec-head">
        <span className="hsec-ic" aria-hidden><Icon name={icon} size={20} /></span>
        <div className="hsec-t">
          <h2>{title}</h2>
          <p>{desc}</p>
        </div>
        {count && <span className={`count${count[0] === count[1] ? " all" : ""}`}>{count[0]}/{count[1]}</span>}
      </div>
      {children}
    </section>
  );
}

/** A tiny histogram of a challenge's target, so each card shows what it asks for. */
function MiniBars({ target }: { target: Record<string, number> }) {
  const n = Object.keys(target)[0].length;
  const keys = Array.from({ length: 1 << n }, (_, i) => i.toString(2).padStart(n, "0"));
  const max = Math.max(...Object.values(target));
  return (
    <span className={`minibars n${keys.length}`} aria-label={`Target: ${keys.filter((k) => target[k]).map((k) => `${k} ${Math.round(target[k] * 100)}%`).join(", ")}`}>
      {keys.map((k) => (
        <span key={k} className="mb">
          <i className={target[k] ? "" : "z"} style={{ height: `${((target[k] ?? 0) / max) * 100}%` }} />
          <small>{k}</small>
        </span>
      ))}
    </span>
  );
}
