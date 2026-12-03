import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, Copy, ExternalLink, MapPin, Radio, Share2, Siren } from "lucide-react";
import { PhilippinesDisasterMap } from "../components/PhilippinesDisasterMap";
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

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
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
  const { families } = useFamilyRegistry();
  const { inventory } = useSystemGovernance();
  const [shareMessage, setShareMessage] = useState("");
  const [selectedAgency, setSelectedAgency] = useState<AgencyType | null>(null);
  const [familyPages, setFamilyPages] = useState<Record<string, number>>({});
  const familyPage = disasterId ? familyPages[disasterId] ?? 1 : 1;
  const report = disasters.find((item) => item.id === disasterId);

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
  const active = selectedReport.status !== "Pending" && selectedReport.status !== "Rejected" && selectedReport.status !== "Closed";
  const localUrl = `${window.location.origin}/disaster/${encodeURIComponent(selectedReport.id)}`;
  const disasterFamilies = sortFamiliesByUrgency(families.filter((family) =>
    family.disasterName.trim().toLocaleLowerCase("en") === selectedReport.title.trim().toLocaleLowerCase("en")
      || family.disasterName.trim().toLocaleLowerCase("en") === selectedReport.id.trim().toLocaleLowerCase("en"),
  ));
  const familyPageCount = Math.max(1, Math.ceil(disasterFamilies.length / 6));
  const visibleFamilyPage = Math.min(familyPage, familyPageCount);
  const pageFamilies = disasterFamilies.slice((visibleFamilyPage - 1) * 6, visibleFamilyPage * 6);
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
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium !text-white hover:!text-amber-300">
          <ArrowLeft className="h-4 w-4" /> Back to Disaster Watch
        </Link>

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
                Reported by {report.reportedByAgency ?? "LGU"}
                {report.verifiedByAgencies?.length ? ` · Co-verified by ${report.verifiedByAgencies.join(", ")}` : ""}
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
            <Link to={`/families?disaster=${encodeURIComponent(report.id)}`} className="rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">View {report.title} Affected Families</Link>
            <Link to={`/ledger?disaster=${encodeURIComponent(report.id)}`} className="rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">View {report.title} Ledger Transactions</Link>
            <Link to="/ledger" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">Open public ledger <ExternalLink className="h-3.5 w-3.5" /></Link>
            <button type="button" onClick={() => exportSituationLog(report)} className="rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5">Export updates CSV</button>
            <button type="button" onClick={shareReport} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-white/50 hover:bg-white/5"><Share2 className="h-3.5 w-3.5" />Share report</button>
          </div>
          {shareMessage && <p role="status" className="mt-3 text-xs text-emerald-200">{shareMessage}</p>}
          {report.isSeedData && <p className="mt-5 rounded-xl border border-amber-200/20 bg-amber-200/5 p-3 text-xs leading-relaxed text-amber-100">Illustrative scenario, not an official live alert. Confirm emergency instructions with local government and national agencies.</p>}
        </header>

        <AgencyCoordinationPanel
          disasters={[report]}
          selectedAgency={selectedAgency}
          onSelectAgency={setSelectedAgency}
        />
        {selectedAgency && (
          <section className="rounded-2xl border border-white/10 bg-[#111B2B] p-5">
            <h2 className="font-display text-lg font-bold text-white">{selectedAgency} coordinated operations</h2>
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
            ["Affected families", formatNumber(report.affectedFamiliesCount)],
            ["Estimated impact", formatPhp(report.estimatedImpactPhp)],
            ["LGU calamity fund", report.lguCalamityFundPhp === undefined ? "Not reported" : formatPhp(report.lguCalamityFundPhp)],
            ["Tracked relief pool", formatPhp(trackedReliefPool)],
            ["Verified needs", report.totalVerifiedNeedPhp === undefined ? "Not reported" : formatPhp(report.totalVerifiedNeedPhp)],
            ["Barangays affected", formatNumber(report.barangaysAffected.length)],
            ["Last updated", formatTimestamp(report.lastUpdatedAt)],
          ].map(([label, value]) => (
            <article key={label} className="rounded-2xl border border-white/10 bg-[#111B2B] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">{label}</p>
              <p className="mt-2 font-mono text-lg font-bold text-white">{value}</p>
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
                  <p className="mt-1 text-xs text-slate-300">Brgy. {center.barangay} · {center.evacuees} / {center.capacity} evacuees · {center.open ? "Open" : "Closed"}</p>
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

        {selectedReport.latitude !== undefined && selectedReport.longitude !== undefined && (
          <PhilippinesDisasterMap
            disasters={[report]}
            selectedDisaster={report}
            selectedIslandGroup={report.islandGroup}
            onSelectDisaster={() => undefined}
            onSelectIslandGroup={() => undefined}
          />
        )}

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
                  <p className="text-[10px] font-semibold text-orange-200">{formatTimestamp(entry.timestamp)} · {entry.updatedBy}</p>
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
