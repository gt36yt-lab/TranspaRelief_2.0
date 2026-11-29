import type { NeedsPriorityLevel } from "../types";
import { NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";

const PRIORITY_STYLES: Record<NeedsPriorityLevel, string> = {
  very_high: "border-red-500/30 bg-red-500/15 text-red-300",
  high: "border-orange-500/30 bg-orange-500/15 text-orange-300",
  moderate: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  low: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
};

export function NeedsPriorityBadge({
  score,
  level,
}: {
  score: number;
  level: NeedsPriorityLevel;
}) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${PRIORITY_STYLES[level]}`}>
      {score.toFixed(2)} · {NEEDS_PRIORITY_LABELS[level]}
    </span>
  );
}
