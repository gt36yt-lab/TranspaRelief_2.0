interface ProgressBarProps {
  percent: number; // 0-100
  tone?: "signal" | "verified" | "ink";
  size?: "sm" | "md";
  className?: string;
}

const TRACK = "bg-paper-300/70";
const FILL: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  signal: "bg-gradient-to-r from-orange-500 via-orange-400 to-amber-300",
  verified: "bg-gradient-to-r from-emerald-600 via-emerald-400 to-teal-300",
  ink: "bg-gradient-to-r from-slate-500 to-slate-300",
};

export function ProgressBar({
  percent,
  tone = "signal",
  size = "md",
  className = "",
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const height = size === "sm" ? "h-1.5" : "h-2.5";
  return (
    <div
      className={`w-full overflow-hidden rounded-full ${TRACK} ${height} ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full ${FILL[tone]} transition-[width] duration-700 ease-out`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
