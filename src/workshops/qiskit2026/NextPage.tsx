import { useEffect } from "react";
import { Link } from "../../router";
import { progress, useProgress } from "../../lab/progress";
import { Badge } from "../../ui/Badge";
import { BADGES, CONCEPTS } from "./levels";

/**
 * The wrap-up page: the tunneling badge, real-world uses, and where to go next.
 * Facts here should be re-checked before each workshop (see OUTLINE.md).
 */
export function NextPage() {
  const p = useProgress();
  useEffect(() => { progress.award("tunneling"); }, []);
  const concepts = CONCEPTS.filter((b) => p.badges[b]).length;

  return (
    <main className="page prose">
      <nav className="topbar">
        <Link to="/w/qiskit2026" className="back" aria-label="Back">←</Link>
        <span className="tb-title">Wrap-up</span>
        <span />
      </nav>

      <section className="win pop">
        <Badge id="tunneling" earned size={88} />
        <div>
          <h2>Tunneling unlocked</h2>
          <p>You couldn't earn this one in the lab, because tunneling isn't a gate. It's how <b>quantum annealers</b> (like D-Wave's) work: the system "tunnels" through barriers to find low-energy answers, which suits optimization problems such as scheduling and routing.</p>
        </div>
      </section>

      <div className="badge-card" aria-label="Your badges">
        <p className="eyebrow">Quantum Programming: Intro to Qiskit</p>
        <div className="badge-card-row">
          {CONCEPTS.map((b) => <Badge key={b} id={b} earned={!!p.badges[b]} size={46} label={BADGES[b].name} />)}
          <span className="sep" />
          <Badge id="algorithm" earned={!!p.badges.algorithm} size={46} label={BADGES.algorithm.name} />
        </div>
        <p><b>{concepts} of 5</b> concepts{p.badges.algorithm ? " + Code Breaker" : ""}</p>
      </div>

      <h1>Quantum in the real world</h1>
      <p className="lede">An honest picture: what's already used, what's being tested, and what's still research.</p>

      <h3>Already here: post-quantum cryptography</h3>
      <p>A large quantum computer could break the encryption that protects today's internet. So the world is switching early: in 2024 the US standards body NIST published new "post-quantum" encryption standards, and major browsers and websites already use them. It's the biggest real-world effect of quantum computing so far, and it's a <i>software</i> change.</p>

      <h3>Being tested: finance</h3>
      <p>Banks run trials on real quantum hardware. In 2025, HSBC and IBM reported that adding a quantum computer to a bond-trading model improved its predictions. JPMorgan and Quantinuum used a quantum computer to generate certified random numbers.</p>

      <h3>Being tested: chemistry and materials</h3>
      <p>Molecules are quantum systems, so this is where quantum computers are expected to help first. IBM and RIKEN pair a quantum processor with the Fugaku supercomputer to study molecules. The method is available as a Qiskit add-on, the same Qiskit you used today.</p>

      <h3>The honest part</h3>
      <p>Quantum computers won't speed up everything or replace your laptop. Most claims of "quantum advantage" today are narrow or still debated. The big goal is <b>error correction</b>: machines that fix their own noise. Companies like Google, IBM and Quantinuum are racing toward that, with IBM aiming for a fault-tolerant machine around 2029.</p>

      <h1>What's next for you</h1>
      <ul className="next-list">
        <li><Link to="/w/qiskit2026/hardware"><b>Run your circuit on real hardware</b></Link> this week. The notebook is ready.</li>
        <li><a href="https://quantum.cloud.ibm.com/learning" target="_blank" rel="noreferrer"><b>IBM Quantum Learning</b></a>: free courses, from <i>Basics of Quantum Information</i> to algorithms.</li>
        <li><b>Challenges and schools:</b> look up the IBM Quantum Challenge and the Qiskit Global Summer School. Both are free and online.</li>
        <li><b>Open source:</b> <a href="https://github.com/Qiskit/qiskit" target="_blank" rel="noreferrer">Qiskit is on GitHub</a>. Good first issues are a real way into the field (and onto a CV).</li>
        <li><b>Keep this page.</b> Everything you did today stays here on this device, and you can download it as a notebook from the main page.</li>
      </ul>
    </main>
  );
}
