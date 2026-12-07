/** Badge medallions for the five concepts + the algorithm trophy. Line art in the slides' style. */
import type { ReactElement } from "react";
import type { BadgeId } from "../workshops/qiskit2026/levels";

const ART: Record<BadgeId, ReactElement> = {
  superposition: (
    <>
      <circle cx="32" cy="32" r="13" className="b-ln" />
      <path d="M32 19 A13 13 0 0 1 32 45 Z" className="b-fill" />
    </>
  ),
  entanglement: (
    <>
      <circle cx="25" cy="32" r="10" className="b-ln" />
      <circle cx="39" cy="32" r="10" className="b-ln" />
      <circle cx="25" cy="32" r="3" className="b-fill" />
      <circle cx="39" cy="32" r="3" className="b-fill" />
    </>
  ),
  interference: (
    <>
      <path d="M14 27 Q20 17 26 27 T38 27 T50 27" className="b-ln" />
      <path d="M14 37 Q20 47 26 37 T38 37 T50 37" className="b-ln" />
    </>
  ),
  measurement: (
    <>
      <rect x="17" y="20" width="30" height="24" rx="4" className="b-ln" />
      <path d="M23 38 A9 9 0 0 1 41 38" className="b-ln" />
      <path d="M32 38 L38 28" className="b-ln" />
    </>
  ),
  algorithm: (
    <>
      <rect x="20" y="29" width="24" height="17" rx="3" className="b-ln" />
      <path d="M25 29 V24 A7 7 0 0 1 39 24" className="b-ln" />
      <circle cx="32" cy="37" r="2.5" className="b-fill" />
    </>
  ),
  tunneling: (
    <>
      <path d="M12 44 H26 V22 H38 V44 H52" className="b-ln dim" />
      <path d="M14 38 Q20 30 26 38 L38 38 Q44 30 50 38" className="b-ln" />
    </>
  ),
};

export function Badge({ id, earned, size = 64, label }: { id: BadgeId; earned: boolean; size?: number; label?: string }) {
  return (
    <svg className={`badge${earned ? " earned" : ""}`} viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={label ?? `${id}${earned ? " (earned)" : " (locked)"}`}>
      <circle cx="32" cy="32" r="30" className="b-disc" />
      <circle cx="32" cy="32" r="26.5" className="b-ring" />
      {ART[id]}
    </svg>
  );
}
