import { useState } from "react";
import { Save } from "lucide-react";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { getRegionsForIslandGroup } from "../../data/philippineLocations";
import type { Family, IslandGroup, UrgencyLevel } from "../../types";
import { URGENCY_LEVELS } from "../../lib/urgency";
import { notifyToast } from "../../lib/toast";
import { HouseholdCompositionFields } from "../families/HouseholdCompositionFields";
import { SpecificNeedsEditor } from "./SpecificNeedsEditor";
import { calculateReliefAllocation } from "../../utils/reliefAllocation";
import { ReliefPlanSummary } from "../families/ReliefPlanSummary";

export function FamilyRegistryEditor() {
  const { families, updateFamily } = useFamilyRegistry();
  const [selectedId, setSelectedId] = useState(families[0]?.id ?? "");
  const selected = families.find((family) => family.id === selectedId) ?? families[0];
  const [draft, setDraft] = useState<Family | undefined>(selected);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const regionOptions = getRegionsForIslandGroup(draft?.islandGroup ?? "Mindanao");

  function choose(id: string) {
    setSelectedId(id);
    setDraft(families.find((family) => family.id === id));
    setConfirmation(null);
  }

  function update(patch: Partial<Family>) {
    setDraft((current) => current ? { ...current, ...patch } : current);
  }

  function save() {
    if (!draft) return;
    updateFamily(draft);
    setConfirmation(`${draft.id} updated. The public Family Registry now reflects this record.`);
    notifyToast(`${draft.id} family record updated.`);
  }

  if (!draft) return <p className="text-sm text-khaki-600">No family records available.</p>;
  const reliefPlan = calculateReliefAllocation({
    urgency: draft.urgency,
    members: draft.members,
    infantsToddlers: draft.infantsToddlers,
    seniors: draft.seniors,
    pwds: draft.pwds,
    femaleMenstruatingAge: draft.femaleMenstruatingAge,
  });

  return <div className="space-y-5">
    <div><h3 className="font-display text-lg font-bold text-ink-950">Edit Family Registry</h3><p className="mt-1 text-xs text-khaki-700">Update the affected household's public alias, needs status, and delivery progress.</p></div>
    <label className="block text-xs font-medium text-ink-950">Family record<select value={selectedId} onChange={(event) => choose(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">{families.map((family) => <option key={family.id} value={family.id}>{family.id} · {family.alias}</option>)}</select></label>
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
    <HouseholdCompositionFields
      value={{
        members: draft.members,
        householdSize: draft.householdSize,
        infantsToddlers: draft.infantsToddlers,
        seniors: draft.seniors,
        pwds: draft.pwds,
        femaleMenstruatingAge: draft.femaleMenstruatingAge,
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
    {confirmation && <div className="rounded-lg border border-verified-500/30 bg-verified-500/8 px-4 py-3 text-xs text-verified-700">{confirmation}</div>}
  </div>;
}
