import { CheckCircle2, Clock, Truck } from "lucide-react";

interface StampBadgeProps {
  label: string;
  tone?: "verified" | "pending" | "transit" | "illustrative";
  className?: string;
}

const TONES = {
  verified: {
    border: "border-emerald-400/50",
    text: "text-emerald-300",
    background: "bg-emerald-500/10",
    Icon: CheckCircle2,
  },
  pending: {
    border: "border-amber-400/50",
    text: "text-amber-200",
    background: "bg-amber-500/10",
    Icon: Clock,
  },
  transit: {
    border: "border-orange-400/50",
    text: "text-orange-200",
    background: "bg-orange-500/10",
    Icon: Truck,
  },
  illustrative: {
    border: "border-emerald-700",
    text: "text-emerald-900",
    background: "bg-emerald-100",
    Icon: CheckCircle2,
  },
} as const;

/**
 * A rotated, double-ringed "ink stamp" — the recurring visual signature that
 * ties government paperwork (approval stamps) to blockchain verification.
 */
export function StampBadge({ label, tone = "verified", className = "" }: StampBadgeProps) {
  const t = TONES[tone];
  return (
    <span
      className={`inline-flex -rotate-3 items-center gap-1.5 rounded-full border-2 border-dashed ${t.border} ${t.background} px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${t.text} ${className}`}
    >
      <t.Icon className="h-3 w-3" strokeWidth={2.5} />
      {label}
    </span>
  );
}
