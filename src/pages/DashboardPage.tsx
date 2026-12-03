import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, Map, Radio, RotateCcw, Search, Siren, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AgencyCoordinationPanel } from "../components/AgencyCoordinationPanel";
import { PhilippinesDisasterMap } from "../components/PhilippinesDisasterMap";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";
import { HeroStats } from "../components/dashboard/HeroStats";
import { SummaryColumns } from "../components/dashboard/SummaryColumns";
import { NeedsInventory } from "../components/dashboard/NeedsInventory";
import { ResponsePulse } from "../components/dashboard/ResponsePulse";
import { useDisasters } from "../context/DisasterContext";
import { useSystemGovernance } from "../context/SystemGovernanceContext";
import { formatNumber, formatPhp } from "../lib/format";
import { URGENCY_LEVELS } from "../lib/urgency";
import { getIslandGroupForRegion, normalizeRegionLabel } from "../data/philippineLocations";
import { AGENCY_TYPES, type AgencyType, type DisasterReport, type DisasterStatus, type DisasterType, type IslandGroup, type UrgencyLevel } from "../types";
import { useDonations } from "../context/DonationContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { getDisasterTrackedFunding } from "../utils/wholeSystemAllocation";
import { DataScopeFilterBar, type DataScope, type ScopeLocation } from "../components/DataScopeFilterBar";

type StatusFilter = "all" | DisasterStatus | "State of Calamity";
type DateFilter = "all" | "24h" | "7d" | "30d";

const DISASTER_TYPES: DisasterType[] = [
  "Typhoon",
  "Flood",
  "Earthquake",
  "Volcanic Activity",
  "Landslide",
  "Fire",
  "Drought",
];
const STATUS_FILTERS: StatusFilter[] = [
  "Verified",
  "Active Response",
  "State of Calamity",
  "Pending",
  "Recovery",
  "Closed",
];
const STATUS_TONE: Record<DisasterStatus, string> = {
  Pending: "border-sky-300/30 bg-sky-300/10 text-sky-200",
  Verified: "border-emerald-300/30 bg-emerald-300/10 text-emerald-200",
  Rejected: "border-red-300/30 bg-red-300/10 text-red-200",
  "Active Response": "border-red-300/30 bg-red-300/10 text-red-200",
  Recovery: "border-slate-300/30 bg-slate-300/10 text-slate-200",
  Closed: "border-white/10 bg-white/5 text-slate-400",
};
const SEVERITY_TONE: Record<UrgencyLevel, string> = {
  "Very High Priority": "border-red-600/30 bg-red-50 text-red-700",
  "High Priority": "border-orange-200 bg-orange-50 text-orange-700",
  "Moderate Priority": "border-amber-300/50 bg-amber-50 text-amber-700",
  "Low Priority": "border-emerald-200 bg-emerald-50 text-emerald-700",
};

