import { Building2, HeartHandshake, Landmark, Radio, ShieldCheck } from "lucide-react";
import type { AgencyType, DisasterReport } from "../types";

const FRONTLINE_AGENCIES: {
  id: AgencyType;
  label: string;
  role: string;
  icon: typeof Landmark;
  cardClass: string;
  titleClass: string;
  pillClass: string;
}[] = [
  {
    id: "LGU",
    label: "LGUs",
    role: "Barangay and municipal rapid response, household verification, and on-site relief distribution.",
    icon: Landmark,
    cardClass: "border-[#E6C7B8] bg-[#FFFDF9] hover:border-[#D94832]",
    titleClass: "font-bold text-[#B83A14]",
    pillClass: "border border-[#E6C7B8] bg-[#FDF2EC] text-[#9A3412]",
  },
  {
    id: "CDRRMO",
    label: "CDRRMO",
    role: "Hazard telemetry, signal alerts, evacuation, and emergency operations.",
    icon: Radio,
    cardClass: "border-blue-200 bg-[#F8FAFF] hover:border-blue-500",
    titleClass: "font-bold text-blue-700",
    pillClass: "border border-blue-200 bg-blue-50 text-blue-800",
  },
  {
    id: "DSWD",
    label: "DSWD",
    role: "Social welfare validation, Family Food Packs (FFPs), AICS, and DROMIC alignment.",
    icon: HeartHandshake,
    cardClass: "border-emerald-200 bg-[#F7FCF9] hover:border-emerald-500",
    titleClass: "font-bold text-emerald-700",
    pillClass: "border border-emerald-200 bg-emerald-50 text-emerald-800",
  },
];

function isOpenOperation(report: DisasterReport) {
  return report.status === "Verified"
    || report.status === "Active Response"
    || report.status === "Recovery";
}

function includesAgency(report: DisasterReport, agency: AgencyType) {
  return report.reportedByAgency === agency || report.verifiedByAgencies?.includes(agency) === true;
}

interface AgencyCoordinationPanelProps {
  disasters: DisasterReport[];
  selectedAgency: AgencyType | null;
  onSelectAgency: (agency: AgencyType | null) => void;
}

export function AgencyCoordinationPanel({
  disasters,
  selectedAgency,
  onSelectAgency,
}: AgencyCoordinationPanelProps) {
  return (
    <section aria-labelledby="agency-coordination-heading" className="rounded-2xl border border-[#E5DEC9] bg-[#FAF6EE] p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B83A14]">Frontline interagency collaboration</p>
          <h2 id="agency-coordination-heading" className="mt-1 font-display text-xl font-bold text-[#0F172A]">Coordinating Agencies</h2>
        </div>
        <p className="text-[10px] text-[#475569]">Select an agency to filter attributed disaster reports.</p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {FRONTLINE_AGENCIES.map((agency) => {
          const operationCount = disasters.filter((report) =>
            isOpenOperation(report) && includesAgency(report, agency.id),
          ).length;
          const active = selectedAgency === agency.id;
          const Icon = agency.icon;
          return (
            <button
              key={agency.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectAgency(active ? null : agency.id)}
              className={`agency-card group min-h-32 rounded-xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${agency.cardClass} ${active ? "ring-2 ring-[#D94832]/40" : ""}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-2 font-display text-base font-semibold ${agency.titleClass}`}>
                  <Icon aria-hidden="true" className={`agency-card-icon h-4 w-4 ${agency.titleClass}`} />
                  {agency.label}
                </span>
                <span className={`rounded-full px-2 py-1 font-mono text-[10px] font-bold tabular-nums ${agency.pillClass}`}>
                  {operationCount} open {operationCount === 1 ? "operation" : "operations"}
                </span>
              </span>
              <span className="agency-card-description mt-3 block text-xs leading-relaxed text-[#334155]">{agency.role}</span>
            </button>
          );
        })}
      </div>

      <details className="mt-4 border-t border-[#E5DEC9] pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#334155]">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#B83A14]" />
          Coordinating System Participants
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {["Provincial DRRMO", "Municipal DRRMO", "NDRRMC", "OCD (Office of Civil Defense)"].map((participant) => (
            <span key={participant} className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DEC9] bg-white/70 px-3 py-1.5 text-[10px] font-medium text-[#334155]">
              <Building2 aria-hidden="true" className="h-3 w-3 text-[#475569]" />
              {participant}
            </span>
          ))}
        </div>
      </details>
    </section>
  );
}
