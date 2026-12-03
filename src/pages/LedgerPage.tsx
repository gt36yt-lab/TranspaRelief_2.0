import { useMemo, useState } from "react";
import { Radio, Search, X } from "lucide-react";
import { ledgerEntries } from "../data/mockData";
import { formatDate, formatPhp } from "../lib/format";
import { LedgerEntryRow } from "../components/ledger/LedgerFeed";
import { useDonations } from "../context/DonationContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { ReceiptProofViewer } from "../components/relief/ReceiptProofViewer";
import { formatPhilippineLocation } from "../data/philippineLocations";
import { useDisasters } from "../context/DisasterContext";
import { Link, useSearchParams } from "react-router-dom";
import { getReliefSourceLabel } from "../lib/agencies";
import { AGENCY_TYPES, type AgencyType } from "../types";
import { getDisasterTrackedFunding, getWholeSystemAllocationEntries } from "../utils/wholeSystemAllocation";
import { illustrativeLedgerOutflows } from "../data/illustrativeDisasterRecords";
import { DataScopeFilterBar, type DataScope, type ScopeLocation } from "../components/DataScopeFilterBar";

type Filter = "all" | "inflow" | "outflow";
type TransactionScope = "all" | "general_pool" | "specific";
const GENERAL_POOL_FILTER = "general_pool";
const GENERAL_POOL_LABEL = "Nationwide Disaster Response Fund (General Pool)";