function formatTimestamp(value: string): string {
  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function matchesRecency(report: DisasterReport, dateFilter: DateFilter): boolean {
  if (dateFilter === "all") return true;
  const updatedAt = new Date(report.lastUpdatedAt).getTime();
  if (!Number.isFinite(updatedAt)) return false;
  const age = Date.now() - updatedAt;
  const maxAge = dateFilter === "24h" ? 24 * 60 * 60 * 1000
    : dateFilter === "7d" ? 7 * 24 * 60 * 60 * 1000
      : 30 * 24 * 60 * 60 * 1000;
  return age >= 0 && age <= maxAge;
}

function includesSearch(report: DisasterReport, query: string): boolean {
  if (!query) return true;
  const searchable = [
    report.title,
    report.region,
    report.province,
    report.cityMunicipality,
    ...report.barangaysAffected,
  ].join(" ").toLowerCase();
  return searchable.includes(query);
}

function isOpenCampaign(report: DisasterReport): boolean {
  return report.status === "Verified"
    || report.status === "Active Response"
    || report.status === "Recovery";
}

function belongsToIslandGroup(report: DisasterReport, group: IslandGroup): boolean {
  return report.islandGroup === group || getIslandGroupForRegion(report.region) === group;
}

export default function DashboardPage() {
  const { disasters } = useDisasters();
  const { inventory } = useSystemGovernance();
  const { donations } = useDonations();
  const { families } = useFamilyRegistry();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAgency = searchParams.get("agency");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<PsgcLocationSelection>({
    islandGroup: "all",
    region: "",
    province: "",
    cityMunicipality: "",
    barangay: "",
  });
  const [disasterType, setDisasterType] = useState<"all" | DisasterType>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [agencyFilter, setAgencyFilter] = useState<AgencyType | null>(
    () => AGENCY_TYPES.find((agency) => agency === initialAgency) ?? null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scope, setScope] = useState<DataScope>("general");
  const [scopeDisasterId, setScopeDisasterId] = useState("");
  const [scopeLocation, setScopeLocation] = useState<ScopeLocation>("all");
  const [showAllCalamities, setShowAllCalamities] = useState(false);
  const [showAllFieldOperations, setShowAllFieldOperations] = useState(false);
  const [islandTab, setIslandTab] = useState<"all" | IslandGroup>("all");
  const scopeDisaster = disasters.find((report) => report.id === scopeDisasterId);

  const filteredBeforeIslandGroup = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return disasters
      .filter((report) => {
        if (!includesSearch(report, normalizedQuery)) return false;
        if (location.regionPsgcCode && report.regionPsgcCode
          ? report.regionPsgcCode !== location.regionPsgcCode
          : location.region && normalizeRegionLabel(report.region) !== normalizeRegionLabel(location.region)) return false;
        if (location.provincePsgcCode && report.provincePsgcCode
          ? report.provincePsgcCode !== location.provincePsgcCode
          : location.province && report.province.toLocaleLowerCase("en") !== location.province.toLocaleLowerCase("en")) return false;
        if (location.cityPsgcCode && report.cityPsgcCode
          ? report.cityPsgcCode !== location.cityPsgcCode
          : location.cityMunicipality && report.cityMunicipality.toLocaleLowerCase("en") !== location.cityMunicipality.toLocaleLowerCase("en")) return false;
        if (location.barangay && !report.barangaysAffected.some((barangay) =>
          barangay.toLocaleLowerCase("en") === location.barangay.toLocaleLowerCase("en"),
        )) return false;
        if (disasterType !== "all" && report.disasterType !== disasterType) return false;
        if (agencyFilter
          && report.reportedByAgency !== agencyFilter
          && !report.verifiedByAgencies?.includes(agencyFilter)
          && !(agencyFilter === "LGU" && !report.reportedByAgency)) return false;
        if (status === "State of Calamity" && !report.stateOfCalamity) return false;
        if (status !== "all" && status !== "State of Calamity" && report.status !== status) return false;
        return matchesRecency(report, dateFilter);
      })
      .sort((first, second) =>
        new Date(second.lastUpdatedAt).getTime() - new Date(first.lastUpdatedAt).getTime(),
      );
  }, [agencyFilter, dateFilter, disasterType, disasters, location, query, status]);

  const filteredDisasters = useMemo(() => {
    const selectedIslandGroup = location.islandGroup;
    return selectedIslandGroup === "all"
      ? filteredBeforeIslandGroup
      : filteredBeforeIslandGroup.filter((report) => belongsToIslandGroup(report, selectedIslandGroup));
  }, [filteredBeforeIslandGroup, location.islandGroup]);

  const selectedDisaster = scope === "specific"
    ? scopeDisaster ?? null
    : filteredDisasters.find((report) => report.id === selectedId)
    ?? filteredDisasters.find((report) =>
      report.status === "Verified" || report.status === "Active Response" || report.status === "Recovery",
    )
    ?? filteredDisasters[0]
    ?? null;
  const scopedDisasters = scope === "specific"
    ? scopeDisaster && (scopeLocation === "all" || scopeLocation === "city"
      || (scopeLocation.startsWith("barangay:")
        && scopeDisaster.barangaysAffected.some((barangay) =>
          barangay.toLocaleLowerCase("en") === scopeLocation.slice("barangay:".length).toLocaleLowerCase("en"),
        )))
      ? [scopeDisaster]
      : []
    : filteredDisasters;

  const activeDisasters = disasters.filter((report) => report.status === "Active Response").length;
  const affectedFamilies = disasters
    .filter((report) => report.status !== "Rejected")
    .reduce((total, report) => total + report.affectedFamiliesCount, 0);
  const nationwideTrackedPool = disasters.reduce(
    (total, report) => total + getDisasterTrackedFunding(report, donations, families),
    0,
  );
  const urgencyRank = (report: DisasterReport) => URGENCY_LEVELS.indexOf(report.severity);
  const activeCampaignReports = scopedDisasters
    .filter(isOpenCampaign)
    .filter((report) => islandTab === "all" || belongsToIslandGroup(report, islandTab))
    .sort((first, second) => urgencyRank(first) - urgencyRank(second)
      || new Date(second.lastUpdatedAt).getTime() - new Date(first.lastUpdatedAt).getTime());
  const visibleCampaignReports = showAllCalamities ? activeCampaignReports : activeCampaignReports.slice(0, 4);
  const matchingCenters = scope === "specific" && scopeDisaster
    ? inventory.centers.filter((center) =>
      center.cityMunicipality.trim().toLocaleLowerCase("en") === scopeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
      && center.province.trim().toLocaleLowerCase("en") === scopeDisaster.province.trim().toLocaleLowerCase("en")
      && (!scopeLocation.startsWith("barangay:")
        || center.barangay.trim().toLocaleLowerCase("en") === scopeLocation.slice("barangay:".length).trim().toLocaleLowerCase("en")),
    )
    : inventory.centers;
  const matchingStock = scope === "specific" && scopeDisaster
    ? inventory.stock.filter((item) =>
      item.cityMunicipality?.trim().toLocaleLowerCase("en") === scopeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
      && item.province?.trim().toLocaleLowerCase("en") === scopeDisaster.province.trim().toLocaleLowerCase("en"),
    )
    : inventory.stock;
  const centerPreview = scope === "specific"
    ? matchingCenters
    : showAllFieldOperations
      ? matchingCenters
      : [...matchingCenters].sort((first, second) => second.evacuees - first.evacuees).slice(0, 3);
  const stockPreview = scope === "specific" || showAllFieldOperations
    ? matchingStock
    : matchingStock.slice(0, 3);

  function selectDisaster(report: DisasterReport) {
    setLocation({
      islandGroup: report.islandGroup,
      region: report.region,
      province: report.province,
      cityMunicipality: report.cityMunicipality,
      barangay: "",
      regionPsgcCode: report.regionPsgcCode,
      provincePsgcCode: report.provincePsgcCode,
      cityPsgcCode: report.cityPsgcCode,
    });
    setSelectedId(report.id);
    setScopeDisasterId(report.id);
  }

  function changeScope(nextScope: DataScope) {
    setScope(nextScope);
    if (nextScope === "specific" && !scopeDisasterId) {
      const firstReport = disasters.find(isOpenCampaign) ?? disasters[0];
      setScopeDisasterId(firstReport?.id ?? "");
      setScopeLocation("all");
    }
  }

  function selectIslandGroup(group: "all" | IslandGroup) {
    setLocation({ islandGroup: group, region: "", province: "", cityMunicipality: "", barangay: "" });
    const firstReport = disasters.find((report) => (group === "all" || belongsToIslandGroup(report, group))
      && (report.status === "Verified" || report.status === "Active Response" || report.status === "Recovery"));
    setSelectedId(firstReport?.id ?? null);
  }

  function clearFilters() {
    setQuery("");
    setLocation({ islandGroup: "all", region: "", province: "", cityMunicipality: "", barangay: "" });
    setDisasterType("all");
    setStatus("all");
    setDateFilter("all");
    setAgencyFilter(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("agency");
    setSearchParams(nextParams, { replace: true });
    setSelectedId(null);
  }

  function selectAgency(agency: AgencyType | null) {
    setAgencyFilter(agency);
    const nextParams = new URLSearchParams(searchParams);
    if (agency) nextParams.set("agency", agency);
    else nextParams.delete("agency");
    setSearchParams(nextParams, { replace: true });
  }

  return (
    <div className="min-h-screen bg-[#0B121E] text-white">
      <header className="relative overflow-hidden border-b border-white/10 bg-gradient-to-br from-[#0B121E] to-[#7C2D12]" style={{ backgroundImage: "linear-gradient(135deg, #0B121E 0%, rgba(154, 52, 18, 0.22) 100%)" }}>
        <div className="contour-rings absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-orange-300/30 bg-orange-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-orange-100">Luzon · Visayas · Mindanao</span>
            <span className="rounded-full border border-[#D94832]/60 bg-[#D94832] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">TranspaRelief — Philippine Disaster Watch &amp; Tracker</span>
          </div>
          <h1 className="mt-4 max-w-4xl font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
            A clearer view of emergencies across the archipelago.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Browse local reports, verification status, areas under calamity declaration, and response updates from participating LGUs.
          </p>
          <div className="mt-4 inline-flex max-w-3xl items-start gap-2 rounded-lg border border-amber-200/20 bg-amber-200/5 px-3 py-2 text-[10px] leading-relaxed text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-200" />
            Seeded events are illustrative scenarios, not official live alerts. Check local government and national agency channels for emergency instructions.
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(scope === "general"
              ? [
                { label: "Total Active Calamities", value: activeDisasters, note: "Active response status", icon: AlertTriangle, tone: "text-alert-700 bg-alert-500/10" },
                { label: "Nationwide Affected Families", value: affectedFamilies, note: "Reported across listed events", icon: Users, tone: "text-ink-800 bg-paper-200" },
                { label: "Tracked Relief Pool", value: formatPhp(nationwideTrackedPool), note: "Campaign-tagged funding", icon: CalendarClock, tone: "text-verified-700 bg-verified-500/10" },
                { label: "Open Evacuation Centers", value: inventory.centers.filter((center) => center.open).length, note: "Across all island groups", icon: Map, tone: "text-signal-700 bg-signal-500/10" },
              ]
              : [
                { label: "Selected Calamity", value: scopeDisaster?.status ?? "Select a calamity", note: scopeDisaster?.id ?? "Specific scope", icon: AlertTriangle, tone: "text-alert-700 bg-alert-500/10" },
                { label: "Affected Families", value: scopeDisaster?.affectedFamiliesCount ?? 0, note: scopeDisaster?.cityMunicipality ?? "Selected town", icon: Users, tone: "text-ink-800 bg-paper-200" },
                { label: "Tracked Relief Pool", value: scopeDisaster ? formatPhp(getDisasterTrackedFunding(scopeDisaster, donations, families)) : formatPhp(0), note: "Campaign-tagged funding", icon: CalendarClock, tone: "text-verified-700 bg-verified-500/10" },
                { label: "Open Local Centers", value: matchingCenters.filter((center) => center.open).length, note: scopeDisaster?.cityMunicipality ?? "Selected town", icon: Map, tone: "text-signal-700 bg-signal-500/10" },
              ]
            ).map((item) => (
              <article key={item.label} className="rounded-xl border border-white/10 bg-[#111B2B] p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-200/20 hover:shadow-[0_12px_30px_rgba(154,52,18,0.12)]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-white">{typeof item.value === "number" ? formatNumber(item.value) : item.value}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{item.note}</p>
                  </div>
                  <span className={`rounded-lg p-2 ${item.tone}`}><item.icon className={`h-4 w-4 ${item.label === "Active Disasters" || item.label === "Areas Under State of Calamity" ? "animate-pulse-dot" : ""}`} /></span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </header>

      <div className="dashboard-content mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <DataScopeFilterBar
          disasters={disasters}
          scope={scope}
          selectedDisasterId={scopeDisasterId}
          selectedLocation={scopeLocation}
          onScopeChange={changeScope}
          onDisasterChange={(id) => {
            setScopeDisasterId(id);
            setScopeLocation("all");
            setSelectedId(id || null);
          }}
          onLocationChange={setScopeLocation}
        />
        <AgencyCoordinationPanel
          disasters={scope === "general" ? disasters : scopedDisasters}
          selectedAgency={agencyFilter}
          onSelectAgency={selectAgency}
        />
        <section aria-label="Public evacuation and warehouse summary" className="rounded-2xl border border-white/15 bg-[#0E1624] p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">Field operations · public summary</p>
              <h2 className="mt-1 font-display text-lg font-bold text-white">Evacuation Centers &amp; Relief Stock</h2>
              <p className="mt-1 text-xs text-slate-300">Read-only browser prototype snapshot. Confirm current availability with local authorities.</p>
            </div>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[10px] font-semibold text-emerald-200">{matchingCenters.filter((center) => center.open).length} open centers</span>
          </div>
          <p className="mt-2 text-[10px] text-slate-400">{scope === "general" ? "Nationwide snapshot" : `${scopeDisaster?.cityMunicipality ?? "Choose a calamity"} · ${scopeDisaster?.region ?? ""} local snapshot`}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div className="grid gap-2 sm:grid-cols-2">
              {centerPreview.map((center) => {
                const occupancy = center.capacity > 0 ? Math.min(100, Math.round(center.evacuees / center.capacity * 100)) : 0;
                return <article key={center.id} className="rounded-xl border border-white/10 bg-[#162033] p-3">
                  <div className="flex items-start justify-between gap-2"><h3 className="text-xs font-semibold text-white">{center.name}</h3><span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${center.open ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200" : "border-slate-400/30 bg-slate-500/15 text-slate-300"}`}>{center.open ? "Open" : "Closed"}</span></div>
                  <p className="mt-1 text-sm text-slate-200">Brgy. {center.barangay} · {center.cityMunicipality}, {center.province} · {center.evacuees} / {center.capacity} evacuees</p>
                  <p className="mt-0.5 text-xs text-slate-400">{center.region} · {center.islandGroup} · Illustrative sample</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${occupancy}%` }} /></div>
                </article>;
              })}
            </div>
            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#162033]">
              {stockPreview.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="text-[11px] text-slate-200">{item.name}<span className="mt-0.5 block text-[9px] text-slate-400">{item.cityMunicipality ? `${item.cityMunicipality}, ${item.province} · ` : ""}{item.region ?? "Nationwide"}{item.isIllustrative ? " · Illustrative sample" : ""}</span></span>
                <span className="shrink-0 font-mono text-xs font-bold text-white">{item.quantity.toLocaleString()} {item.unit}</span>
              </div>)}
            </div>
          </div>
          {scope === "general" && (inventory.centers.length > 3 || inventory.stock.length > 3) && (
            <button type="button" onClick={() => setShowAllFieldOperations((show) => !show)} className="mt-3 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-white/10">
              {showAllFieldOperations ? "Show top 3 centers & warehouses" : "Show all centers & regional warehouses"}
            </button>
          )}
        </section>
        {scope === "general" && <>
        <section aria-label="Disaster search and filters" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-[0_12px_30px_rgba(15,23,42,0.08)]">
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="relative block sm:col-span-2 xl:col-span-1">
              <span className="sr-only">Search disasters and locations</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, province, barangay…" className="w-full rounded-lg border border-white/25 bg-[#0B121E] py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-orange-300" />
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
              Disaster type
              <select value={disasterType} onChange={(event) => setDisasterType(event.target.value as "all" | DisasterType)} className="mt-1 block w-full rounded-lg border border-white/25 bg-[#0B121E] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-white">
                <option className="bg-[#0B121E] text-white" value="all">All types</option>
                {DISASTER_TYPES.map((type) => <option className="bg-[#0B121E] text-white" key={type}>{type}</option>)}
              </select>
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)} className="mt-1 block w-full rounded-lg border border-white/25 bg-[#0B121E] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-white">
                <option className="bg-[#0B121E] text-white" value="all">All</option>
                {STATUS_FILTERS.map((item) => <option className="bg-[#0B121E] text-white" key={item}>{item}</option>)}
              </select>
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
              Date / recency
              <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value as DateFilter)} className="mt-1 block w-full rounded-lg border border-white/25 bg-[#0B121E] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-white">
                <option className="bg-[#0B121E] text-white" value="all">All Dates</option>
                <option className="bg-[#0B121E] text-white" value="24h">Last 24 Hours</option>
                <option className="bg-[#0B121E] text-white" value="7d">Last 7 Days</option>
                <option className="bg-[#0B121E] text-white" value="30d">Last 30 Days</option>
              </select>
            </label>
          </div>
          <div className="mt-3 rounded-xl bg-paper-50 p-3">
            <PsgcLocationPicker value={location} onChange={setLocation} allowAll />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-slate-400">{filteredDisasters.length} of {disasters.length} disaster reports</p>
            <label className="flex items-center gap-2 text-[10px] font-medium text-slate-300">
              Severity legend
              <span className="flex flex-wrap gap-1">
                {URGENCY_LEVELS.map((level) => <span key={level} className={`rounded-full border px-2 py-0.5 ${SEVERITY_TONE[level]}`}>{level}</span>)}
              </span>
            </label>
          </div>
        </section>

        <PhilippinesDisasterMap
          disasters={filteredDisasters}
          islandGroupCounts={filteredBeforeIslandGroup}
          selectedDisaster={selectedDisaster}
          selectedIslandGroup={location.islandGroup}
          onSelectDisaster={selectDisaster}
          onSelectIslandGroup={selectIslandGroup}
        />
        </>}

        {scope === "general" ? <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-orange-200">{agencyFilter ? `Reports involving ${agencyFilter}` : "Nationwide priority queue"}</span>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">Top Priority Active Calamities</h2>
              <p className="mt-1 text-xs text-slate-400">Active response, verified, and recovery campaigns, ordered by urgency. Seed records are illustrative.</p>
            </div>
            <Link to="/admin" className="rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#0B121E]">Agency report access</Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Filter calamities by island group">
            {(["all", "Luzon", "Visayas", "Mindanao"] as const).map((group) => (
              <button key={group} type="button" aria-pressed={islandTab === group} onClick={() => { setIslandTab(group); setShowAllCalamities(false); }} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${islandTab === group ? "border-amber-300 bg-amber-300 text-[#0B121E]" : "border-white/20 text-slate-200 hover:bg-white/10"}`}>
                {group === "all" ? "All Regions" : group}
              </button>
            ))}
          </div>
          {activeCampaignReports.length > 4 && (
            <button type="button" onClick={() => setShowAllCalamities((show) => !show)} className="mt-3 text-xs font-semibold text-amber-300 underline underline-offset-2">
              {showAllCalamities ? "Show top 4 priority calamities" : `View all ${activeCampaignReports.length} active calamities →`}
            </button>
          )}

          {activeCampaignReports.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
              <Search className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-100">No reports match the current filters</p>
              <p className="mt-1 text-xs text-slate-400">Try another location, date range, disaster type, or status.</p>
              <button type="button" onClick={clearFilters} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500"><RotateCcw className="h-3.5 w-3.5" /> Reset filters</button>
            </div>
          ) : (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {visibleCampaignReports.map((report) => {
                const latestSituationUpdate = [...report.updatesLog]
                  .reverse()
                  .find((entry) => entry.changedFields.includes("situation update"));
                const trackedReliefPool = getDisasterTrackedFunding(report, donations, families);
                return (
                  <Link
                    key={report.id}
                    to={`/disaster/${encodeURIComponent(report.id)}`}
                    onClick={() => selectDisaster(report)}
                    className={`block rounded-xl border bg-[#111B2B] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(15,23,42,0.10)] ${selectedDisaster?.id === report.id ? "border-orange-300 ring-1 ring-orange-300/30" : "border-white/10 hover:border-orange-300/60"}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-slate-400">{report.id} · {report.islandGroup} · {report.disasterType}</p>
                        <h3 className="mt-1 font-display text-lg font-bold !text-white">{report.title}</h3>
                        <p className="mt-1 text-xs text-slate-300">{report.cityMunicipality}, {report.province} · {report.region}</p>
                      </div>
                      <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[9px] font-semibold text-slate-800">
                        {report.status === "Pending" ? "Pending verification" : report.status === "Rejected" ? "Rejected" : "Verified"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold ${SEVERITY_TONE[report.severity]}`}>{report.severity}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[9px] font-semibold ${STATUS_TONE[report.status]}`}>
                        {report.status === "Active Response" && <Radio aria-hidden="true" className="h-3 w-3 animate-pulse-dot" />}
                        {report.status}
                      </span>
                      {report.stateOfCalamity && report.status !== "Pending" && report.status !== "Rejected" && <span className="inline-flex items-center gap-1 rounded-full border border-red-400/50 bg-red-500/20 px-2.5 py-1 text-[9px] font-semibold !text-red-200"><Siren aria-hidden="true" className="h-3 w-3 animate-pulse-dot" />State of Calamity</span>}
                      {report.stateOfCalamity && report.status === "Pending" && <span className="rounded-full border border-signal-500/30 bg-signal-500/10 px-2.5 py-1 text-[9px] font-semibold text-signal-700">Declaration pending verification</span>}
                      {report.isSeedData && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[9px] font-semibold text-amber-100">Illustrative scenario</span>}
                    </div>
                    <p className="mt-2 text-[10px] text-slate-300">
                      Reported by {report.reportedByAgency ?? "LGU"}
                      {report.verifiedByAgencies?.length ? ` · Co-verified by ${report.verifiedByAgencies.join(", ")}` : ""}
                    </p>
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-200">{latestSituationUpdate?.summary ?? report.impactSummary}</p>
                    <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-white/10 pt-3 text-[10px] text-slate-300">
                      <span><strong className="text-white">{report.barangaysAffected.length}</strong> barangays · {report.affectedFamiliesCount.toLocaleString("en-PH")} affected families</span>
                      <span>Last updated: {formatTimestamp(report.lastUpdatedAt)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-300">
                      <span>Estimated impact: <strong className="font-semibold !text-white">{formatPhp(report.estimatedImpactPhp)}</strong></span>
                      <span>LGU calamity fund: <strong className="font-semibold !text-white">{report.lguCalamityFundPhp === undefined ? "Not reported" : formatPhp(report.lguCalamityFundPhp)}</strong></span>
                      <span>Tracked relief pool: <strong className="font-semibold text-emerald-300">{formatPhp(trackedReliefPool)}</strong></span>
                    </div>
                    <p className="mt-1 truncate text-[9px] text-slate-400">{report.barangaysAffected.join(" · ")}</p>
                  </Link>
                );
              })}
            </div>
          )}
        </section> : scopeDisaster ? (
          <section className="rounded-2xl border border-amber-300/30 bg-[#111B2B] p-5 shadow-lg sm:p-7">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">Specific calamity report · {scopeDisaster.id}</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-white">{scopeDisaster.title}</h2>
            <p className="mt-1 text-sm text-slate-300">{scopeDisaster.cityMunicipality}, {scopeDisaster.province} · {scopeDisaster.region} · {scopeDisaster.islandGroup}</p>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-200">{scopeDisaster.impactSummary}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Status", scopeDisaster.status],
                ["Affected families", formatNumber(scopeDisaster.affectedFamiliesCount)],
                ["Estimated impact", formatPhp(scopeDisaster.estimatedImpactPhp)],
                ["Tracked relief pool", formatPhp(getDisasterTrackedFunding(scopeDisaster, donations, families))],
              ].map(([label, value]) => <div key={label} className="rounded-lg border border-white/10 bg-white/5 p-3"><p className="text-[9px] uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 text-sm font-bold text-white">{value}</p></div>)}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to={`/families?disaster=${encodeURIComponent(scopeDisaster.id)}`} className="rounded-full bg-amber-300 px-4 py-2.5 text-xs font-bold text-[#0B121E] hover:bg-amber-200">View {scopeDisaster.title} Affected Families</Link>
              <Link to={`/ledger?disaster=${encodeURIComponent(scopeDisaster.id)}`} className="rounded-full border border-white/25 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10">View {scopeDisaster.title} Ledger Transactions</Link>
              <Link to={`/disaster/${encodeURIComponent(scopeDisaster.id)}`} className="rounded-full border border-white/25 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10">Open full disaster report</Link>
            </div>
          </section>
        ) : (
          <p className="rounded-xl border border-dashed border-white/20 p-5 text-sm text-slate-300">Select a calamity to view its specific report.</p>
        )}

        {scope === "general" && <details className="group rounded-xl border border-white/10 bg-[#111B2B]">
          <summary className="cursor-pointer list-none p-4 font-display text-base font-bold text-white marker:hidden">
            <span className="inline-flex items-center gap-2"><span className="rounded-full border border-orange-300/30 bg-orange-500/15 px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest text-orange-100">Operations</span> Open the retained relief operations dashboard</span>
            <span className="mt-1 block text-[10px] font-normal text-slate-400">Preserves the sample fund, needs inventory, response pulse, and Stellar wallet summaries.</span>
          </summary>
          <div className="border-t border-paper-200">
            <HeroStats />
            <ResponsePulse />
            <NeedsInventory />
            <SummaryColumns />
          </div>
        </details>}
      </div>
    </div>
  );
}
