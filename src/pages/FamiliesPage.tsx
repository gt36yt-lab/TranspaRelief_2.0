import { useMemo, useState } from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { FamilyCard } from "../components/families/FamilyCard";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";
import { getIslandGroupForRegion, normalizeRegionLabel } from "../data/philippineLocations";
import { formatUrgencyLabel, normalizeUrgencyValue, URGENCY_LEVELS } from "../lib/urgency";
import { AGENCY_TYPES, type AgencyType, type Family } from "../types";
import { useSearchParams } from "react-router-dom";
import { DataScopeFilterBar, type DataScope, type ScopeLocation } from "../components/DataScopeFilterBar";
import { useDisasters } from "../context/DisasterContext";
import { sortFamiliesByUrgency } from "../lib/familyUrgency";

type FulfillmentFilter = "all" | "queue" | "received";

function hasReceivedRelief(family: Family) {
  return ["delivered", "distributed", "claimed_verified"].includes(String(family.deliveryStatus));
}

function isAwaitingRelief(family: Family) {
  return !hasReceivedRelief(family)
    && family.verificationStatus !== "rejected"
    && (family.deliveryStatus === "pending"
      || family.deliveryStatus === "in_transit"
      || family.verificationStatus === "unverified");
}

export default function FamiliesPage() {
  const { families } = useFamilyRegistry();
  const { disasters: disasterReports } = useDisasters();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAgency = searchParams.get("agency");
  const initialDisaster = searchParams.get("disaster") ?? "";
  const [scope, setScope] = useState<DataScope>(initialDisaster ? "specific" : "general");
  const [scopeDisasterId, setScopeDisasterId] = useState(initialDisaster);
  const [scopeLocation, setScopeLocation] = useState<ScopeLocation>("all");
  const [agencyFilter, setAgencyFilter] = useState<AgencyType | "all">(
    () => AGENCY_TYPES.find((agency) => agency === initialAgency) ?? "all",
  );
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<PsgcLocationSelection>({
    islandGroup: "all",
    region: "",
    province: "",
    cityMunicipality: "",
    barangay: "",
  });
  const [urgency, setUrgency] = useState<string>("all");
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentFilter>("all");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [page, setPage] = useState(1);
  const scopeDisaster = disasterReports.find((report) => report.id === scopeDisasterId);
  const scopeFamilies = useMemo(() => {
    if (scope !== "specific") return families;
    if (!scopeDisaster) return [];
    return families.filter((family) => {
      const familyDisaster = family.disasterName.trim().toLocaleLowerCase("en");
      if (familyDisaster !== scopeDisaster.title.trim().toLocaleLowerCase("en")
        && familyDisaster !== scopeDisaster.id.trim().toLocaleLowerCase("en")) return false;
      if (scopeLocation === "city") {
        return family.cityMunicipality?.trim().toLocaleLowerCase("en") === scopeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
          && family.province?.trim().toLocaleLowerCase("en") === scopeDisaster.province.trim().toLocaleLowerCase("en");
      }
      if (scopeLocation.startsWith("barangay:")) {
        return family.barangay.trim().toLocaleLowerCase("en")
          === scopeLocation.slice("barangay:".length).trim().toLocaleLowerCase("en");
      }
      return true;
    });
  }, [families, scope, scopeDisaster, scopeLocation]);

  const activeFilters = [
    query.trim() ? `Search: ${query.trim()}` : "",
    location.islandGroup !== "all" ? location.islandGroup : "",
    location.region,
    location.province,
    location.cityMunicipality,
    location.barangay,
    urgency !== "all" ? formatUrgencyLabel(urgency as typeof URGENCY_LEVELS[number]) : "",
    agencyFilter !== "all" ? agencyFilter : "",
    fulfillmentFilter === "queue" ? "On queue / pending delivery" : "",
    fulfillmentFilter === "received" ? "Already received relief goods" : "",
  ].filter(Boolean);

  function clearFilters() {
    setPage(1);
    setQuery("");
    setLocation({ islandGroup: "all", region: "", province: "", cityMunicipality: "", barangay: "" });
    setUrgency("all");
    setAgencyFilter("all");
    setFulfillmentFilter("all");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("agency");
    setSearchParams(nextParams, { replace: true });
  }

  const filtered = useMemo(() => sortFamiliesByUrgency(scopeFamilies.filter((f) => {
      if (location.islandGroup !== "all"
        && (f.islandGroup ?? getIslandGroupForRegion(f.region)) !== location.islandGroup) return false;
      if (location.regionPsgcCode && f.regionPsgcCode
        ? f.regionPsgcCode !== location.regionPsgcCode
        : location.region && normalizeRegionLabel(f.region) !== normalizeRegionLabel(location.region)) return false;
      if (location.provincePsgcCode && f.provincePsgcCode
        ? f.provincePsgcCode !== location.provincePsgcCode
        : location.province && f.province?.toLocaleLowerCase("en") !== location.province.toLocaleLowerCase("en")) return false;
      if (location.cityPsgcCode && f.cityPsgcCode
        ? f.cityPsgcCode !== location.cityPsgcCode
        : location.cityMunicipality && f.cityMunicipality?.toLocaleLowerCase("en") !== location.cityMunicipality.toLocaleLowerCase("en")) return false;
      if (location.barangay && f.barangay.toLocaleLowerCase("en") !== location.barangay.toLocaleLowerCase("en")) return false;
      if (urgency !== "all" && normalizeUrgencyValue(f.urgency) !== urgency) return false;
      if (agencyFilter !== "all") {
        const involvedAgencies = [
          f.verifiedByAgency ?? "LGU",
          f.latestNeedsAssessment?.assessedByAgency,
          ...(f.latestNeedsAssessment?.coVerifiedByAgencies ?? []),
        ];
        if (!involvedAgencies.includes(agencyFilter)) return false;
      }
      const searchQuery = query.trim().toLowerCase();
      if (searchQuery && !`${f.alias} ${f.id} ${f.barangay} ${f.cityMunicipality} ${f.province} ${f.region}`.toLowerCase().includes(searchQuery)) {
        return false;
      }
      return true;
    })), [agencyFilter, location, query, scopeFamilies, urgency]);

    const queueCount = filtered.filter(isAwaitingRelief).length;
    const receivedCount = filtered.filter(hasReceivedRelief).length;
    const fulfillmentFamilies = useMemo(() => {
      if (fulfillmentFilter === "queue") return sortFamiliesByUrgency(filtered.filter(isAwaitingRelief));
      if (fulfillmentFilter === "received") return sortFamiliesByUrgency(filtered.filter(hasReceivedRelief));
      return filtered;
    }, [filtered, fulfillmentFilter]);

  const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(fulfillmentFamilies.length / pageSize));
  const visiblePage = Math.min(page, pageCount);
    const pageFamilies = fulfillmentFamilies.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="max-w-2xl">
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
        Family Registry
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-ink-950">
          Micro-level breakdown, by household
        </h1>
        <p className="mt-2 text-sm text-khaki-700">
          Every family is shown by a privacy-friendly alias, never a name.
          Contributions are directed to verified disaster campaigns, not individual households.
        </p>
      </div>

      <div className="mt-6">
        <DataScopeFilterBar
          disasters={disasterReports}
          scope={scope}
          selectedDisasterId={scopeDisasterId}
          selectedLocation={scopeLocation}
          onScopeChange={(nextScope) => {
            setScope(nextScope);
            setScopeLocation("all");
            setLocation({ islandGroup: "all", region: "", province: "", cityMunicipality: "", barangay: "" });
            setPage(1);
            const nextParams = new URLSearchParams(searchParams);
            if (nextScope === "general") nextParams.delete("disaster");
            else if (scopeDisasterId) nextParams.set("disaster", scopeDisasterId);
            setSearchParams(nextParams, { replace: true });
          }}
          onDisasterChange={(id) => {
            setScopeDisasterId(id);
            setScopeLocation("all");
            setLocation({ islandGroup: "all", region: "", province: "", cityMunicipality: "", barangay: "" });
            setPage(1);
            const nextParams = new URLSearchParams(searchParams);
            if (id) nextParams.set("disaster", id);
            else nextParams.delete("disaster");
            setSearchParams(nextParams, { replace: true });
          }}
          onLocationChange={(nextLocation) => {
            setScopeLocation(nextLocation);
            setPage(1);
          }}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter households by relief fulfillment">
        {([
          { id: "all", label: "All Affected Families", count: filtered.length },
          { id: "queue", label: "On Queue / Pending Delivery", count: queueCount },
          { id: "received", label: "Already Received Relief Goods", count: receivedCount },
        ] as const).map((item) => (
          <button
            key={item.id}
            id={`families-fulfillment-${item.id}`}
            type="button"
            role="tab"
            aria-selected={fulfillmentFilter === item.id}
            onClick={() => {
              setFulfillmentFilter(item.id);
              setPage(1);
            }}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              fulfillmentFilter === item.id
                ? "border-slate-900 bg-slate-900 !text-white"
                : "border-stone-300 bg-white !text-slate-800 hover:bg-stone-100"
            }`}
          >
            {item.label}
            <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${fulfillmentFilter === item.id ? "bg-white/15 !text-white" : "bg-stone-100 !text-slate-700"}`}>
              {item.count}
            </span>
          </button>
        ))}
      </div>

      <div className="sticky top-[88px] z-30 -mx-4 mt-8 border-y border-[#E4DDD0] bg-[#F6F1E7]/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#D6CEC0] bg-[#FCF9F2] px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-orange-300/60 hover:bg-[#F0EBE0]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#C2410C]" />
            {filtersOpen ? "Hide filters" : "Show filters"}
            <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] text-orange-950">{activeFilters.length}</span>
          </button>
          {activeFilters.length > 0 && (
            <>
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1">
                {activeFilters.map((filter, index) => <span key={`${filter}-${index}`} className="shrink-0 rounded-full border border-orange-300/20 bg-orange-300/10 px-2.5 py-1 text-[10px] text-orange-100">{filter}</span>)}
              </div>
              <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-100 hover:text-[#0F172A]">
                <RotateCcw className="h-3 w-3" /> Clear all
              </button>
            </>
          )}
        </div>
      </div>

      {filtersOpen && <div className="mt-3 space-y-3 rounded-2xl border border-paper-300 bg-paper-50 p-4 shadow-sm transition-all duration-200 sm:p-5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-khaki-500" />
          <input
            type="text"
            placeholder="Search household or location…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm text-ink-950 placeholder:text-khaki-500 focus:border-signal-500"
          />
        </div>
        <PsgcLocationPicker value={location} onChange={(nextLocation) => { setLocation(nextLocation); setPage(1); }} allowAll />
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={urgency}
            onChange={(event) => { setUrgency(event.target.value); setPage(1); }}
            aria-label="Filter by urgency"
            className="rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-950 focus:border-signal-500"
          >
            <option value="all">All urgency levels</option>
            {URGENCY_LEVELS.map((level) => <option key={level} value={level}>{formatUrgencyLabel(level)}</option>)}
          </select>
          <select
            value={agencyFilter}
            onChange={(event) => {
              const nextAgency = event.target.value as AgencyType | "all";
              setAgencyFilter(nextAgency);
              setPage(1);
              const nextParams = new URLSearchParams(searchParams);
              if (nextAgency === "all") nextParams.delete("agency");
              else nextParams.set("agency", nextAgency);
              setSearchParams(nextParams, { replace: true });
            }}
            aria-label="Filter by coordinating agency"
            className="rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-950 focus:border-signal-500"
          >
            <option value="all">All coordinating agencies</option>
            {AGENCY_TYPES.map((agency) => <option key={agency} value={agency}>{agency}</option>)}
          </select>
          <span className="ml-auto font-mono text-xs text-khaki-600">{filtered.length} of {scopeFamilies.length} scoped families · urgency-first</span>
        </div>
      </div>}

      {fulfillmentFamilies.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-dashed border-white/15 bg-white/5 px-5 py-10 text-center" role="tabpanel" aria-labelledby={`families-fulfillment-${fulfillmentFilter}`}>
          <Search className="mx-auto h-6 w-6 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-100">
            {fulfillmentFilter === "queue"
              ? "No households are waiting for relief delivery"
              : fulfillmentFilter === "received"
                ? "No households have received relief goods in this view"
                : "No families match those filters"}
          </p>
          <p className="mt-1 text-xs text-slate-400">Clear filters or widen the location and urgency search.</p>
          {activeFilters.length > 0 && <button type="button" onClick={clearFilters} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500"><RotateCcw className="h-3.5 w-3.5" /> Clear all filters</button>}
        </div>
      ) : (
        <>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="tabpanel" aria-labelledby={`families-fulfillment-${fulfillmentFilter}`}>
          {pageFamilies.map((f) => (
            <FamilyCard key={f.id} family={f} />
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-xs text-khaki-600">Page {visiblePage} of {pageCount} · {pageSize} households per page</p>
          <div className="flex gap-2">
            <button type="button" disabled={visiblePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="min-h-10 rounded-full border border-paper-300 px-4 text-xs font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-50">Previous</button>
            <button type="button" disabled={visiblePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} className="min-h-10 rounded-full border border-paper-300 px-4 text-xs font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-50">Next</button>
          </div>
        </div>
        </>
      )}
    </div>
  );
}
