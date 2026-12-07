/** A short burst of confetti (CSS only). Renders nothing when the user prefers reduced motion. */
const COLORS = ["#5a3ed6", "#8c78ea", "#f0c27a", "#0f8a7e", "#c27a00", "#e66b8f"];

export function Confetti({ n = 44 }: { n?: number }) {
  if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const d = 120 + Math.random() * 180;
        return (
          <i key={i} style={{
            background: COLORS[i % COLORS.length],
            ["--dx" as string]: `${Math.cos(a) * d}px`,
            ["--dy" as string]: `${Math.sin(a) * d - 80}px`,
            ["--r" as string]: `${Math.random() * 720 - 360}deg`,
            animationDelay: `${Math.random() * 120}ms`,
            width: 6 + Math.random() * 6, height: 8 + Math.random() * 8,
          }} />
        );
      })}
    </div>
  );
}
