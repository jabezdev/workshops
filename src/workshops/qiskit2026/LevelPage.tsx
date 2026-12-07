import { useMemo, useState } from "react";
import { Link, navigate } from "../../router";
import { CircuitLab, type LabSpec, type RunOutcome } from "../../lab/CircuitLab";
import { progress, useProgress } from "../../lab/progress";
import { load, save } from "../../lab/storage";
import { Badge } from "../../ui/Badge";
import { Icon } from "../../ui/Icon";
import { Confetti } from "../../lab/Confetti";
import { KernelStatus } from "../../ui/KernelStatus";
import { TopBar } from "../../ui/TopBar";
import { ANSWERS_RELEASED, BADGES, BONUS, CHALLENGES, CORE, LEVELS, mysteries, secretBits, type Level } from "./levels";

const W = "/w/qiskit2026";

/** Where a level sits: "Level 2 of 5", "Challenge 3 of 7", "Bonus 1 of 3". */
export function levelPlace(level: Level) {
  const [kind, group] = level.bonus ? ["Bonus", BONUS] : level.challenge ? ["Challenge", CHALLENGES] : ["Level", CORE];
  return `${kind} ${group.indexOf(level) + 1} of ${group.length}`;
}

export function LevelPage({ level }: { level: Level }) {
  const p = useProgress();
  const done = !!p.done[level.id];
  const [stage, setStage] = useState(() => (done ? level.stages.length - 1 : Math.min(load<number>(`stage:${level.id}`) ?? 0, level.stages.length - 1)));
  const [hint, setHint] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const [ran, setRan] = useState<RunOutcome | null>(null);
  const boxes = useMemo(() => level.boxes?.(), [level]);
  const st = level.stages[stage];
  const at = LEVELS.indexOf(level);
  const prevLevel = LEVELS[at - 1];
  const nextLevel = LEVELS[at + 1];

  const spec: LabSpec = { id: level.id, starter: level.starter, chips: level.chips, boxes, target: st.target, amps: st.amps, blind: level.challenge };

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

  const nextLabel = !nextLevel ? "" : nextLevel.challenge && !level.challenge ? "Try the challenges" : nextLevel.bonus && !level.bonus ? "Try a bonus level" : `Next: ${nextLevel.title}`;

  return (
    <main className="page level">
      <TopBar title={levelPlace(level)}>
        <KernelStatus compact />
        <span className="tb-nav">
          {prevLevel ? <Link to={`${W}/lab/${prevLevel.id}`} className="icon-btn" aria-label={`Previous: ${prevLevel.title}`} title={prevLevel.title}><Icon name="chevron-left" size={20} /></Link>
            : <span className="icon-btn off" aria-hidden><Icon name="chevron-left" size={20} /></span>}
          {nextLevel ? <Link to={`${W}/lab/${nextLevel.id}`} className="icon-btn" aria-label={`Next: ${nextLevel.title}`} title={nextLevel.title}><Icon name="chevron-right" size={20} /></Link>
            : <span className="icon-btn off" aria-hidden><Icon name="chevron-right" size={20} /></span>}
        </span>
      </TopBar>

      <div className="level-cols">
        <aside className="level-info">
          <header className="level-head">
            {level.badge ? <Badge id={level.badge} earned={done} size={56} />
              : <span className={`level-disc${done ? " done" : ""}`} aria-hidden><Icon name={done ? "check" : level.challenge ? "target" : "star"} size={26} /></span>}
            <div>
              <h1>{level.title}</h1>
              <p className="level-meta">
                {done && <span className="tag ok"><Icon name="check" size={14} />Done</span>}
                {level.badge ? <span>Unlocks <b>{BADGES[level.badge].name}</b></span>
                  : level.challenge ? <span className="tag q"><Icon name="eye-off" size={14} />No live preview</span> : <span>Bonus level</span>}
              </p>
            </div>
          </header>

          {level.recap && <p className="recap">{level.badge && <Badge id={level.badge} earned size={32} />}<span>{level.recap}</span></p>}

          <section className="task" aria-label="Your task">
            <p className="intro">{level.intro}</p>
            <div className="goal">
              <Icon name="target" size={20} />
              <div>
                {level.stages.length > 1 && (
                  <span className="steps-dots" aria-label={`Step ${stage + 1} of ${level.stages.length}`}>
                    {level.stages.map((_, i) => <i key={i} className={i < stage ? "past" : i === stage ? "now" : ""} />)}
                    <small>Step {stage + 1} of {level.stages.length}</small>
                  </span>
                )}
                <p>{st.prompt}</p>
              </div>
            </div>
            <div className="task-actions">
              {hint === 0 && <button className="link" onClick={() => setHint(1)}><Icon name="lightbulb" size={17} />Need a hint?</button>}
              {hint === 1 && ANSWERS_RELEASED && <button className="link" onClick={() => setHint(2)}><Icon name="eye" size={17} />Show the answer</button>}
            </div>
            {hint >= 1 && <p className="hint"><Icon name="lightbulb" size={16} /><span>{level.hint}</span></p>}
            {hint >= 2 && ANSWERS_RELEASED && <pre className="solution">{level.solution}</pre>}
          </section>
        </aside>

        <div className="level-work">
          <CircuitLab spec={spec} onRun={onRun} />

          {level.answer === "secret" && <SecretAnswer ran={ran} onWin={win} done={done} />}
          {level.answer === "mystery" && <MysteryAnswer onWin={win} done={done} />}

          {(celebrate || done) && (
            <section className={`win${celebrate ? " pop" : ""}`} aria-live="polite">
              {celebrate && <Confetti />}
              {level.badge ? <Badge id={level.badge} earned size={88} /> : <span className="level-disc big done" aria-hidden><Icon name={level.challenge ? "target" : "star"} size={40} filled={!level.challenge} /></span>}
              <div>
                <h2>{level.badge ? `${BADGES[level.badge].name} unlocked` : level.challenge ? "Challenge solved" : "Bonus complete"}</h2>
                <p>{level.outro}</p>
                <div className="win-actions">
                  {nextLevel ? (
                    <button className="btn primary" onClick={() => navigate(`${W}/lab/${nextLevel.id}`)}>{nextLabel}<Icon name="arrow-right" size={18} /></button>
                  ) : (
                    <button className="btn primary" onClick={() => navigate(W)}>Back to the lab</button>
                  )}
                  <Link to={W} className="btn ghost">All levels</Link>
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
          {checked && <span className={right[i] ? "ok" : "warn"}>{right[i] ? <Icon name="check" size={18} label="Right" /> : <Icon name="x" size={18} label="Wrong" />}</span>}
        </div>
      ))}
      <button className="btn primary" disabled={labels.includes(null)} onClick={check}>Check my labels</button>
    </section>
  );
}
