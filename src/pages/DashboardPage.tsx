import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, MapPin, Radio, Users } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { PhilippinesDisasterMap } from "../components/PhilippinesDisasterMap";
import { useDisasters } from "../context/DisasterContext";
import { useFocusMode } from "../context/FocusModeContext";
import { useDonations } from "../context/DonationContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { formatNumber, formatPhp } from "../lib/format";
import { URGENCY_LEVELS } from "../lib/urgency";
import { getIslandGroupForRegion } from "../data/philippineLocations";
import type { DisasterReport, IslandGroup } from "../types";
import { getDisasterTrackedFunding } from "../utils/wholeSystemAllocation";

const ISLAND_GROUPS: IslandGroup[] = ["Luzon", "Visayas", "Mindanao"];

function isOpenCampaign(report: DisasterReport): boolean {
  return report.status === "Verified"
    || report.status === "Active Response"
    || report.status === "Recovery";
}

function urgencyRank(report: DisasterReport): number {
  return URGENCY_LEVELS.indexOf(report.severity);
}

function islandGroup(report: DisasterReport): IslandGroup {
  return report.islandGroup ?? getIslandGroupForRegion(report.region);
}

export default function DashboardPage() {
  const { disasters } = useDisasters();
  const { donations } = useDonations();
  const { families } = useFamilyRegistry();
  const { enterFocusMode, focusedDisasterId } = useFocusMode();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIslandGroup, setSelectedIslandGroup] = useState<"all" | IslandGroup>("all");
  const [showAllDisasters, setShowAllDisasters] = useState(false);
  const [showCampaignCoverage, setShowCampaignCoverage] = useState(false);
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const requestedDestination = searchParams.get("destination");
  const selectionDestination = requestedDestination === "disaster"
    || requestedDestination === "families"
    || requestedDestination === "ledger"
    ? requestedDestination
    : null;

  useEffect(() => {
    if (!selectionDestination && location.hash !== "#philippine-disaster-map" && location.hash !== "#disaster-map") return;
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    mapSectionRef.current?.focus({ preventScroll: true });
  }, [focusedDisasterId, selectionDestination, location.hash]);

  function openFocusedDestination(report: DisasterReport, destination: "disaster" | "families" | "ledger") {
    const encodedId = encodeURIComponent(report.id);
    enterFocusMode(report.id);
    navigate(destination === "disaster"
      ? `/disaster/${encodedId}`
      : `/${destination}?disaster=${encodedId}`);
  }

  function selectMapDisaster(report: DisasterReport) {
    setSelectedId(report.id);
    if (selectionDestination) openFocusedDestination(report, selectionDestination);
  }

  const filteredDisasters = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("en");
    return disasters.filter((report) => {
      if (selectedIslandGroup !== "all" && islandGroup(report) !== selectedIslandGroup) return false;
      if (!normalizedQuery) return true;
      return [
        report.title,
        report.region,
        report.province,
        report.cityMunicipality,
        ...report.barangaysAffected,
      ].some((value) => value.toLocaleLowerCase("en").includes(normalizedQuery));
    });
  }, [disasters, query, selectedIslandGroup]);

  const selectedDisaster = filteredDisasters.find((report) => report.id === selectedId) ?? null;

  const activeCampaignReports = useMemo(
    () => filteredDisasters.filter(isOpenCampaign).sort((first, second) =>
      urgencyRank(first) - urgencyRank(second)
      || new Date(second.lastUpdatedAt).getTime() - new Date(first.lastUpdatedAt).getTime(),
    ),
    [filteredDisasters],
  );
  const campaignCoverageReports = useMemo(
    () => disasters.filter(isOpenCampaign).sort((first, second) =>
      urgencyRank(first) - urgencyRank(second)
      || new Date(second.lastUpdatedAt).getTime() - new Date(first.lastUpdatedAt).getTime(),
    ),
    [disasters],
  );
  const nationalSnapshot = useMemo(() => {
    const reports = disasters.filter(isOpenCampaign);
    return {
      campaigns: reports.length,
      families: reports.reduce((total, report) => total + report.affectedFamiliesCount, 0),
    };
  }, [disasters]);
  const visibleCampaignReports = showAllDisasters
    ? activeCampaignReports
    : activeCampaignReports.slice(0, 2);

  const regionalCoverage = useMemo(() => ISLAND_GROUPS.map((group) => {
    const reports = disasters.filter((report) => isOpenCampaign(report) && islandGroup(report) === group);
    const target = reports.reduce((sum, report) => sum + (report.totalVerifiedNeedPhp ?? report.estimatedImpactPhp), 0);
    const funded = reports.reduce(
      (sum, report) => sum + getDisasterTrackedFunding(report, donations, families),
      0,
    );
    return { group, count: reports.length, target, funded, gap: Math.max(0, target - funded) };
  }), [disasters, donations, families]);

  return (
    <div className="box-border min-h-screen w-full max-w-full min-w-0 overflow-x-hidden bg-[#0B121E] text-white">
      <header className="homepage-radar-glow border-b border-white/10">
        <div className="mx-auto w-full max-w-7xl min-w-0 box-border px-4 py-7 sm:px-6 sm:py-9">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">National Disaster Watch</p>
              <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight leading-[1.12] text-white sm:text-5xl lg:text-[3.25rem]">
                A clearer view of emergencies across the archipelago.
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-200">
                Explore verified response campaigns, household impact, and funding gaps in one place.
              </p>
            </div>
            <Link to="/admin" className="rounded-full border border-white/20 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10">
              Agency access
            </Link>
          </div>
          <section aria-label="National response snapshot" className="mt-6 grid w-full max-w-full min-w-0 box-border grid-cols-2 gap-3">
            {[
              { label: "Active campaigns", value: formatNumber(nationalSnapshot.campaigns), Icon: AlertTriangle, tone: "text-red-200" },
              { label: "Families affected", value: formatNumber(nationalSnapshot.families), Icon: Users, tone: "text-sky-200" },
            ].map(({ label, value, Icon, tone }) => (
              <article key={label} className="w-full max-w-full min-w-0 box-border rounded-xl border border-white/10 bg-[#111B2B]/80 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">{label}</p>
                  <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${tone}`} />
                </div>
                <p className="mt-2 font-mono text-lg font-bold text-white sm:text-xl">{value}</p>
              </article>
            ))}
          </section>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl min-w-0 box-border space-y-8 overflow-x-hidden px-4 pt-6 pb-24 sm:px-6 sm:pt-8 sm:pb-16">
        {selectionDestination && (
          <p role="status" className="rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm font-medium text-amber-100">
            Select a disaster pin on the map to open its {selectionDestination === "disaster"
              ? "Disaster Watch"
              : selectionDestination === "families" ? "Affected Families" : "Public Ledger"}.
          </p>
        )}
        <section
          id="philippine-disaster-map"
          ref={mapSectionRef}
          tabIndex={-1}
          aria-label="National disaster map"
          className={`scroll-mt-24 rounded-2xl outline-none transition-shadow ${selectionDestination ? "ring-2 ring-amber-300/70 ring-offset-4 ring-offset-[#0B121E]" : ""}`}
        >
          <PhilippinesDisasterMap
            disasters={filteredDisasters}
            selectedDisaster={selectedDisaster}
            selectedIslandGroup={selectedIslandGroup}
            onSelectDisaster={selectMapDisaster}
            onOpenDisaster={openFocusedDestination}
            onSelectIslandGroup={(group) => {
              setSelectedIslandGroup(group);
              setSelectedId(null);
            }}
            searchValue={query}
            onSearchChange={setQuery}
            selectionDestination={selectionDestination}
          />
        </section>

        <section aria-labelledby="active-disasters-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-amber-300">Urgency-first response queue</p>
              <h2 id="active-disasters-heading" className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">Top Most Urgent Calamities</h2>
              <p className="mt-1 text-xs text-slate-300">Critical and very high priority reports are listed first.</p>
            </div>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-medium text-slate-200">
              {formatNumber(activeCampaignReports.length)} active campaigns
            </span>
          </div>

          {visibleCampaignReports.length ? (
            <div className="mt-4 grid w-full max-w-full min-w-0 box-border gap-3 lg:grid-cols-2">
              {visibleCampaignReports.map((report) => {
                const funding = getDisasterTrackedFunding(report, donations, families);
                const gap = Math.max(0, (report.totalVerifiedNeedPhp ?? report.estimatedImpactPhp) - funding);
                return (
                  <Link
                    key={report.id}
                    to={`/disaster/${encodeURIComponent(report.id)}`}
                    onClick={() => enterFocusMode(report.id)}
                    className="box-border w-full max-w-full min-w-0 rounded-2xl border border-white/10 bg-[#111B2B] p-4 sm:p-6 transition-colors hover:border-amber-300/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-slate-400">{report.id} · {islandGroup(report)}</p>
                        <h3 className="mt-1 break-words font-display text-lg font-bold text-white">{report.title}</h3>
                        <p className="mt-1 flex flex-wrap items-center gap-1 break-words text-xs text-slate-300">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          {report.cityMunicipality}, {report.province}
                        </p>
                      </div>
                      <span className={`max-w-full shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                        report.severity === "Very High Priority" ? "border-red-300/40 bg-red-500/15 text-red-100"
                          : report.severity === "High Priority" ? "border-orange-300/40 bg-orange-500/15 text-orange-100"
                            : report.severity === "Moderate Priority" ? "border-amber-300/40 bg-amber-500/15 text-amber-100"
                              : "border-emerald-300/40 bg-emerald-500/15 text-emerald-100"
                      }`}>{report.severity}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-1">
                        {report.status === "Active Response" && <Radio className="h-3 w-3 animate-pulse-dot text-red-300" />}
                        {report.status}
                      </span>
                      <span>{formatNumber(report.affectedFamiliesCount)} families affected</span>
                    </div>
                    <div className="mt-4 grid w-full min-w-0 grid-cols-2 gap-3 border-t border-white/10 pt-3">
                      <div className="min-w-0">
                        <p className="text-[9px] uppercase tracking-wide text-slate-400">Tracked relief pool</p>
                        <p className="mt-1 break-words font-mono text-sm font-bold text-white">{formatPhp(funding, { compact: true })}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] uppercase tracking-wide text-amber-200">Funding gap</p>
                        <p className="mt-1 break-words font-mono text-sm font-bold text-amber-100">{formatPhp(gap, { compact: true })}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-right text-xs font-semibold text-amber-200">Open Disaster Watch →</p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-white/20 p-5 text-sm text-slate-300">
              No active campaigns match this search or island group.
            </p>
          )}

          {activeCampaignReports.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllDisasters((show) => !show)}
              aria-expanded={showAllDisasters}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-300/50 hover:bg-white/5"
            >
              {showAllDisasters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {showAllDisasters ? "Show Top 2 Calamities" : `View All Active Disasters (${activeCampaignReports.length})`}
            </button>
          )}
        </section>

        <section className="box-border w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0F172A]/95">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
            <button
              type="button"
              onClick={() => setShowCampaignCoverage((show) => !show)}
              aria-expanded={showCampaignCoverage}
              aria-controls="disaster-campaign-coverage"
              className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 text-left"
            >
              {showCampaignCoverage ? <ChevronUp aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> : <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />}
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-sm font-bold text-white">Disaster Campaign Coverage</span>
                <span className="mt-0.5 block text-xs text-slate-300">Regional and provincial campaign tags across Luzon, Visayas, and Mindanao</span>
              </span>
            </button>
            <Link to="/donate" className="min-w-0 text-sm font-semibold text-amber-300 underline transition-colors hover:text-amber-200">Support a campaign →</Link>
          </div>
          {showCampaignCoverage && (
            <div id="disaster-campaign-coverage" className="box-border w-full max-w-full min-w-0 space-y-5 border-t border-slate-700/70 p-4">
              {campaignCoverageReports.length > 0 ? (
                <div className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  {campaignCoverageReports.map((report) => {
                    const tracked = getDisasterTrackedFunding(report, donations, families);
                    return (
                      <article key={report.id} className="box-border w-full max-w-full min-w-0 rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 transition-colors hover:border-amber-400/50">
                        <p className="text-xs font-semibold uppercase tracking-wider !text-slate-300">{islandGroup(report)} · {report.region}</p>
                        <h3 className="mt-2 text-base font-bold !text-white">{report.title}</h3>
                        <p className="mt-1 text-sm !text-slate-300">{report.cityMunicipality}, {report.province} · {report.barangaysAffected.join(", ")}</p>
                        <p className="mt-3 text-sm font-bold !text-emerald-300">{formatPhp(tracked)} tracked</p>
                        <Link to={`/donate?disaster=${encodeURIComponent(report.id)}`} className="mt-3 inline-block text-sm font-semibold !text-amber-300 underline hover:!text-amber-200">Support campaign</Link>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-600 p-4 text-sm text-slate-300">No active campaigns are available.</p>
              )}
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Regional funding coverage</h3>
                <div className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                  {regionalCoverage.map((region) => {
                    const percent = region.target > 0 ? Math.min(100, (region.funded / region.target) * 100) : 0;
                    return (
                      <article key={region.group} className="box-border w-full max-w-full min-w-0 rounded-xl border border-slate-700/80 bg-slate-900/90 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-white">{region.group}</h4>
                          <span className="text-[10px] text-slate-300">{region.count} campaigns</span>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={`${region.group} campaign funding coverage`} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
                          <div className="h-full rounded-full bg-emerald-400" style={{ width: `${percent}%` }} />
                        </div>
                        <div className="mt-2 flex justify-between gap-2 text-[10px]">
                          <span className="text-slate-300">Funded {formatPhp(region.funded, { compact: true })}</span>
                          <span className="font-semibold text-amber-200">Gap {formatPhp(region.gap, { compact: true })}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        <p className="text-center text-[10px] leading-relaxed text-slate-400">
          Seeded events may be illustrative scenarios, not official live alerts. Confirm emergency instructions with local authorities.
        </p>
      </main>
    </div>
  );
}
