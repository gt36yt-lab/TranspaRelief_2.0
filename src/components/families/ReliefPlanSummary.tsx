import type { ReliefAllocationPlan, ReliefPack } from "../../utils/reliefAllocation";
import { formatPhp } from "../../lib/format";

function getPackQuantityLabel(pack: ReliefPack) {
  if (pack.id === "sanitary-napkin-pack") {
    return `${pack.label} — ${pack.quantity} ${pack.quantity === 1 ? "pack" : "packs"} (1 per female member)`;
  }
  if (pack.id === "maternal-care-pack") {
    return `${pack.label} — ${pack.quantity} ${pack.quantity === 1 ? "kit" : "kits"} (1 per pregnant woman)`;
  }
  return `${pack.quantity} × ${pack.label}`;
}

function PackList({ title, packs, darkSurface }: { title: string; packs: ReliefPack[]; darkSurface: boolean }) {
  if (packs.length === 0) return null;
  return (
    <div>
      <h4 className={`text-[11px] font-semibold ${darkSurface ? "text-white" : "text-[#0F172A]"}`}>{title}</h4>
      <ul className="mt-1 space-y-1">
        {packs.map((pack) => (
          <li key={pack.id} className={`text-[11px] ${darkSurface ? "text-slate-200" : "text-[#334155]"}`}>
            <span className="font-semibold">{getPackQuantityLabel(pack)}</span>
            <span className={darkSurface ? "text-slate-300" : ""}> · {pack.unitPricePhp > 0 ? `${formatPhp(pack.unitPricePhp)} / ${pack.unit}` : `₱TBD / ${pack.unit}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReliefPlanSummary({
  plan,
  contentsLabel = "View Itemized Pack Contents (A–M)",
  darkSurface = false,
}: {
  plan: ReliefAllocationPlan;
  contentsLabel?: string;
  darkSurface?: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-amber-500/40 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-950">
          {plan.waveLabel} • {plan.waveWindow}
        </span>
        <span className={`text-[11px] font-medium ${darkSurface ? "text-slate-200" : "text-[#334155]"}`}>
          {plan.priorityLabel} · {plan.members} household members
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <PackList title="Base Household Kits (1×)" packs={plan.baseHouseholdPacks} darkSurface={darkSurface} />
        <PackList title={`Per-Capita Rations (× ${plan.members} members)`} packs={plan.perCapitaRations} darkSurface={darkSurface} />
        <PackList title="Vulnerable Care Add-Ons" packs={plan.vulnerableCareAddOns} darkSurface={darkSurface} />
      </div>
      <div className="rounded-lg bg-paper-50 px-3 py-2">
        <p className={`text-[10px] font-semibold uppercase tracking-wide ${darkSurface ? "text-white" : "text-[#334155]"}`}>Physical quantity summary</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {plan.physicalSummary.map((item) => <li key={item} className={`text-[11px] ${darkSurface ? "text-slate-200" : "text-[#0F172A]"}`}>{item}</li>)}
        </ul>
      </div>
      <details className="rounded-lg border border-paper-200 bg-white px-3 py-2">
        <summary className={`cursor-pointer text-xs font-semibold ${darkSurface ? "text-white" : "text-[#0F172A]"}`}>{contentsLabel}</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {plan.itemizedContents.map((item) => (
            <div key={`${item.letter}-${item.title}`} className="rounded-md bg-paper-50 p-2">
              <p className={`text-[11px] font-semibold ${darkSurface ? "text-amber-300" : "text-[#0F172A]"}`}>{item.letter}. {item.title} · {item.quantity} {item.unit}{item.quantity === 1 ? "" : "s"}</p>
              <ul className="mt-1 list-inside list-disc">
                {item.contents.map((content) => <li key={content} className={`text-[10px] ${darkSurface ? "text-slate-200" : "text-[#334155]"}`}>{content}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
