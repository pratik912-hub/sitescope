import type { Rating } from "@/lib/types";

export const scoreRating = (s: number | null): Rating | null => (s === null ? null : s >= 90 ? "good" : s >= 50 ? "ok" : "poor");
export const ratingColor = (r: Rating | null) => (r === "good" ? "var(--good)" : r === "ok" ? "var(--ok)" : r === "poor" ? "var(--poor)" : "var(--muted)");

/** Circular 0-100 score, coloured with Lighthouse's thresholds (90+ good, 50-89 needs work, under 50 poor). */
export function ScoreRing({ score, size = 88, stroke = 8, label, center }: { score: number | null; size?: number; stroke?: number; label?: string; center?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const full = 2 * Math.PI * r;
  const color = ratingColor(scoreRating(score));
  return (
    <figure className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label ?? "Score"}: ${score ?? "not available"} out of 100`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
          {score !== null && (
            <circle
              className="ring-arc"
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={full}
              strokeDashoffset={full * (1 - score / 100)}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ ["--full" as string]: full }}
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center font-semibold tabular-nums" style={{ color }} aria-hidden>
          {center ?? (score ?? "–")}
        </div>
      </div>
      {label && <figcaption className="text-center text-sm text-muted">{label}</figcaption>}
    </figure>
  );
}
