import { useState, type FormEvent } from "react";
import { PackagePlus, Send } from "lucide-react";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { useDonations } from "../../context/DonationContext";
import { formatDate, formatPhp } from "../../lib/format";
import { formatPhilippineLocation } from "../../data/philippineLocations";
import { notifyToast } from "../../lib/toast";
import { getReliefSourceLabel } from "../../lib/agencies";
import { ReceiptProofViewer } from "../relief/ReceiptProofViewer";
import type { FamilyNeedItem } from "../../types";
import { SpecificNeedsEditor } from "./SpecificNeedsEditor";
import { ReliefPlanSummary } from "../families/ReliefPlanSummary";
import { getFamilyReliefAllocation } from "../../utils/reliefAllocation";

export function ReliefAllocationPanel() {
  const { families, reliefAllocations, allocateRelief } = useFamilyRegistry();
  const { donations, recordAllocationUpdate } = useDonations();
  const verifiedFamilies = families.filter((family) => family.verificationStatus === "verified");
  const [familyId, setFamilyId] = useState(verifiedFamilies[0]?.id ?? "");
  const [itemDetails, setItemDetails] = useState<FamilyNeedItem[]>([
    { id: "allocation-draft", label: "", quantity: 1, unitCostPhp: 0 },
  ]);
  const [amount, setAmount] = useState("");
  const [sourceReference, setSourceReference] = useState("");
  const [relatedDonationReference, setRelatedDonationReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const selectedFamily = families.find((family) => family.id === familyId);
  const reliefPlan = selectedFamily ? getFamilyReliefAllocation(selectedFamily) : null;

  function submitAllocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const relatedDonation = relatedDonationReference.trim()
        ? donations.find((donation) =>
            donation.txHash.toLowerCase() === relatedDonationReference.trim().toLowerCase()
            || donation.id.toLowerCase() === relatedDonationReference.trim().toLowerCase(),
          )
        : undefined;
      if (relatedDonationReference.trim() && !relatedDonation) {
        throw new Error("No saved donor contribution matches that reference.");
      }
      const directFamilyDonationIds = donations
        .filter((donation) => donation.familyId?.toUpperCase() === familyId.toUpperCase() || donation.destination.toUpperCase() === familyId.toUpperCase())
        .map((donation) => donation.id);
      const relatedDonationIds = Array.from(new Set([
        ...directFamilyDonationIds,
        ...(relatedDonation ? [relatedDonation.id] : []),
      ]));
      const allocation = allocateRelief({
        familyId,
        amountPhp: Number(amount),
        items: itemDetails.filter((item) => item.label.trim()).map((item) => `${item.quantity} × ${item.label.trim()}`),
        itemDetails: itemDetails.filter((item) => item.label.trim()),
        sourceReference,
        relatedDonationIds,
      });
      setNotice(`${allocation.id} is ready for claiming by ${allocation.familyId}.`);
      notifyToast(`Relief package for ${allocation.familyId} is ready for claiming.`);
      try {
        recordAllocationUpdate(familyId, allocation.id, relatedDonationIds, allocation.allocatedAt);
      } catch (statusError) {
        setError(statusError instanceof Error
          ? `Allocation saved, but donor status updates could not be saved: ${statusError.message}`
          : "Allocation saved, but donor status updates could not be saved.");
      }
      setItemDetails([{ id: "allocation-draft", label: "", quantity: 1, unitCostPhp: 0 }]);
      setAmount("");
      setSourceReference("");
      setRelatedDonationReference("");
    } catch (allocationError) {
      setError(allocationError instanceof Error ? allocationError.message : "The relief allocation could not be saved.");
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <h2 className="font-display text-xl font-bold text-ink-950">Relief Allocations &amp; Handover</h2>
        <p className="mt-1 text-sm text-khaki-700">Allocate goods only to verified families. The assigned beneficiary receives a claim notification and must submit receipt proof to complete handover.</p>
      </div>

      <form onSubmit={submitAllocation} className="space-y-4 rounded-lg border border-paper-300 bg-white/60 p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-950"><PackagePlus className="h-4 w-4 text-signal-600" /> Create LGU relief allocation</h3>
        <label className="block text-xs font-medium text-ink-950">
          Verified family
          <select
            required
            value={familyId}
            onChange={(event) => setFamilyId(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
          >
            <option value="">Select a verified family</option>
            {verifiedFamilies.map((family) => <option key={family.id} value={family.id}>{family.id} · {family.alias} · {formatPhilippineLocation({ ...family, barangay: family.barangay })}</option>)}
          </select>
        </label>
        <div className="space-y-2">
          {reliefPlan && <ReliefPlanSummary plan={reliefPlan} />}
          {selectedFamily && (
            <button type="button" onClick={() => setItemDetails(reliefPlan?.items ?? [])} className="mb-3 rounded-full border border-verified-500/40 px-3 py-1.5 text-xs font-semibold text-verified-700 hover:bg-verified-500/10">
              Auto-Fill Standard Tier Allocation
            </button>
          )}
          <SpecificNeedsEditor items={itemDetails} onChange={setItemDetails} title="Allocated items" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-ink-950">
            Allocated amount (PHP)
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-ink-950">
            Source / dispatch reference <span className="font-normal text-khaki-600">(optional)</span>
            <input
              value={sourceReference}
              onChange={(event) => setSourceReference(event.target.value)}
              placeholder="e.g. Warehouse release 008"
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <label className="block text-xs font-medium text-ink-950">
          Related donor contribution reference <span className="font-normal text-khaki-600">(optional; transaction hash or local donation ID)</span>
          <input
            value={relatedDonationReference}
            onChange={(event) => setRelatedDonationReference(event.target.value)}
            placeholder="Link a general-fund contribution to this allocation"
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
          />
        </label>
        <button type="submit" disabled={!verifiedFamilies.length || !itemDetails.some((item) => item.label.trim())} className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50">
          <Send className="h-4 w-4" /> Allocate &amp; notify family
        </button>
        {!verifiedFamilies.length && <p className="text-xs text-khaki-600">No verified family records are currently eligible for allocation.</p>}
        {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
        {notice && <p role="status" className="text-xs font-semibold text-verified-700">{notice}</p>}
      </form>

      <section>
        <h3 className="mb-3 text-sm font-semibold text-ink-950">Allocation and claim history</h3>
        {reliefAllocations.length === 0 ? (
          <p className="rounded-lg border border-dashed border-paper-300 p-4 text-sm text-khaki-600">No relief packages have been allocated.</p>
        ) : (
          <div className="space-y-3">
            {reliefAllocations.map((allocation) => {
              const family = families.find((record) => record.id.toUpperCase() === allocation.familyId.toUpperCase());
              const location = family
                ? formatPhilippineLocation({ ...family, barangay: family.barangay })
                : allocation.barangay;
              return (
              <article key={allocation.id} className="rounded-lg border border-paper-300 bg-white/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-ink-950">{allocation.familyId} · {allocation.familyAlias}</h4>
                    <p className="mt-1 text-[11px] text-khaki-600">{location} · {formatDate(allocation.allocatedAt)} · {getReliefSourceLabel(allocation.sourceAgency)} · Recorded by {allocation.sourceName}</p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${allocation.status === "claimed_verified" ? "border-verified-500/30 bg-verified-500/10 text-verified-700" : "border-signal-500/30 bg-signal-500/10 text-signal-700"}`}>
                    {allocation.status === "claimed_verified" ? "Claimed & Verified" : "Ready for Claiming"}
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold text-ink-950">{formatPhp(allocation.allocatedAmountPhp)}</p>
                <ul className="mt-1 list-inside list-disc text-xs text-khaki-700">
                  {allocation.items.map((item, index) => <li key={`${allocation.id}-item-${index}`}>{item}</li>)}
                </ul>
                {allocation.itemDetails && allocation.itemDetails.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-paper-200 pt-2 text-xs text-[#334155]">
                    {allocation.itemDetails.map((item) => <li key={item.id}>{item.quantity} × {item.label} · {item.unitCostPhp > 0 ? `${formatPhp(item.unitCostPhp)} / unit` : "₱TBD / unit"}</li>)}
                  </ul>
                )}
                {allocation.status === "claimed_verified" && (
                  <div className="mt-3 border-t border-paper-200 pt-2">
                    <p className="mb-1 text-[11px] text-verified-700">Handover confirmed {allocation.claimedAt ? formatDate(allocation.claimedAt) : ""}</p>
                    <ReceiptProofViewer allocation={allocation} />
                  </div>
                )}
              </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
