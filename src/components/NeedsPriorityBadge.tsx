import type { NeedsPriorityLevel } from "../types";
import { NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";

const PRIORITY_STYLES: Record<NeedsPriorityLevel, string> = {
  very_high: "!border-red-300 !bg-red-100 !text-red-900 !font-bold",
  high: "!border-orange-300 !bg-orange-100 !text-orange-900 !font-bold",
  moderate: "!border-amber-300 !bg-amber-100 !text-amber-900 !font-bold",
  low: "!border-emerald-300 !bg-emerald-100 !text-emerald-900 !font-bold",
};

export function NeedsPriorityBadge({
  score,
  level,
  critical = false,
}: {
  score: number;
  level: NeedsPriorityLevel;
  critical?: boolean;
}) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${critical ? "!border-rose-400 !bg-rose-100 !text-rose-950 !font-bold" : PRIORITY_STYLES[level]}`}>
      {score.toFixed(2)} · {critical ? "Critical" : NEEDS_PRIORITY_LABELS[level]}
    </span>
  );
}
