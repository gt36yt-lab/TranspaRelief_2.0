import { Building2, HeartHandshake, Landmark, Radio, ShieldCheck } from "lucide-react";
import type { AgencyType, DisasterReport } from "../types";

const FRONTLINE_AGENCIES: {
  id: AgencyType;
  label: string;
  role: string;
  icon: typeof Landmark;
  tone: string;
}[] = [
  {
    id: "LGU",
    label: "LGUs",
    role: "Barangay and municipal rapid response, household verification, and on-site relief distribution.",
    icon: Landmark,
    tone: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  },
  {
    id: "CDRRMO",
    label: "CDRRMO",
    role: "Hazard telemetry, signal alerts, evacuation, and emergency operations.",
    icon: Radio,
    tone: "border-sky-300/30 bg-sky-300/10 text-sky-100",
  },
  {
    id: "DSWD",
    label: "DSWD",
    role: "Social welfare validation, Family Food Packs (FFPs), AICS, and DROMIC alignment.",
    icon: HeartHandshake,
    tone: "border-emerald-300/30 bg-emerald-300/10 text-emerald-100",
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
    <section aria-labelledby="agency-coordination-heading" className="rounded-2xl border border-white/10 bg-[#111B2B] p-4 shadow-lg sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-orange-200">Frontline interagency collaboration</p>
          <h2 id="agency-coordination-heading" className="mt-1 font-display text-xl font-bold text-white">Coordinating Agencies</h2>
        </div>
        <p className="text-[10px] text-slate-400">Select an agency to filter attributed disaster reports.</p>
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
              className={`agency-card group min-h-32 rounded-xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-200/40 ${agency.tone} ${active ? "ring-2 ring-orange-300/60" : ""}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-display text-base font-bold">
                  <Icon aria-hidden="true" className="agency-card-icon h-4 w-4" />
                  {agency.label}
                </span>
                <span className="rounded-full border border-current/20 bg-black/15 px-2 py-1 font-mono text-[10px] font-bold tabular-nums">
                  {operationCount} open {operationCount === 1 ? "operation" : "operations"}
                </span>
              </span>
              <span className="mt-3 block text-xs leading-relaxed text-slate-200">{agency.role}</span>
            </button>
          );
        })}
      </div>

      <details className="mt-4 border-t border-white/10 pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-orange-200" />
          Coordinating System Participants
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {["Provincial DRRMO", "Municipal DRRMO", "NDRRMC", "OCD (Office of Civil Defense)"].map((participant) => (
            <span key={participant} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-medium text-slate-200">
              <Building2 aria-hidden="true" className="h-3 w-3 text-slate-400" />
              {participant}
            </span>
          ))}
        </div>
      </details>
    </section>
  );
}
