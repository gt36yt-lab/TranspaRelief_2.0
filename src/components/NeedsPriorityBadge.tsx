import type { NeedsPriorityLevel } from "../types";
import { NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";

const PRIORITY_STYLES: Record<NeedsPriorityLevel, string> = {
  very_high: "border-red-700 bg-red-600 text-white",
  high: "border-orange-700 bg-orange-600 text-white",
  moderate: "border-amber-600 bg-amber-500 text-slate-950",
  low: "border-emerald-700 bg-emerald-600 text-white",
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
