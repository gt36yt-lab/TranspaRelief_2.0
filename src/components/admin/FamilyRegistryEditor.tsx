import { useState } from "react";
import { Save, Sparkles } from "lucide-react";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { getRegionsForIslandGroup } from "../../data/philippineLocations";
import type { Family, IslandGroup, UrgencyLevel } from "../../types";
import { URGENCY_LEVELS } from "../../lib/urgency";
import { notifyToast } from "../../lib/toast";
import { HouseholdCompositionFields } from "../families/HouseholdCompositionFields";
import { SpecificNeedsEditor } from "./SpecificNeedsEditor";
import { calculateReliefAllocation } from "../../utils/reliefAllocation";
import { ReliefPlanSummary } from "../families/ReliefPlanSummary";
import { useAuth } from "../../context/AuthContext";
import { useSystemGovernance } from "../../context/SystemGovernanceContext";
import type { DeliveryProofOfDelivery } from "../../types";
import { sortFamiliesByUrgency } from "../../lib/familyUrgency";

export function FamilyRegistryEditor() {
  const { families, updateFamily } = useFamilyRegistry();
  const priorityFamilies = sortFamiliesByUrgency(families);
  const { user } = useAuth();
  const { hasPermission, simulatedOffline, isOnline } = useSystemGovernance();
  const [selectedId, setSelectedId] = useState(priorityFamilies[0]?.id ?? "");
  const selected = families.find((family) => family.id === selectedId) ?? families[0];
  const [draft, setDraft] = useState<Family | undefined>(selected);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [proofMethod, setProofMethod] = useState<DeliveryProofOfDelivery["method"]>(
    selected?.proofOfDelivery?.method ?? "receipt_reference",
  );
  const [proofReference, setProofReference] = useState(selected?.proofOfDelivery?.reference ?? "");
  const [error, setError] = useState<string | null>(null);
  const regionOptions = getRegionsForIslandGroup(draft?.islandGroup ?? "Mindanao");

  function choose(id: string) {
    const family = families.find((item) => item.id === id);
    setSelectedId(id);
    setDraft(family);
    setProofMethod(family?.proofOfDelivery?.method ?? "receipt_reference");
    setProofReference(family?.proofOfDelivery?.reference ?? "");
    setConfirmation(null);
    setError(null);
  }

  function update(patch: Partial<Family>) {
    setDraft((current) => current ? { ...current, ...patch } : current);
  }

  async function save() {
    if (!draft) return;
    setError(null);
    const transitionedToDelivered = selected?.deliveryStatus === "in_transit" && draft.deliveryStatus === "delivered";
    if (transitionedToDelivered && !proofReference.trim()) {
      setError("Attach a delivery receipt reference, QR scan code, or photo verification hash before marking this household delivered.");
      return;
    }
    if (transitionedToDelivered && !hasPermission(user, "Confirm Proof-of-Delivery")) {
      setError("Your current role is not permitted to confirm Proof-of-Delivery.");
      return;
    }
    const proofOfDelivery = proofReference.trim()
      ? {
          method: proofMethod,
          reference: proofReference.trim(),
          recordedAt: new Date().toISOString(),
          recordedBy: user?.name ?? "Authorized Agency",
        } satisfies DeliveryProofOfDelivery
      : draft.proofOfDelivery;
    const savedDraft = { ...draft, ...(proofOfDelivery ? { proofOfDelivery } : {}) };
    const offline = simulatedOffline || !isOnline;
    try {
      await updateFamily(savedDraft);
      setDraft(savedDraft);
      const message = offline
        ? `${draft.id} update saved to the Pending Offline Queue.`
        : `${draft.id} updated. The public Family Registry now reflects this record.`;
      setConfirmation(message);
      notifyToast(message);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save the household record.";
      setError(message);
      notifyToast(message, "error");
    }
  }

  if (!draft) return <p className="text-sm text-khaki-600">No family records available.</p>;
  const reliefPlan = calculateReliefAllocation({
    urgency: draft.urgency,
    members: draft.members,
    infantsToddlers: draft.infantsToddlers,
    seniors: draft.seniors,
    pwds: draft.pwds,
    femaleCount: draft.femaleCount,
    pregnantCount: draft.pregnantCount,
    femaleMenstruatingAge: draft.femaleMenstruatingAge,
  });

  return <div className="space-y-5">
    <div><h3 className="font-display text-lg font-bold text-ink-950">Edit Family Registry</h3><p className="mt-1 text-xs text-khaki-700">Update the affected household's public alias, needs status, and delivery progress.</p></div>
    <label className="block text-xs font-medium text-ink-950">Family record · urgency-first<select value={selectedId} onChange={(event) => choose(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">{priorityFamilies.map((family) => <option key={family.id} value={family.id}>{family.latestNeedsAssessment?.weightedScore.toFixed(2) ?? "—"} · {family.latestNeedsAssessment?.priorityLevel.replace("_", " ") ?? family.urgency} · {family.id} · {family.alias}</option>)}</select></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-xs font-medium text-ink-950">Public alias<input value={draft.alias} onChange={(event) => update({ alias: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">Specific disaster<input value={draft.disasterName} onChange={(event) => update({ disasterName: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">Island group<select value={draft.islandGroup ?? "Mindanao"} onChange={(event) => {
        const islandGroup = event.target.value as IslandGroup;
        update({ islandGroup, region: getRegionsForIslandGroup(islandGroup)[0]?.label ?? "" });
      }} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">{(["Luzon", "Visayas", "Mindanao"] as IslandGroup[]).map((group) => <option key={group}>{group}</option>)}</select></label>
      <label className="text-xs font-medium text-ink-950">Region<select value={draft.region ?? ""} onChange={(event) => update({ region: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">{regionOptions.map((option) => <option key={option.code} value={option.label}>{option.label}</option>)}</select></label>
      <label className="text-xs font-medium text-ink-950">Province<input required value={draft.province ?? ""} onChange={(event) => update({ province: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">City / Municipality<input required value={draft.cityMunicipality ?? ""} onChange={(event) => update({ cityMunicipality: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">Barangay<input value={draft.barangay} onChange={(event) => update({ barangay: event.target.value })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">Urgency<select value={draft.urgency} onChange={(event) => update({ urgency: event.target.value as UrgencyLevel })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">{URGENCY_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
      <label className="text-xs font-medium text-ink-950">Amount funded (PHP)<input type="number" min={0} value={draft.amountFundedPhp} onChange={(event) => update({ amountFundedPhp: Number(event.target.value) })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium text-ink-950">Delivery status<select disabled={draft.deliveryStatus === "claimed_verified"} value={draft.deliveryStatus} onChange={(event) => update({ deliveryStatus: event.target.value as Family["deliveryStatus"] })} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm disabled:opacity-70"><option value="pending">Pending</option><option value="in_transit">In transit</option><option value="delivered">Delivered</option><option value="claimed_verified">Claimed &amp; Verified (receipt submitted)</option></select></label>
    </div>
    {(draft.deliveryStatus === "in_transit" || draft.deliveryStatus === "delivered") && (
      <section className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-emerald-950">Proof-of-Delivery verification</h4>
            <p className="mt-1 text-[11px] text-emerald-900">Required when changing an in-transit household to Delivered.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setProofMethod("photo_verification_hash");
              setProofReference(`POD-DEMO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/30 bg-white px-3 py-1.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <Sparkles className="h-3.5 w-3.5" /> Generate sample proof
          </button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <label className="text-xs font-medium text-ink-950">Verification type
            <select value={proofMethod} onChange={(event) => setProofMethod(event.target.value as DeliveryProofOfDelivery["method"])} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm">
              <option value="receipt_reference">Delivery Receipt Reference</option>
              <option value="qr_scan_code">QR Scan Code</option>
              <option value="photo_verification_hash">Photo Verification Hash</option>
            </select>
          </label>
          <label className="text-xs font-medium text-ink-950">{proofMethod === "receipt_reference" ? "Delivery Receipt Reference" : proofMethod === "qr_scan_code" ? "QR Scan Code" : "Photo Verification Hash"}
            <input value={proofReference} onChange={(event) => setProofReference(event.target.value)} placeholder="Enter verification reference or hash" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-mono text-sm" />
          </label>
        </div>
        {draft.proofOfDelivery && <p className="mt-2 break-all text-[10px] text-emerald-900">Existing proof recorded {new Date(draft.proofOfDelivery.recordedAt).toLocaleString()} · {draft.proofOfDelivery.reference}</p>}
      </section>
    )}
    <HouseholdCompositionFields
      value={{
        members: draft.members,
        householdSize: draft.householdSize,
        infantsToddlers: draft.infantsToddlers,
        seniors: draft.seniors,
        pwds: draft.pwds,
        femaleCount: draft.femaleCount,
        pregnantCount: draft.pregnantCount,
      }}
      onChange={(composition) => update(composition)}
    />
    <div className="space-y-3">
      <ReliefPlanSummary plan={reliefPlan} />
      <button type="button" onClick={() => update({ needs: reliefPlan.items })} className="rounded-full border border-verified-500/40 px-3 py-1.5 text-xs font-semibold text-verified-700 hover:bg-verified-500/10">
        Auto-Fill Standard Tier Allocation
      </button>
      <SpecificNeedsEditor items={draft.needs} onChange={(needs) => update({ needs })} />
    </div>
    <button type="button" onClick={save} className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800"><Save className="h-4 w-4" /> Save family record</button>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">{error}</p>}
    {confirmation && <div className="rounded-lg border border-verified-500/30 bg-verified-500/8 px-4 py-3 text-xs text-verified-700">{confirmation}</div>}
  </div>;
}
