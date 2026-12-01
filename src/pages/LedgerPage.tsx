import { useMemo, useState } from "react";
import { Radio } from "lucide-react";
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

type Filter = "all" | "inflow" | "outflow";

export default function LedgerPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAgency = searchParams.get("agency");
  const [agencyFilter, setAgencyFilter] = useState<AgencyType | "all">(
    () => AGENCY_TYPES.find((agency) => agency === initialAgency) ?? "all",
  );
  const { donations } = useDonations();
  const { disasters } = useDisasters();
  const { families, reliefAllocations } = useFamilyRegistry();

  const publicDonations = useMemo(
    () => donations.map((donation) =>
      donation.donorPublic === false ? { ...donation, donorAlias: "Anonymous Donor" } : donation,
    ),
    [donations],
  );
  const systemAutoAllocations = useMemo(() => getWholeSystemAllocationEntries(donations), [donations]);
  const sorted = useMemo(
    () =>
      [...ledgerEntries, ...publicDonations, ...systemAutoAllocations].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      ),
    [publicDonations, systemAutoAllocations],
  );

  const filtered = sorted.filter((e) =>
    (filter === "all" || (filter === "inflow" ? e.type !== "outflow" : e.type === filter))
    && (agencyFilter === "all" || (e.type === "outflow" && (e.fulfillingAgency ?? "LGU") === agencyFilter)),
  );
  const claimedAllocations = reliefAllocations
    .filter((allocation) => allocation.status === "claimed_verified"
      && (agencyFilter === "all" || allocation.sourceAgency === agencyFilter))
    .sort((first, second) => new Date(second.claimedAt ?? "").getTime() - new Date(first.claimedAt ?? "").getTime());
  const visibleClaims = filter === "inflow" ? [] : claimedAllocations;
  const verifiedDeliveries = filter === "inflow" ? [] : families
    .filter((family) => family.deliveryStatus === "delivered" && family.proofOfDelivery)
    .filter((family) => agencyFilter === "all" || family.verifiedByAgency === agencyFilter)
    .sort((first, second) => new Date(second.proofOfDelivery?.recordedAt ?? "").getTime() - new Date(first.proofOfDelivery?.recordedAt ?? "").getTime());
  const allEntries = [...ledgerEntries, ...publicDonations, ...systemAutoAllocations];

  const totalInflow = allEntries
    .filter((e) => e.type === "inflow")
    .reduce((s, e) => s + e.phpEquivalent, 0);
  const totalOutflow = allEntries
    .filter((e) => e.type === "outflow")
    .reduce((s, e) => s + e.phpAmount, 0)
    + claimedAllocations.reduce((sum, allocation) => sum + allocation.allocatedAmountPhp, 0);
  const openCampaigns = disasters.filter((report) =>
    report.status === "Verified" || report.status === "Active Response" || report.status === "Recovery",
  );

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

      <section className="mt-5 rounded-xl border border-[#0F172A] bg-white p-4 shadow-sm transition-all duration-200 hover:shadow-lg">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 className="font-display text-base font-bold text-ink-950">Disaster campaign coverage</h2><p className="mt-1 text-[10px] text-khaki-600">Regional and provincial campaign tags across Luzon, Visayas, and Mindanao.</p></div>
          <Link to="/donate" className="text-[10px] font-semibold text-signal-700 underline underline-offset-2">Support a campaign</Link>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {openCampaigns.map((report) => {
            const campaignFunding = getDisasterTrackedFunding(report, donations, families);
            return <Link key={report.id} to={`/donate?disaster=${encodeURIComponent(report.id)}`} className="rounded-lg border border-[#0F172A] bg-white p-3 hover:border-signal-500">
              <span className="font-mono text-[9px] uppercase tracking-wide text-khaki-500">{report.islandGroup} · {report.region}</span>
              <span className="mt-1 block text-xs font-semibold text-ink-950">{report.title}</span>
              <span className="mt-1 block text-[10px] text-khaki-600">{report.cityMunicipality}, {report.province} · {report.barangaysAffected.join(", ")}</span>
              <span className="mt-2 block font-mono-num text-[10px] font-semibold text-verified-700">{formatPhp(campaignFunding)} tracked</span>
            </Link>;
          })}
          {openCampaigns.length === 0 && <p className="text-xs text-khaki-600">No open disaster campaigns.</p>}
        </div>
      </section>

      <label className="mt-6 block max-w-sm text-xs font-medium text-ink-950">
        Coordinating agency
        <select
          value={agencyFilter}
          onChange={(event) => {
            const nextAgency = event.target.value as AgencyType | "all";
            setAgencyFilter(nextAgency);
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

      <div className="mt-8 inline-flex rounded-full border border-paper-300 bg-paper-100 p-1">
        {(["all", "inflow", "outflow"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
              filter === f ? "bg-ink-950 text-paper-50" : "text-khaki-700 hover:text-ink-950"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {verifiedDeliveries.map((family) => {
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
        {visibleClaims.map((allocation) => {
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
        {filtered.map((entry) => (
          <LedgerEntryRow key={entry.id} entry={entry} />
        ))}
        {visibleClaims.length === 0 && filtered.length === 0 && (
          <p className="rounded-xl border border-dashed border-paper-300 p-5 text-sm text-khaki-600">
            No ledger entries match the selected type and agency filters.
          </p>
        )}
      </div>

      <p className="mt-6 text-[11px] text-khaki-600">
        Transaction hashes shown include illustrative local records. A
        production deployment must connect this feed to{" "}
        <code className="font-mono">Horizon.Server.payments()</code> for the
        LGU treasury wallet.
      </p>
    </div>
  );
}
