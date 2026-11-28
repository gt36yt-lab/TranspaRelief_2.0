import type { NeedsPriorityLevel } from "../types";
import { NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";

const PRIORITY_STYLES: Record<NeedsPriorityLevel, string> = {
  very_high: "border-alert-500/30 bg-alert-500/12 text-alert-600",
  high: "border-signal-500/30 bg-signal-500/12 text-signal-600",
  moderate: "border-yellow-500/30 bg-yellow-500/12 text-yellow-800",
  low: "border-verified-500/30 bg-verified-500/12 text-verified-600",
};

export function NeedsPriorityBadge({
  score,
  level,
}: {
  score: number;
  level: NeedsPriorityLevel;
}) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${PRIORITY_STYLES[level]}`}>
      {score.toFixed(2)} · {NEEDS_PRIORITY_LABELS[level]}
    </span>
  );
}