export default function LedgerPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDisaster = searchParams.get("disaster") ?? "";
  const [scope, setScope] = useState<DataScope>(initialDisaster ? "specific" : "general");
  const [scopeDisasterId, setScopeDisasterId] = useState(initialDisaster);
  const [scopeLocation, setScopeLocation] = useState<ScopeLocation>("all");
  const [transactionScope, setTransactionScope] = useState<TransactionScope>(initialDisaster ? "specific" : "all");
  const initialAgency = searchParams.get("agency");
  const [agencyFilter, setAgencyFilter] = useState<AgencyType | "all">(
    () => AGENCY_TYPES.find((agency) => agency === initialAgency) ?? "all",
  );
  const [calamitySearch, setCalamitySearch] = useState("");
  const [page, setPage] = useState(1);
  const { donations } = useDonations();
  const { disasters } = useDisasters();
  const { families, reliefAllocations } = useFamilyRegistry();
  const normalizedSearch = calamitySearch.trim().toLocaleLowerCase("en");
  const searchMatchingDisasters = normalizedSearch
    ? disasters.filter((disaster) =>
        [disaster.title, disaster.cityMunicipality, disaster.province, disaster.region]
          .some((value) => value.toLocaleLowerCase("en").includes(normalizedSearch)),
      )
    : [];
  const searchSelectedDisaster = searchMatchingDisasters.length === 1
    ? searchMatchingDisasters[0]
    : undefined;
  const activeCalamityId = transactionScope === "general_pool"
    ? GENERAL_POOL_FILTER
    : transactionScope === "specific"
      ? scopeDisasterId || searchSelectedDisaster?.id || "no_selection"
      : "all";
  const activeDisaster = disasters.find((disaster) => disaster.id === activeCalamityId);
  const activeCalamityName = activeCalamityId === GENERAL_POOL_FILTER
    ? GENERAL_POOL_LABEL
    : activeDisaster?.title ?? "Selected calamity";
  const searchSelectsActiveDisaster = Boolean(searchSelectedDisaster && searchSelectedDisaster.id === activeCalamityId);

  const publicDonations = useMemo(
    () => donations.map((donation) =>
      donation.donorPublic === false ? { ...donation, donorAlias: "Anonymous Donor" } : donation,
    ),
    [donations],
  );
  const systemAutoAllocations = useMemo(() => getWholeSystemAllocationEntries(donations), [donations]);
  const sorted = useMemo(
    () =>
      [...ledgerEntries, ...illustrativeLedgerOutflows, ...publicDonations, ...systemAutoAllocations].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      ),
    [publicDonations, systemAutoAllocations],
  );

  function familyMatchesActiveCalamity(familyId: string) {
    if (activeCalamityId === "all") return true;
    if (!activeDisaster) return false;
    const family = families.find((record) => record.id.toUpperCase() === familyId.toUpperCase());
    const sameCampaign = family?.disasterName.trim().toLocaleLowerCase("en")
      === activeDisaster.title.trim().toLocaleLowerCase("en");
    if (!sameCampaign || !family) return false;
    if (scopeLocation === "city") {
      return family.cityMunicipality?.trim().toLocaleLowerCase("en") === activeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
        && family.province?.trim().toLocaleLowerCase("en") === activeDisaster.province.trim().toLocaleLowerCase("en");
    }
    return scopeLocation === "all" || family.barangay.trim().toLocaleLowerCase("en")
      === scopeLocation.slice("barangay:".length).trim().toLocaleLowerCase("en");
  }

  function entryMatchesActiveCalamity(entry: (typeof sorted)[number]) {
    if (activeCalamityId === "all") return true;

    if (activeCalamityId === GENERAL_POOL_FILTER) {
      if (entry.type === "inflow") {
        return entry.destination === "general_fund" && !entry.disasterId && !entry.familyId;
      }
      return entry.type === "system_auto_allocation" && entry.allocation.unallocatedPhp > 0;
    }

    if (!activeDisaster) return false;
    if (entry.type === "outflow" && entry.disasterId === activeDisaster.id) return true;
    const normalizedTitle = activeDisaster.title.trim().toLocaleLowerCase("en");
    if (entry.type === "system_auto_allocation") {
      return entry.allocation.allocations.some((share) => share.disasterId === activeDisaster.id);
    }
    if (entry.type === "inflow") {
      const family = entry.familyId
        ? families.find((record) => record.id.toUpperCase() === entry.familyId?.toUpperCase())
        : undefined;
      return entry.disasterId === activeDisaster.id
        || entry.wholeSystemAllocation?.allocations.some((share) => share.disasterId === activeDisaster.id) === true
        || family?.disasterName.trim().toLocaleLowerCase("en") === normalizedTitle
        || entry.destination.trim().toLocaleLowerCase("en") === normalizedTitle
        || entry.destination === activeDisaster.id;
    }

    const normalizedProvince = activeDisaster.province.trim().toLocaleLowerCase("en");
    const sameProvince = entry.province?.trim().toLocaleLowerCase("en") === normalizedProvince;
    const sameCity = sameProvince
      && entry.cityMunicipality?.trim().toLocaleLowerCase("en")
        === activeDisaster.cityMunicipality.trim().toLocaleLowerCase("en");
    const sharesAffectedBarangay = sameProvince
      && entry.barangaysServed.some((barangay) =>
        activeDisaster.barangaysAffected.some(
          (affected) => affected.trim().toLocaleLowerCase("en") === barangay.trim().toLocaleLowerCase("en"),
        ),
      );
    return entry.purpose.toLocaleLowerCase("en").includes(normalizedTitle)
      || sameCity
      || sharesAffectedBarangay;
  }

  function entryMatchesScopeLocation(entry: (typeof sorted)[number]) {
    if (transactionScope !== "specific" || scopeLocation === "all" || !activeDisaster) return true;
    if (entry.type === "system_auto_allocation") return scopeLocation === "city";
    if (entry.type === "outflow") {
      if (scopeLocation === "city") {
        return entry.cityMunicipality?.trim().toLocaleLowerCase("en") === activeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
          && entry.province?.trim().toLocaleLowerCase("en") === activeDisaster.province.trim().toLocaleLowerCase("en");
      }
      return entry.barangaysServed.some((barangay) =>
        barangay.trim().toLocaleLowerCase("en") === scopeLocation.slice("barangay:".length).trim().toLocaleLowerCase("en"),
      );
    }
    if (entry.familyId) {
      const family = families.find((record) => record.id.toUpperCase() === entry.familyId?.toUpperCase());
      if (family) {
        return scopeLocation === "city"
          ? family.cityMunicipality?.trim().toLocaleLowerCase("en") === activeDisaster.cityMunicipality.trim().toLocaleLowerCase("en")
            && family.province?.trim().toLocaleLowerCase("en") === activeDisaster.province.trim().toLocaleLowerCase("en")
          : family.barangay.trim().toLocaleLowerCase("en") === scopeLocation.slice("barangay:".length).trim().toLocaleLowerCase("en");
      }
    }
    if (entry.disasterId === activeDisaster.id || entry.destination === activeDisaster.title) {
      return scopeLocation === "city"
        || entry.destination.toLocaleLowerCase("en").includes(scopeLocation.slice("barangay:".length).toLocaleLowerCase("en"));
    }
    return false;
  }

  function entryMatchesSearch(entry: (typeof sorted)[number]) {
    if (!normalizedSearch || searchSelectsActiveDisaster) return true;
    const linkedFamily = entry.type === "inflow" && entry.familyId
      ? families.find((family) => family.id.toUpperCase() === entry.familyId?.toUpperCase())
      : undefined;
    const relatedDisaster = entry.type === "inflow" && entry.disasterId
      ? disasters.find((disaster) => disaster.id === entry.disasterId)
      : undefined;
    const searchableFields = [
      entry.txHash,
      entry.type === "inflow" ? entry.destination : "",
      entry.type === "inflow" ? entry.donorAlias : "",
      entry.type === "outflow" ? entry.vendor : "",
      entry.type === "outflow" ? entry.purpose : "",
      entry.type === "outflow" ? entry.cityMunicipality : "",
      entry.type === "outflow" ? entry.province : "",
      entry.type === "outflow" ? entry.region : "",
      entry.type === "outflow" ? entry.barangaysServed.join(" ") : "",
      linkedFamily?.disasterName,
      linkedFamily?.cityMunicipality,
      linkedFamily?.province,
      linkedFamily?.region,
      relatedDisaster?.title,
      relatedDisaster?.cityMunicipality,
      relatedDisaster?.province,
      relatedDisaster?.region,
      entry.type === "system_auto_allocation"
        ? entry.allocation.allocations.map((share) => share.campaignTitle).join(" ")
        : "",
    ];
    return searchableFields.some((value) => value?.toLocaleLowerCase("en").includes(normalizedSearch));
  }

  function familyMatchesSearch(family: (typeof families)[number]) {
    if (!normalizedSearch || searchSelectsActiveDisaster) return true;
    return [
      family.id,
      family.alias,
      family.disasterName,
      family.cityMunicipality,
      family.province,
      family.region,
      family.barangay,
    ].some((value) => value?.toLocaleLowerCase("en").includes(normalizedSearch));
  }

  const calamityEntryCount = activeCalamityId === "all"
    ? 0
    : sorted.filter((entry) => entryMatchesActiveCalamity(entry)).length;
  const filtered = sorted.filter((e) =>
    (filter === "all" || (filter === "inflow" ? e.type !== "outflow" : e.type === filter))
    && (agencyFilter === "all" || (e.type === "outflow" && (e.fulfillingAgency ?? "LGU") === agencyFilter)),
  ).filter((entry) => entryMatchesActiveCalamity(entry) && entryMatchesScopeLocation(entry) && entryMatchesSearch(entry));
  const allClaimedAllocations = reliefAllocations
    .filter((allocation) => allocation.status === "claimed_verified"
      && (agencyFilter === "all" || allocation.sourceAgency === agencyFilter))
    .sort((first, second) => new Date(second.claimedAt ?? "").getTime() - new Date(first.claimedAt ?? "").getTime());
  const claimedAllocations = allClaimedAllocations
    .filter((allocation) => familyMatchesActiveCalamity(allocation.familyId))
    .filter((allocation) => {
      if (!normalizedSearch || searchSelectsActiveDisaster) return true;
      const family = families.find((record) => record.id.toUpperCase() === allocation.familyId.toUpperCase());
      return family ? familyMatchesSearch(family) : false;
    });
  const visibleClaims = filter === "inflow" ? [] : claimedAllocations;
  const verifiedDeliveries = filter === "inflow" ? [] : families
    .filter((family) => family.deliveryStatus === "delivered" && family.proofOfDelivery)
    .filter((family) => agencyFilter === "all" || family.verifiedByAgency === agencyFilter)
    .filter((family) => familyMatchesActiveCalamity(family.id) && familyMatchesSearch(family))
    .sort((first, second) => new Date(second.proofOfDelivery?.recordedAt ?? "").getTime() - new Date(first.proofOfDelivery?.recordedAt ?? "").getTime());
  const feedItems = [
    ...verifiedDeliveries.map((family) => ({
      kind: "delivery" as const,
      id: `pod-${family.id}`,
      timestamp: family.proofOfDelivery?.recordedAt ?? "",
      family,
    })),
    ...visibleClaims.map((allocation) => ({
      kind: "claim" as const,
      id: allocation.id,
      timestamp: allocation.claimedAt ?? "",
      allocation,
    })),
    ...filtered.map((entry) => ({
      kind: "entry" as const,
      id: entry.id,
      timestamp: entry.timestamp,
      entry,
    })),
  ].sort((first, second) => new Date(second.timestamp).getTime() - new Date(first.timestamp).getTime());
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(feedItems.length / pageSize));
  const visiblePage = Math.min(page, pageCount);
  const currentFeedPage = feedItems.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);
  const pageDeliveries = currentFeedPage.filter((item) => item.kind === "delivery");
  const pageClaims = currentFeedPage.filter((item) => item.kind === "claim");
  const pageEntries = currentFeedPage.filter((item) => item.kind === "entry");

  const totalInflow = filtered
    .filter((e) => e.type === "inflow")
    .reduce((s, e) => s + e.phpEquivalent, 0);
  const totalOutflow = filtered
    .filter((e) => e.type === "outflow")
    .reduce((s, e) => s + e.phpAmount, 0)
    + visibleClaims.reduce((sum, allocation) => sum + allocation.allocatedAmountPhp, 0);
  const openCampaigns = disasters.filter((report) =>
    report.status === "Verified" || report.status === "Active Response" || report.status === "Recovery",
  );
  const visibleCampaigns = transactionScope === "specific" && activeDisaster
    ? [activeDisaster]
    : openCampaigns;

  function clearCalamityFilter() {
    setTransactionScope("all");
    setScope("general");
    setScopeDisasterId("");
    setScopeLocation("all");
    setCalamitySearch("");
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("disaster");
    setSearchParams(nextParams, { replace: true });
  }

  function chooseScopeDisaster(disasterId: string) {
    setScopeDisasterId(disasterId);
    setScopeLocation("all");
    setTransactionScope("specific");
    setCalamitySearch("");
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (disasterId) nextParams.set("disaster", disasterId);
    else nextParams.delete("disaster");
    setSearchParams(nextParams, { replace: true });
  }

  function changePageScope(nextScope: DataScope) {
    setScope(nextScope);
    setTransactionScope(nextScope === "specific" ? "specific" : "all");
    setPage(1);
    if (nextScope === "specific" && !scopeDisasterId) {
      setScopeDisasterId(openCampaigns[0]?.id ?? disasters[0]?.id ?? "");
    }
    const nextParams = new URLSearchParams(searchParams);
    if (nextScope === "specific") {
      const selectedId = scopeDisasterId || openCampaigns[0]?.id || disasters[0]?.id;
      if (selectedId) nextParams.set("disaster", selectedId);
    } else {
      nextParams.delete("disaster");
    }
    setSearchParams(nextParams, { replace: true });
  }

  function changeTransactionScope(nextScope: TransactionScope) {
    setTransactionScope(nextScope);
    const nextPageScope: DataScope = nextScope === "specific" ? "specific" : "general";
    setScope(nextPageScope);
    if (nextScope === "specific" && !scopeDisasterId) {
      setScopeDisasterId(openCampaigns[0]?.id ?? disasters[0]?.id ?? "");
    }
    if (nextScope !== "specific") setScopeLocation("all");
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextScope === "specific") {
      const selectedId = scopeDisasterId || openCampaigns[0]?.id || disasters[0]?.id;
      if (selectedId) nextParams.set("disaster", selectedId);
    } else {
      nextParams.delete("disaster");
    }
    setSearchParams(nextParams, { replace: true });
  }

  function showAllTransactions() {
    clearCalamityFilter();
    setFilter("all");
    setAgencyFilter("all");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("agency");
    nextParams.delete("disaster");
    setSearchParams(nextParams, { replace: true });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-alert-500/40 bg-alert-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-alert-500">
          <Radio className="h-3 w-3 animate-pulse-dot" /> Live
        </span>
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
          Public audit log
        </span>
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-ink-950">
        The Stellar Ledger Feed
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-khaki-700">
        Review household and disaster-campaign contributions with their regional destination, alongside local supplier disbursements and beneficiary proof.
      </p>
      <p className="mt-2 text-[10px] text-khaki-600">Included supplier and transaction-hash examples are illustrative sample records. New household and disaster campaign entries show their Philippine location when recorded.</p>

      <div className="mt-5">
        <DataScopeFilterBar
          disasters={disasters}
          scope={scope}
          selectedDisasterId={scopeDisasterId}
          selectedLocation={scopeLocation}
          onScopeChange={changePageScope}
          onDisasterChange={chooseScopeDisaster}
          onLocationChange={(location) => {
            setScopeLocation(location);
            setPage(1);
          }}
        />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50/80 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
          <div className="font-mono text-[10px] uppercase tracking-widest text-emerald-900">
            Total inflow
          </div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-ink-950">
            {formatPhp(totalInflow)}
          </div>
        </div>
        <div className="rounded-xl border-2 border-amber-700 bg-amber-50/80 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
          <div className="font-mono text-[10px] uppercase tracking-widest text-amber-900">
            Total outflow
          </div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-ink-950">
            {formatPhp(totalOutflow)}
          </div>
        </div>
      </div>

      <div className="mt-5 inline-flex flex-wrap gap-1 rounded-full border border-paper-300 bg-paper-100 p-1" aria-label="Ledger data scope">
        {([
          ["all", "All Transactions"],
          ["general_pool", "General Nationwide Pool"],
          ["specific", "Specific Calamity"],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={transactionScope === value} onClick={() => changeTransactionScope(value)} className={`min-h-9 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${transactionScope === value ? "bg-ink-950 text-white" : "text-khaki-700 hover:text-ink-950"}`}>
            {label}
          </button>
        ))}
      </div>

      <section className="mt-5 rounded-xl border border-[#0F172A] bg-white p-4 shadow-sm transition-all duration-200 hover:shadow-lg">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 className="font-display text-base font-bold text-ink-950">Disaster campaign coverage</h2><p className="mt-1 text-[10px] text-khaki-600">Regional and provincial campaign tags across Luzon, Visayas, and Mindanao.</p></div>
          <Link to="/donate" className="text-[10px] font-semibold text-signal-700 underline underline-offset-2">Support a campaign</Link>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {visibleCampaigns.map((report) => {
            const campaignFunding = getDisasterTrackedFunding(report, donations, families);
            const isSelected = activeCalamityId === report.id;
            return <article key={report.id} className={`rounded-lg border bg-white p-3 transition-colors ${isSelected ? "border-orange-500 ring-2 ring-orange-300" : "border-[#0F172A] hover:border-signal-500"}`}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setScope("specific");
                  chooseScopeDisaster(report.id);
                }}
                className="block w-full text-left"
              >
                <span className="font-mono text-[9px] uppercase tracking-wide text-khaki-500">{report.islandGroup} · {report.region}</span>
                <span className="mt-1 block text-xs font-semibold text-ink-950">{report.title}</span>
                <span className="mt-1 block text-[10px] text-khaki-600">{report.cityMunicipality}, {report.province} · {report.barangaysAffected.join(", ")}</span>
                <span className="mt-2 block font-mono-num text-[10px] font-semibold text-verified-700">{formatPhp(campaignFunding)} tracked</span>
              </button>
              <Link to={`/donate?disaster=${encodeURIComponent(report.id)}`} className="mt-2 inline-block text-[10px] font-semibold text-signal-700 underline underline-offset-2">
                Support campaign
              </Link>
            </article>;
          })}
          {visibleCampaigns.length === 0 && <p className="text-xs text-khaki-600">No open disaster campaigns.</p>}
        </div>
      </section>

      <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.8fr)]">
        <div>
          <label className="block text-xs font-medium text-ink-950">
            Search calamity, location, or transaction hash
            <span className="relative mt-1.5 block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-khaki-500" />
              <input
                type="text"
                aria-label="Search calamity, city, or transaction hash"
                placeholder="Search calamity, city, or transaction hash..."
                value={calamitySearch}
                onChange={(event) => { setCalamitySearch(event.target.value); setPage(1); }}
                className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-10 text-sm text-ink-950"
              />
              {calamitySearch && (
                <button
                  type="button"
                  aria-label="Clear calamity search"
                  onClick={() => { setCalamitySearch(""); setPage(1); }}
                  className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-khaki-600 hover:bg-paper-200 hover:text-ink-950"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </span>
          </label>
        </div>
        <label className="block text-xs font-medium text-ink-950">
          Coordinating agency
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
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
          >
            <option value="all">All coordinating agencies</option>
            {AGENCY_TYPES.map((agency) => <option key={agency} value={agency}>{agency}</option>)}
          </select>
        </label>
      </div>

      {activeCalamityId !== "all" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-950">
          <span>Viewing: <strong>{activeCalamityName}{scopeLocation === "city" && activeDisaster ? ` · ${activeDisaster.cityMunicipality}, ${activeDisaster.province}` : scopeLocation.startsWith("barangay:") ? ` · ${scopeLocation.slice("barangay:".length)}` : ""}</strong></span>
          <button type="button" onClick={clearCalamityFilter} className="font-semibold underline underline-offset-2 hover:text-orange-700">
            Clear filter
          </button>
        </div>
      )}

      <div className="mt-4 inline-flex rounded-full border border-paper-300 bg-paper-100 p-1">
        {(["all", "inflow", "outflow"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => { setFilter(f); setPage(1); }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
              filter === f ? "bg-ink-950 text-paper-50" : "text-khaki-700 hover:text-ink-950"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {pageDeliveries.map(({ family }) => {
          const proof = family.proofOfDelivery;
          if (!proof) return null;
          const method = proof.method === "receipt_reference"
            ? "Delivery receipt"
            : proof.method === "qr_scan_code" ? "QR scan" : "Photo verification";
          return (
            <article key={`pod-${family.id}`} className="rounded-2xl border border-emerald-500/30 bg-emerald-50/60 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-900">
                    <span aria-hidden="true">✓</span> Verified Proof-of-Delivery (PoD)
                  </span>
                  <h2 className="mt-2 text-sm font-bold text-slate-950">Relief delivery confirmed for {family.alias}</h2>
                  <p className="mt-1 text-xs text-slate-700">{family.id} · {formatPhilippineLocation({ ...family, barangay: family.barangay })} · {method} · {formatDate(proof.recordedAt)}</p>
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-900">Inspectable receipt reference / verification hash</p>
                <code className="mt-1 block break-all font-mono text-xs text-slate-900">{proof.reference}</code>
                <p className="mt-1 text-[10px] text-slate-600">Recorded by {proof.recordedBy}. This browser-local record is intended for public inspection.</p>
              </div>
            </article>
          );
        })}
        {pageClaims.map(({ allocation }) => {
          const family = families.find((record) => record.id.toUpperCase() === allocation.familyId.toUpperCase());
          const location = family
            ? formatPhilippineLocation({ ...family, barangay: family.barangay })
            : allocation.barangay;
          return (
          <article id={`claim-${allocation.id}`} key={allocation.id} className="rounded-lg border border-verified-500/30 bg-verified-500/5 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex rounded-full border border-verified-500/30 bg-verified-500/10 px-2.5 py-1 text-[10px] font-semibold text-verified-700">Claimed &amp; Verified</span>
                <h2 className="mt-2 text-sm font-semibold text-ink-950">Relief package handed over to {allocation.familyAlias}</h2>
                <p className="mt-1 text-xs text-khaki-600">{allocation.familyId} · {location} · {allocation.claimedAt ? formatDate(allocation.claimedAt) : ""}</p>
              </div>
              <span className="font-mono-num text-sm font-semibold text-ink-950">{formatPhp(allocation.allocatedAmountPhp)}</span>
            </div>
            <ul className="mt-3 list-inside list-disc border-t border-paper-200 pt-3 text-xs text-khaki-700">
              {allocation.items.map((item, index) => <li key={`${allocation.id}-item-${index}`}>{item}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-paper-200 pt-3">
              <span className="text-[11px] text-khaki-600">{getReliefSourceLabel(allocation.sourceAgency)} · Recorded by {allocation.sourceName}</span>
              <ReceiptProofViewer allocation={allocation} />
            </div>
          </article>
          );
        })}
        {pageEntries.map(({ entry }) => (
          <LedgerEntryRow key={entry.id} entry={entry} />
        ))}
        {feedItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-paper-300 p-5 text-sm text-khaki-600">
            <p>{activeCalamityId !== "all" && calamityEntryCount === 0
              ? `No ledger transactions are recorded for ${activeCalamityName} yet.`
              : activeCalamityId !== "all"
                ? `No transactions for ${activeCalamityName} match the current filters.`
                : "No ledger entries match the selected type, agency, and search filters."}</p>
            {activeCalamityId !== "all" && (
              <button type="button" onClick={showAllTransactions} className="mt-3 rounded-full bg-ink-950 px-4 py-2 text-xs font-semibold text-white hover:bg-ink-800">
                Show all transactions
              </button>
            )}
          </div>
        )}
      </div>
      {feedItems.length > pageSize && (
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-xs text-khaki-600">Page {visiblePage} of {pageCount} · {pageSize} transactions per page</p>
          <div className="flex gap-2">
            <button type="button" disabled={visiblePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="min-h-10 rounded-full border border-paper-300 px-4 text-xs font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-50">Previous</button>
            <button type="button" disabled={visiblePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} className="min-h-10 rounded-full border border-paper-300 px-4 text-xs font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-50">Next</button>
          </div>
        </div>
      )}

      <p className="mt-6 text-[11px] text-khaki-600">
        Transaction hashes shown include illustrative local records. A
        production deployment must connect this feed to{" "}
        <code className="font-mono">Horizon.Server.payments()</code> for the
        LGU treasury wallet.
      </p>
    </div>
  );
}
