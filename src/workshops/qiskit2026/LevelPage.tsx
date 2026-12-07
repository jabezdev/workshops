import { useMemo, useState } from "react";
import { Link, navigate } from "../../router";
import { CircuitLab, type LabSpec, type RunOutcome } from "../../lab/CircuitLab";
import { progress, useProgress } from "../../lab/progress";
import { load, save } from "../../lab/storage";
import { Badge } from "../../ui/Badge";
import { Confetti } from "../../lab/Confetti";
import { KernelStatus } from "../../ui/KernelStatus";
import { BADGES, CORE, LEVELS, mysteries, secretBits, type Level } from "./levels";

export function LevelPage({ level }: { level: Level }) {
  const p = useProgress();
  const done = !!p.done[level.id];
  const [stage, setStage] = useState(() => (done ? level.stages.length - 1 : Math.min(load<number>(`stage:${level.id}`) ?? 0, level.stages.length - 1)));
  const [hint, setHint] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const [ran, setRan] = useState<RunOutcome | null>(null);
  const boxes = useMemo(() => level.boxes?.(), [level]);
  const st = level.stages[stage];
  const coreIdx = CORE.findIndex((l) => l.id === level.id);
  const nextLevel = LEVELS[LEVELS.indexOf(level) + 1];

  const spec: LabSpec = { id: level.id, starter: level.starter, chips: level.chips, boxes, target: st.target, amps: st.amps };

  const win = () => {
    progress.complete(level.id, level.badge);
    setCelebrate(true);
  };

  const onRun = (o: RunOutcome) => {
    setRan(o);
    if (!o.passed) return;
    if (stage < level.stages.length - 1) {
      setStage(stage + 1);
      save(`stage:${level.id}`, stage + 1);
    } else win();
  };

  return (
    <main className="page level">
      <nav className="topbar">
        <Link to="/w/qiskit2026" className="back" aria-label="Back to the lab">←</Link>
        <span className="tb-title">{level.bonus ? "Bonus level" : `Level ${coreIdx + 1} of ${CORE.length}`}</span>
        <KernelStatus compact />
      </nav>

      <div className="level-cols">
      <aside className="level-info">
      <header className="level-head">
        {level.badge && <Badge id={level.badge} earned={done} size={56} />}
        <div>
          <h1>{level.title}</h1>
          {level.badge && <p className="muted">Unlocks: <b>{BADGES[level.badge].name}</b></p>}
        </div>
      </header>
      {level.recap && <p className="recap">{level.badge && <Badge id={level.badge} earned size={32} />}<span>{level.recap}</span></p>}
      <p className="intro">{level.intro}</p>

      <div className="task">
        {level.stages.length > 1 && <span className="task-step">Step {stage + 1} of {level.stages.length}</span>}
        <p>{st.prompt}</p>
        <div className="task-actions">
          {hint === 0 && <button className="link" onClick={() => setHint(1)}>Need a hint?</button>}
          {hint === 1 && <button className="link" onClick={() => setHint(2)}>Show the answer</button>}
        </div>
        {hint >= 1 && <p className="hint">{level.hint}</p>}
        {hint >= 2 && <pre className="solution">{level.solution}</pre>}
      </div>

      </aside>
      <div className="level-work">
      <CircuitLab spec={spec} onRun={onRun} />

      {level.answer === "secret" && <SecretAnswer ran={ran} onWin={win} done={done} />}
      {level.answer === "mystery" && <MysteryAnswer onWin={win} done={done} />}

      {(celebrate || done) && (
        <section className={`win${celebrate ? " pop" : ""}`} aria-live="polite">
          {celebrate && <Confetti />}
          {level.badge && <Badge id={level.badge} earned size={88} />}
          <div>
            <h2>{level.badge ? `${BADGES[level.badge].name} unlocked` : "Bonus complete ★"}</h2>
            <p>{level.outro}</p>
            <div className="win-actions">
              {nextLevel ? (
                <button className="btn primary" onClick={() => navigate(`/w/qiskit2026/lab/${nextLevel.id}`)}>
                  {nextLevel.bonus && !level.bonus ? "Try a bonus level →" : "Next level →"}
                </button>
              ) : (
                <button className="btn primary" onClick={() => navigate("/w/qiskit2026")}>Back to the lab</button>
              )}
              <Link to="/w/qiskit2026" className="btn ghost">All levels</Link>
            </div>
          </div>
        </section>
      )}
      </div>
      </div>
    </main>
  );
}

function SecretAnswer({ ran, onWin, done }: { ran: RunOutcome | null; onWin: () => void; done: boolean }) {
  const [v, setV] = useState("");
  const [wrong, setWrong] = useState(false);
  const submit = () => {
    if (v === secretBits()) onWin();
    else setWrong(true);
  };
  if (done) return null;
  return (
    <section className="answer">
      <label htmlFor="secret">What's the secret code?</label>
      <div className="answer-row">
        <input id="secret" inputMode="numeric" pattern="[01]{4}" maxLength={4} placeholder="0000" value={v} autoComplete="off"
          onChange={(e) => { setV(e.target.value.replace(/[^01]/g, "").slice(0, 4)); setWrong(false); }}
          onKeyDown={(e) => { if (e.key === "Enter" && v.length === 4) submit(); }} />
        <button className="btn primary" disabled={v.length !== 4} onClick={submit}>Check</button>
      </div>
      {wrong && <p className="warn">Not that one. {ran?.results?.ok ? "Look at the tallest bar after running." : "Run the circuit with Qiskit first, then read the result."}</p>}
    </section>
  );
}

function MysteryAnswer({ onWin, done }: { onWin: () => void; done: boolean }) {
  const truth = mysteries().kinds;
  const [labels, setLabels] = useState<(string | null)[]>([null, null, null]);
  const [checked, setChecked] = useState(false);
  const right = labels.map((l, i) => l === truth[i]);
  const check = () => {
    setChecked(true);
    if (right.every(Boolean)) onWin();
  };
  if (done) return null;
  return (
    <section className="answer">
      <label>Label each box</label>
      {["A", "B", "C"].map((n, i) => (
        <div key={n} className="mystery-row">
          <b>Box {n}</b>
          {(["constant", "balanced"] as const).map((k) => (
            <button key={k} className={`seg${labels[i] === k ? " on" : ""}`} aria-pressed={labels[i] === k}
              onClick={() => { const next = [...labels]; next[i] = k; setLabels(next); setChecked(false); }}>{k}</button>
          ))}
          {checked && <span className={right[i] ? "ok" : "warn"}>{right[i] ? "✓" : "✗"}</span>}
        </div>
      ))}
      <button className="btn primary" disabled={labels.includes(null)} onClick={check}>Check my labels</button>
    </section>
  );
}
