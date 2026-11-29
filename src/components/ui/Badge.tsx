import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  tone?: "alert" | "signal" | "moderate" | "verified" | "khaki";
  className?: string;
}

const TONES: Record<NonNullable<BadgeProps["tone"]>, string> = {
  alert: "bg-red-500/15 text-red-300 border-red-500/30",
  signal: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  moderate: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  verified: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  khaki: "bg-slate-500/15 text-slate-200 border-slate-400/30",
};

export function Badge({ children, tone = "khaki", className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
