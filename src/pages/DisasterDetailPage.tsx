import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { BookOpenCheck, Copy, ExternalLink, MapPin, Radio, Share2, Siren, Users } from "lucide-react";
import { AgencyCoordinationPanel } from "../components/AgencyCoordinationPanel";
import { useDisasters } from "../context/DisasterContext";
import { formatPhilippineLocation } from "../data/philippineLocations";
import { formatNumber, formatPhp } from "../lib/format";
import type { AgencyType, DisasterReport } from "../types";
import { notifyToast } from "../lib/toast";
import { useDonations } from "../context/DonationContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { getDisasterTrackedFunding } from "../utils/wholeSystemAllocation";
import { FamilyCard } from "../components/families/FamilyCard";
import { sortFamiliesByUrgency } from "../lib/familyUrgency";
import { useSystemGovernance } from "../context/SystemGovernanceContext";
import { useFocusMode } from "../context/FocusModeContext";

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function formatAgencyLabel(agency: AgencyType): string {
  return agency === "LGU" ? "Government" : agency;
}

function exportSituationLog(report: DisasterReport) {
  const rows = [
    ["Timestamp", "Updated by", "Summary", "Changed fields"],
    ...report.updatesLog.map((entry) => [
      entry.timestamp,
      entry.updatedBy,
      entry.summary,
      entry.changedFields.join("; "),
    ]),
  ];
  const csv = rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${report.id}-updates.csv`;
  link.click();
  URL.revokeObjectURL(url);
  notifyToast("Situation updates exported as CSV.");
}

export default function DisasterDetailPage() {
  const { disasterId } = useParams();
  const { disasters } = useDisasters();
  const { donations } = useDonations();
  const { families, reliefAllocations } = useFamilyRegistry();
  const { inventory } = useSystemGovernance();
  const { enterFocusMode } = useFocusMode();
  const [shareMessage, setShareMessage] = useState("");
  const [selectedAgency, setSelectedAgency] = useState<AgencyType | null>(null);
  const [familyPages, setFamilyPages] = useState<Record<string, number>>({});
  const familyPage = disasterId ? familyPages[disasterId] ?? 1 : 1;
  const report = disasters.find((item) => item.id === disasterId);

  useEffect(() => {
    if (report) enterFocusMode(report.id);
  }, [enterFocusMode, report?.id]);

  function changeFamilyPage(updatePage: (page: number) => number) {
    if (!disasterId) return;
    setFamilyPages((current) => ({
      ...current,
      [disasterId]: updatePage(current[disasterId] ?? 1),
    }));
  }

  if (!report) return <Navigate to="/" replace />;

  const selectedReport = report;
  const trackedReliefPool = getDisasterTrackedFunding(report, donations, families);
  const verifiedNeedTarget = report.totalVerifiedNeedPhp ?? report.estimatedImpactPhp;
  const fundingGap = Math.max(0, verifiedNeedTarget - trackedReliefPool);
  const fundingProgress = verifiedNeedTarget > 0
    ? Math.min(100, (trackedReliefPool / verifiedNeedTarget) * 100)
    : 0;
  const governmentCoverage = report.lguCalamityFundPhp ?? 0;
  const active = selectedReport.status !== "Pending" && selectedReport.status !== "Rejected" && selectedReport.status !== "Closed";
  const localUrl = `${window.location.origin}/disaster/${encodeURIComponent(selectedReport.id)}`;
  const disasterFamilies = sortFamiliesByUrgency(families.filter((family) =>
    family.disasterName.trim().toLocaleLowerCase("en") === selectedReport.title.trim().toLocaleLowerCase("en")
      || family.disasterName.trim().toLocaleLowerCase("en") === selectedReport.id.trim().toLocaleLowerCase("en"),
  ));
  const familyPageCount = Math.max(1, Math.ceil(disasterFamilies.length / 6));
  const visibleFamilyPage = Math.min(familyPage, familyPageCount);
  const pageFamilies = disasterFamilies.slice((visibleFamilyPage - 1) * 6, visibleFamilyPage * 6);
  const familyIds = new Set(disasterFamilies.map((family) => family.id.toUpperCase()));
  const manifestItems = new Map<string, { label: string; unitCostPhp: number; target: number; fulfilled: number }>();
  for (const family of disasterFamilies) {
    for (const need of family.needs) {
      const current = manifestItems.get(need.id) ?? {
        label: need.label,
        unitCostPhp: need.unitCostPhp,
        target: 0,
        fulfilled: 0,
      };
      current.target += need.quantity;
      manifestItems.set(need.id, current);
    }
  }
  for (const allocation of reliefAllocations) {
    if (allocation.status !== "claimed_verified" || !familyIds.has(allocation.familyId.toUpperCase())) continue;
    for (const item of allocation.itemDetails ?? []) {
      const current = manifestItems.get(item.id);
      if (current) current.fulfilled += item.quantity;
    }
  }
  const localCenters = inventory.centers.filter((center) =>
    center.cityMunicipality.trim().toLocaleLowerCase("en") === selectedReport.cityMunicipality.trim().toLocaleLowerCase("en")
      && center.province.trim().toLocaleLowerCase("en") === selectedReport.province.trim().toLocaleLowerCase("en")
      && (center.barangay === "" || selectedReport.barangaysAffected.some((barangay) =>
        barangay.trim().toLocaleLowerCase("en") === center.barangay.trim().toLocaleLowerCase("en"),
      )),
  );
  const localStock = inventory.stock.filter((item) =>
    item.cityMunicipality?.trim().toLocaleLowerCase("en") === selectedReport.cityMunicipality.trim().toLocaleLowerCase("en")
      && item.province?.trim().toLocaleLowerCase("en") === selectedReport.province.trim().toLocaleLowerCase("en"),
  );

  async function shareReport() {
    try {
      if (navigator.share) {
        await navigator.share({ title: selectedReport.title, text: `${selectedReport.title} — ${formatPhilippineLocation(selectedReport)}`, url: localUrl });
        setShareMessage("Disaster report shared.");
        notifyToast("Disaster report shared.");
        return;
      }
      await navigator.clipboard.writeText(localUrl);
      setShareMessage("Disaster link copied to clipboard.");
      notifyToast("Disaster link copied to clipboard.");
    } catch (error) {
      const message = error instanceof Error ? `Share failed: ${error.message}` : "Share failed.";
      setShareMessage(message);
      notifyToast(message, "error");
    }
  }

  return (
    <main className="disaster-detail-page min-h-screen bg-[#0B121E] text-white">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <header className="rounded-3xl border border-white/10 bg-[#111B2B] p-5 shadow-xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-3xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-orange-200">
                {report.id} · {report.islandGroup} · {report.disasterType}
              </p>
              <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">{report.title}</h1>
              <p className="mt-3 flex items-center gap-2 text-sm text-slate-200">
                <MapPin className="h-4 w-4 shrink-0 text-orange-300" /> {formatPhilippineLocation(report)}
              </p>
              <p className="mt-2 text-xs text-slate-300">
                Reported by {report.reportedByAgency ? formatAgencyLabel(report.reportedByAgency) : "Government"}
                {report.verifiedByAgencies?.length ? ` · Co-verified by ${report.verifiedByAgencies.map(formatAgencyLabel).join(", ")}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-100">
                {report.status === "Active Response" && <Radio aria-hidden="true" className="h-3.5 w-3.5 animate-pulse-dot" />}
                {report.status}
              </span>
              <span className="rounded-full border border-orange-200/30 bg-orange-200/10 px-3 py-1.5 text-xs font-semibold text-orange-100">{report.severity}</span>
              {report.stateOfCalamity && <span className="inline-flex items-center gap-1 rounded-full border border-red-200/30 bg-red-200/10 px-3 py-1.5 text-xs font-semibold text-red-100"><Siren className="h-3.5 w-3.5 animate-pulse-dot" />State of Calamity</span>}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {active && <Link to={`/donate?disaster=${encodeURIComponent(report.id)}`} className="rounded-full bg-orange-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-orange-300">Support this campaign</Link>}
            <Link
              to={`/families?disaster=${encodeURIComponent(report.id)}`}
              title="Affected Families"
              aria-label="Open Affected Families for this disaster"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 px-3 py-2 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5"
            ><Users className="h-4 w-4" /><span className="sr-only">Affected Families</span></Link>
            <Link
              to={`/ledger?disaster=${encodeURIComponent(report.id)}`}
              title="Public Ledger"
              aria-label="Open Public Ledger for this disaster"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 px-3 py-2 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5"
            ><BookOpenCheck className="h-4 w-4" /><span className="sr-only">Public Ledger</span></Link>
            <Link to="/ledger" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">Open public ledger <ExternalLink className="h-3.5 w-3.5" /></Link>
            <button type="button" onClick={() => exportSituationLog(report)} className="rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">Export updates CSV</button>
            <button type="button" onClick={shareReport} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5"><Share2 className="h-3.5 w-3.5" />Share report</button>
          </div>
          {shareMessage && <p role="status" className="mt-3 text-xs text-emerald-200">{shareMessage}</p>}
          {report.isSeedData && <p className="mt-5 rounded-xl border border-amber-200/20 bg-amber-200/5 p-3 text-xs leading-relaxed text-amber-100">Illustrative scenario, not an official live alert. Confirm emergency instructions with local government and national agencies.</p>}
        </header>

        <section className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">Tracked Relief Pool</p>
            <p className="mt-2 font-mono text-2xl font-bold text-white">{formatPhp(trackedReliefPool)}</p>
            <p className="mt-4 text-[10px] font-semibold uppercase tracking-wide text-amber-200">Remaining Funding Gap / Target Needed</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-100">{formatPhp(fundingGap)} <span className="text-sm font-medium text-slate-300">/ {formatPhp(verifiedNeedTarget)}</span></p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Tracked funding progress" aria-valuenow={Math.round(fundingProgress)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-emerald-400 transition-[width]" style={{ width: `${fundingProgress}%` }} />
            </div>
            <p className="mt-1 text-right text-[10px] text-slate-300">{fundingProgress.toFixed(1)}% of target tracked</p>
          </article>
          <div className="grid gap-3 sm:grid-cols-3">
            <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-4">
              <h2 className="text-sm font-bold text-white">Government Coverage</h2>
              <p className="mt-2 font-mono text-lg font-bold text-white">{report.lguCalamityFundPhp === undefined ? "Not reported" : formatPhp(governmentCoverage)}</p>
              <p data-contrast-surface="dark" className="mt-2 text-xs leading-relaxed !text-slate-100 font-medium" style={{ color: "#f1f5f9", opacity: 1 }}>Reported public funding supporting the local response.</p>
            </article>
            <article className="rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4">
              <h2 className="text-sm font-bold text-amber-100">Community Gap</h2>
              <p className="mt-2 font-mono text-lg font-bold text-amber-100">{formatPhp(fundingGap)}</p>
              <p data-contrast-surface="dark" className="mt-2 text-xs leading-relaxed !text-slate-100 font-medium" style={{ color: "#f1f5f9", opacity: 1 }}>Remaining need after tracked relief contributions.</p>
            </article>
            <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-4">
              <h2 className="text-sm font-bold text-white">How Crypto Closes It</h2>
              <p data-contrast-surface="dark" className="mt-2 text-xs leading-relaxed !text-slate-100 font-medium" style={{ color: "#f1f5f9", opacity: 1 }}>On-chain settlement can record contributions promptly; linked Proof-of-Delivery records make fulfillment auditable on the Public Ledger.</p>
            </article>
          </div>
        </section>

        <AgencyCoordinationPanel
          disasters={[report]}
          selectedAgency={selectedAgency}
          onSelectAgency={setSelectedAgency}
          generalizeGovernment
        />
        {selectedAgency && (
          <section className="rounded-2xl border border-white/10 bg-[#111B2B] p-5">
            <h2 className="font-display text-lg font-bold text-white">{formatAgencyLabel(selectedAgency)} coordinated operations</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {[report]
                .filter((item) => item.reportedByAgency === selectedAgency || item.verifiedByAgencies?.includes(selectedAgency))
                .map((item) => (
                  <Link key={item.id} to={`/disaster/${encodeURIComponent(item.id)}`} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200 transition-colors hover:border-orange-200/40 hover:text-white">
                    {item.id} · {item.title}
                  </Link>
                ))}
            </div>
          </section>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[
            {
              label: "Total reported families affected",
              value: formatNumber(report.affectedFamiliesCount),
              description: "Macro situation report estimate across affected barangays",
            },
            {
              label: "Estimated impact",
              value: formatPhp(report.estimatedImpactPhp),
              description: "Initial broad projection of total property & economic damage",
            },
            {
              label: "Government calamity fund",
              value: report.lguCalamityFundPhp === undefined ? "Not reported" : formatPhp(report.lguCalamityFundPhp),
            },
            { label: "Tracked relief pool", value: formatPhp(trackedReliefPool) },
            {
              label: "Verified needs",
              value: report.totalVerifiedNeedPhp === undefined ? "Not reported" : formatPhp(report.totalVerifiedNeedPhp),
              description: "Audited relief supply & assistance cost validated on the ground",
            },
            { label: "Barangays affected", value: formatNumber(report.barangaysAffected.length) },
            { label: "Last updated", value: formatTimestamp(report.lastUpdatedAt) },
          ].map(({ label, value, description }) => (
            <article key={label} className="rounded-2xl border border-white/10 bg-[#111B2B] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">{label}</p>
              <p className="mt-2 font-mono text-lg font-bold text-white">{value}</p>
              {description && <p className="mt-1 text-xs !text-slate-300">{description}</p>}
            </article>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-5">
            <h2 className="font-display text-lg font-bold text-white">Local evacuation centers</h2>
            <p className="mt-1 text-xs text-slate-400">{report.cityMunicipality}, {report.province} · calamity-specific snapshot</p>
            <div className="mt-3 space-y-2">
              {localCenters.length ? localCenters.map((center) => (
                <div key={center.id} className="rounded-lg border border-white/10 bg-white/5 p-3">
                  <p className="text-sm font-semibold text-white">{center.name}</p>
                  <p className="mt-1 text-xs text-slate-300">Brgy. {center.barangay || "Not specified"}, {center.cityMunicipality}, {center.province} · {center.evacuees} / {center.capacity} evacuees · {center.open ? "Open" : "Closed"}</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${center.capacity > 0 && center.evacuees / center.capacity >= 0.9 ? "bg-red-400" : "bg-emerald-400"}`} style={{ width: `${center.capacity > 0 ? Math.min(100, center.evacuees / center.capacity * 100) : 0}%` }} />
                  </div>
                </div>
              )) : <p className="rounded-lg border border-dashed border-white/15 p-3 text-xs text-slate-400">No evacuation center is currently tagged to this calamity’s barangays.</p>}
            </div>
          </article>
          <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-5">
            <h2 className="font-display text-lg font-bold text-white">Local municipal warehouse stock</h2>
            <p className="mt-1 text-xs text-slate-400">{report.region} · regional snapshot</p>
            <div className="mt-3 divide-y divide-white/10 rounded-lg border border-white/10 bg-white/5">
              {localStock.length ? localStock.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="text-xs text-slate-200">{item.name}</span>
                  <span className="shrink-0 font-mono text-xs font-bold text-white">{item.quantity.toLocaleString("en-PH")} {item.unit}</span>
                </div>
              )) : <p className="p-3 text-xs text-slate-400">No stock snapshot is tagged to this region.</p>}
            </div>
          </article>
        </section>

        <details className="group rounded-2xl border border-white/10 bg-[#111B2B]">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-sm font-bold text-white marker:hidden">
            <span>Local Supply Manifest</span>
            <span className="text-xs font-medium text-amber-200 group-open:hidden">Expand manifest ↓</span>
            <span className="hidden text-xs font-medium text-amber-200 group-open:inline">Collapse manifest ↑</span>
          </summary>
          <div className="overflow-x-auto border-t border-white/10">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-300">
                <tr>
                  <th className="px-4 py-3">Item description</th>
                  <th className="px-4 py-3">Unit cost</th>
                  <th className="px-4 py-3">Target qty</th>
                  <th className="px-4 py-3">Fulfilled</th>
                  <th className="px-4 py-3">Remaining gap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-slate-100">
                {[...manifestItems.entries()].map(([id, item]) => (
                  <tr key={id}>
                    <td className="px-4 py-3 font-medium">{item.label}</td>
                    <td className="px-4 py-3">{item.unitCostPhp > 0 ? formatPhp(item.unitCostPhp) : "Not reported"}</td>
                    <td className="px-4 py-3">{formatNumber(item.target)}</td>
                    <td className="px-4 py-3">{formatNumber(Math.min(item.fulfilled, item.target))}</td>
                    <td className="px-4 py-3 font-semibold text-amber-200">{formatNumber(Math.max(0, item.target - item.fulfilled))}</td>
                  </tr>
                ))}
                {manifestItems.size === 0 && <tr><td colSpan={5} className="px-4 py-5 text-slate-300">No household supply requests are currently linked to this disaster.</td></tr>}
              </tbody>
            </table>
            <p className="px-4 pb-3 text-[10px] text-slate-400">Fulfilled quantities reflect claims with verified delivery records.</p>
          </div>
        </details>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">{report.title} affected households</h2>
              <p className="mt-1 text-xs text-slate-400">Urgency-first order · Critical / Very High to Low · {disasterFamilies.length} households</p>
            </div>
            <Link to={`/families?disaster=${encodeURIComponent(report.id)}`} className="text-xs font-semibold text-amber-300 underline underline-offset-2">Open full registry</Link>
          </div>
          {pageFamilies.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pageFamilies.map((family) => <FamilyCard key={family.id} family={family} />)}
            </div>
          ) : <p className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-slate-300">No household records are tagged to this calamity.</p>}
          {disasterFamilies.length > 6 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-400">Page {visibleFamilyPage} of {familyPageCount} · 6 households per page</p>
              <div className="flex gap-2">
                <button type="button" disabled={visibleFamilyPage <= 1} onClick={() => changeFamilyPage((current) => Math.max(1, current - 1))} className="min-h-10 rounded-full border border-white/20 px-4 text-xs font-semibold text-white disabled:opacity-50">Previous</button>
                <button type="button" disabled={visibleFamilyPage >= familyPageCount} onClick={() => changeFamilyPage((current) => Math.min(familyPageCount, current + 1))} className="min-h-10 rounded-full border border-white/20 px-4 text-xs font-semibold text-white disabled:opacity-50">Next</button>
              </div>
            </div>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-5 sm:p-7">
            <h2 className="font-display text-xl font-bold">Situation summary</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{report.impactSummary}</p>
            <h3 className="mt-6 text-sm font-bold">Affected barangays</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {report.barangaysAffected.map((barangay) => <li key={barangay} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200">{barangay}</li>)}
            </ul>
            {report.alertLevel && <p className="mt-5 inline-flex rounded-full border border-orange-200/25 bg-orange-200/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-orange-100">{report.alertLevel}</p>}
            {report.stateOfCalamity && (
              <div className="mt-5 rounded-xl border border-red-200/20 bg-red-200/5 p-4">
                <p className="font-semibold text-red-100">State of Calamity declaration</p>
                <p className="mt-1 text-xs text-slate-300">{report.calamityDeclarationRef || "Declaration reference not provided"}{report.calamityDeclaredDate ? ` · ${report.calamityDeclaredDate}` : ""}</p>
              </div>
            )}
          </article>

          <article className="rounded-2xl border border-white/10 bg-[#111B2B] p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold">Timestamped updates</h2>
                <p className="mt-1 text-xs text-slate-400">Local record of report and situation changes.</p>
              </div>
              <button type="button" onClick={() => exportSituationLog(report)} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[10px] font-semibold hover:bg-white/10"><Copy className="h-3 w-3" />Export CSV</button>
            </div>
            <ol className="mt-5 space-y-4">
              {[...report.updatesLog].reverse().map((entry) => (
                <li key={entry.id} className="border-l border-orange-300/40 pl-4">
                  <p className="text-[10px] font-semibold text-orange-200">{formatTimestamp(entry.timestamp)} · {entry.updatedBy.replace(/LGU/gi, "Government")}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">{entry.summary}</p>
                  <p className="mt-1 text-[9px] text-slate-500">{entry.changedFields.join(" · ")}</p>
                </li>
              ))}
            </ol>
          </article>
        </section>

        {report.supportingDocuments.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#111B2B] p-5 sm:p-7">
            <h2 className="font-display text-xl font-bold">Supporting documents</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {report.supportingDocuments.map((document, index) => (
                <a key={`${document.fileName}-${index}`} href={document.dataUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-white/5 px-3 py-3 text-xs text-orange-100 underline underline-offset-2">{document.fileName}</a>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
