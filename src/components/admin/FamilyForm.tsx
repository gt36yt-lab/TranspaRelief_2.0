import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { formatPhp } from "../../lib/format";
import { notifyToast } from "../../lib/toast";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { useDisasters } from "../../context/DisasterContext";
import { LEGACY_FAMILY_LOCATION } from "../../data/philippineLocations";
import type { Family, FamilyNeedItem, IslandGroup } from "../../types";
import { verifyHouseholdIdentity } from "../../lib/identity";
import { normalizeUrgencyValue, URGENCY_LEVELS } from "../../lib/urgency";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../PsgcLocationPicker";
import { HouseholdCompositionFields } from "../families/HouseholdCompositionFields";
import { DEFAULT_HOUSEHOLD_COMPOSITION, type HouseholdComposition } from "../families/householdComposition";
import { SpecificNeedsEditor } from "./SpecificNeedsEditor";
import { calculateReliefAllocation } from "../../utils/reliefAllocation";
import { ReliefPlanSummary } from "../families/ReliefPlanSummary";

function makeFamilyId() {
  return `FAM-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function FamilyForm() {
  const [locationSelection, setLocationSelection] = useState<PsgcLocationSelection>({
    ...LEGACY_FAMILY_LOCATION,
    barangay: "Poblacion",
  });
  const [disasterName, setDisasterName] = useState("Typhoon Salakot");
  const [composition, setComposition] = useState<HouseholdComposition>(DEFAULT_HOUSEHOLD_COMPOSITION);
  const [urgency, setUrgency] = useState<Family["urgency"]>("Moderate Priority");
  const [needs, setNeeds] = useState<FamilyNeedItem[]>([
    { id: "draft-initial", label: "Emergency Food Packs", quantity: 2, unitCostPhp: 750 },
  ]);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [smsPayload, setSmsPayload] = useState<string | null>(null);
  const [smsImport, setSmsImport] = useState("");
  const [identityReference, setIdentityReference] = useState("");
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const { queueFamily, pendingFamilies, syncPendingFamilies } = useFamilyRegistry();
  const { disasters } = useDisasters();
  const activeDisasters = disasters.filter((disaster) =>
    disaster.status !== "Rejected" && disaster.status !== "Closed",
  );

  const total = needs.reduce((s, n) => s + n.quantity * n.unitCostPhp, 0);
  const reliefPlan = calculateReliefAllocation({ urgency, ...composition });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (
      locationSelection.islandGroup === "all"
      || !locationSelection.regionPsgcCode
      || !locationSelection.provincePsgcCode
      || !locationSelection.cityPsgcCode
      || !locationSelection.barangayPsgcCode
    ) {
      setConfirmation("Select a complete official region, province, city, and barangay before registering.");
      return;
    }
    setVerifying(true);
    const nextId = makeFamilyId();
    const verification = await verifyHouseholdIdentity(identityReference);
    setVerificationNote(verification.message);
    const family: Family = {
      id: nextId,
      alias: `Family #${nextId}`,
      disasterName: disasterName.trim() || activeDisasters[0]?.title || "Unspecified incident",
      islandGroup: locationSelection.islandGroup,
      region: locationSelection.region,
      province: locationSelection.province,
      cityMunicipality: locationSelection.cityMunicipality,
      barangay: locationSelection.barangay,
      regionPsgcCode: locationSelection.regionPsgcCode,
      provincePsgcCode: locationSelection.provincePsgcCode,
      cityPsgcCode: locationSelection.cityPsgcCode,
      barangayPsgcCode: locationSelection.barangayPsgcCode,
      ...composition,
      urgency,
      needs: needs.map((need) => ({ ...need })),
      amountFundedPhp: 0,
      deliveryStatus: "pending",
      registeredOn: new Date().toISOString().slice(0, 10),
      identityHash: verification.identityHash,
      identityStatus: verification.status,
      identitySource: verification.source,
    };
    queueFamily(family);
    const queued = !navigator.onLine;
    setConfirmation(
      `${nextId} ${queued ? "saved offline" : "registered"} in ${locationSelection.barangay} — ${needs.length} need${needs.length !== 1 ? "s" : ""} totaling ${formatPhp(total)} ${queued ? "queued for sync" : "added to the master inventory"}.`,
    );
    notifyToast(`${nextId} ${queued ? "saved offline" : "registered"} in ${locationSelection.barangay}.`);
    const encodedNeeds = needs.map((need) => `${need.label}:${need.quantity}`).join(",");
    setSmsPayload([
      "TR",
      "FAM3",
      nextId,
      locationSelection.islandGroup,
      locationSelection.region,
      locationSelection.regionPsgcCode,
      locationSelection.province,
      locationSelection.provincePsgcCode,
      locationSelection.cityMunicipality,
      locationSelection.cityPsgcCode,
      locationSelection.barangay,
      locationSelection.barangayPsgcCode,
      String(composition.members),
      urgency,
      encodedNeeds,
      disasterName,
      String(composition.infantsToddlers),
      String(composition.seniors),
      String(composition.pwds),
      // Preserve the legacy FAM3 slot; current readers also receive both independent counts.
      String(composition.femaleCount),
      String(composition.femaleCount),
      String(composition.pregnantCount),
    ].map((part, index) => index < 3 ? part : encodeURIComponent(part)).join("|"));
    setIdentityReference("");
    setNeeds([{ id: "draft-after-submit", label: "", quantity: 1, unitCostPhp: 0 }]);
    setComposition(DEFAULT_HOUSEHOLD_COMPOSITION);
    setVerifying(false);
  }

  function importSmsPayload() {
    const parts = smsImport.trim().split("|");
    if (parts[0] !== "TR" || !["FAM", "FAM2", "FAM3"].includes(parts[1])) {
      setConfirmation("Invalid relay payload. Expected a TR|FAM, TR|FAM2, or TR|FAM3 SMS record.");
      return;
    }
    let importedFamily: Family;
    if (parts[1] === "FAM3") {
      if (parts.length < 16) {
        setConfirmation("Incomplete TR|FAM3 payload. Check the household location and needs fields.");
        return;
      }
      try {
        const [
          , , id, encodedGroup, encodedRegion, encodedRegionCode,
          encodedProvince, encodedProvinceCode, encodedCity, encodedCityCode,
          encodedBarangay, encodedBarangayCode, importedSize, encodedUrgency,
          encodedNeeds, encodedDisaster, encodedInfants = "0", encodedSeniors = "0",
          encodedPwds = "0", encodedLegacyFemaleCount = "0",
          encodedFemaleCount = encodedLegacyFemaleCount, encodedPregnantCount = "0",
        ] = parts;
        const importedGroup = decodeURIComponent(encodedGroup) as IslandGroup;
        if (!["Luzon", "Visayas", "Mindanao"].includes(importedGroup)) throw new Error("Invalid island group");
        const importedNeeds = decodeURIComponent(encodedNeeds);
        importedFamily = {
          id,
          alias: `Family #${id}`,
          disasterName: decodeURIComponent(encodedDisaster) || "Unspecified incident",
          islandGroup: importedGroup,
          region: decodeURIComponent(encodedRegion),
          regionPsgcCode: decodeURIComponent(encodedRegionCode),
          province: decodeURIComponent(encodedProvince),
          provincePsgcCode: decodeURIComponent(encodedProvinceCode),
          cityMunicipality: decodeURIComponent(encodedCity),
          cityPsgcCode: decodeURIComponent(encodedCityCode),
          barangay: decodeURIComponent(encodedBarangay),
          barangayPsgcCode: decodeURIComponent(encodedBarangayCode),
          members: Number(importedSize) || 1,
          householdSize: Number(importedSize) || 1,
          infantsToddlers: Number(decodeURIComponent(encodedInfants)) || 0,
          seniors: Number(decodeURIComponent(encodedSeniors)) || 0,
          pwds: Number(decodeURIComponent(encodedPwds)) || 0,
          femaleCount: Number(decodeURIComponent(encodedFemaleCount)) || 0,
          pregnantCount: Number(decodeURIComponent(encodedPregnantCount)) || 0,
          femaleMenstruatingAge: Number(decodeURIComponent(encodedLegacyFemaleCount)) || 0,
          urgency: normalizeUrgencyValue(decodeURIComponent(encodedUrgency)),
          needs: importedNeeds.split(",").filter(Boolean).map((entry, index) => {
            const [label, quantity] = entry.split(":");
            return { id: `sms-${index}`, label, quantity: Number(quantity) || 1, unitCostPhp: 0 };
          }),
          amountFundedPhp: 0,
          deliveryStatus: "pending",
          registeredOn: new Date().toISOString().slice(0, 10),
        };
      } catch {
        setConfirmation("The TR|FAM3 payload contains an invalid location or encoding.");
        return;
      }
    } else if (parts[1] === "FAM2") {
      if (parts.length < 12) {
        setConfirmation("Incomplete TR|FAM2 payload. Check the household location and needs fields.");
        return;
      }
      try {
        const [, , id, encodedGroup, encodedRegion, encodedProvince, encodedCity, encodedBarangay, importedSize, importedUrgency, encodedNeeds, encodedDisaster] = parts;
        const importedGroup = decodeURIComponent(encodedGroup) as IslandGroup;
        if (!["Luzon", "Visayas", "Mindanao"].includes(importedGroup)) throw new Error("Invalid island group");
        const importedNeeds = decodeURIComponent(encodedNeeds);
        importedFamily = {
          id,
          alias: `Family #${id}`,
          disasterName: decodeURIComponent(encodedDisaster) || "Unspecified incident",
          islandGroup: importedGroup,
          region: decodeURIComponent(encodedRegion),
          province: decodeURIComponent(encodedProvince),
          cityMunicipality: decodeURIComponent(encodedCity),
          barangay: decodeURIComponent(encodedBarangay),
          members: Number(importedSize) || 1,
          householdSize: Number(importedSize) || 1,
          infantsToddlers: 0,
          seniors: 0,
          pwds: 0,
          femaleCount: 0,
          pregnantCount: 0,
          femaleMenstruatingAge: 0,
          urgency: normalizeUrgencyValue(decodeURIComponent(importedUrgency)),
          needs: importedNeeds.split(",").filter(Boolean).map((entry, index) => {
            const [label, quantity] = entry.split(":");
            return { id: `sms-${index}`, label, quantity: Number(quantity) || 1, unitCostPhp: 0 };
          }),
          amountFundedPhp: 0,
          deliveryStatus: "pending",
          registeredOn: new Date().toISOString().slice(0, 10),
        };
      } catch {
        setConfirmation("The TR|FAM2 payload contains an invalid location or encoding.");
        return;
      }
    } else {
      if (parts.length < 7) {
        setConfirmation("Incomplete TR|FAM payload. Check the original legacy relay fields.");
        return;
      }
      const [,, id, importedBarangay, importedSize, importedUrgency, importedNeeds] = parts;
      importedFamily = {
        id,
        alias: `Family #${id}`,
        disasterName: "Typhoon Salakot",
        barangay: importedBarangay,
        members: Number(importedSize) || 1,
        householdSize: Number(importedSize) || 1,
        infantsToddlers: 0,
        seniors: 0,
        pwds: 0,
        femaleCount: 0,
        pregnantCount: 0,
        femaleMenstruatingAge: 0,
        urgency: normalizeUrgencyValue(importedUrgency),
        needs: importedNeeds.split(",").filter(Boolean).map((entry, index) => {
          const [label, quantity] = entry.split(":");
          return { id: `sms-${index}`, label, quantity: Number(quantity) || 1, unitCostPhp: 0 };
        }),
        amountFundedPhp: 0,
        deliveryStatus: "pending",
        registeredOn: new Date().toISOString().slice(0, 10),
      };
    }
    queueFamily(importedFamily);
    setConfirmation(`${importedFamily.id} imported from SMS relay and ${navigator.onLine ? "added to the registry" : "queued offline"}.`);
    notifyToast(`${importedFamily.id} imported from SMS relay.`);
    setSmsImport("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-ink-950">
          Register a Family
        </h3>
        <p className="mt-1 text-xs text-khaki-700">
          LGU personnel across the Philippines log new households and itemize what they need.
          Aliases are generated automatically — never store real names here.
        </p>
      </div>

      <PsgcLocationPicker value={locationSelection} onChange={setLocationSelection} required />
      <HouseholdCompositionFields value={composition} onChange={setComposition} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-xs font-medium text-ink-950">
          Urgency
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value as typeof urgency)}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
          >
            {URGENCY_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-xs font-medium text-ink-950">Affected disaster / incident
        <select value={disasterName} onChange={(event) => setDisasterName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500">
          {activeDisasters.length === 0 && <option value="Unspecified incident">Unspecified incident</option>}
          {activeDisasters.map((disaster) => <option key={disaster.id} value={disaster.title}>{disaster.title} · {disaster.region}</option>)}
        </select>
      </label>

      <div className="rounded-xl border border-verified-500/30 bg-verified-500/5 p-4">
        <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10px] font-bold uppercase tracking-widest text-verified-700">Privacy-preserving identity check</span><span className="text-[10px] text-verified-700">SHA-256 · raw value discarded</span></div>
        <p className="mt-2 text-xs leading-relaxed text-khaki-700">Enter a National ID or existing LGU household reference. The browser hashes it before any sync; only the hash and verification result are attached to the family record.</p>
        <input type="password" value={identityReference} onChange={(event) => setIdentityReference(event.target.value)} placeholder="National ID or LGU reference" autoComplete="off" className="mt-3 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-verified-500" />
        {verificationNote && <p className="mt-2 text-xs font-medium text-verified-700">{verificationNote}</p>}
      </div>

      <div className="space-y-3">
        <ReliefPlanSummary plan={reliefPlan} />
        <button type="button" onClick={() => {
          setNeeds(reliefPlan.items);
        }} className="rounded-full border border-verified-500/40 px-3 py-1.5 text-xs font-semibold text-verified-700 hover:bg-verified-500/10">
          Auto-Fill Standard Tier Allocation
        </button>
        <SpecificNeedsEditor items={needs} onChange={setNeeds} title="Specific needs / itemized allocation" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper-200 pt-4">
        <span className="text-sm text-khaki-700">
          {total > 0 && needs.some((need) => need.unitCostPhp <= 0) ? "Known-price subtotal: " : "Estimated total: "}
          <span className="font-mono-num font-semibold text-ink-950">
            {total > 0 ? formatPhp(total) : "TBD"}
          </span>
          {total > 0 && needs.some((need) => need.unitCostPhp <= 0) && " · additional items TBD"}
        </span>
        <button
          type="submit"
          disabled={verifying}
          className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800"
        >
          <UserPlus className="h-4 w-4" /> {verifying ? "Checking identity…" : "Register family"}
        </button>
      </div>

      <div className="rounded-xl border border-signal-500/30 bg-signal-500/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-signal-700">Field mode · {pendingFamilies.length} queued</span>
          <span className={`text-[11px] font-semibold ${navigator.onLine ? "text-verified-700" : "text-alert-700"}`}>{navigator.onLine ? "Online · sync ready" : "Offline · saved locally"}</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-khaki-700">Records are stored on this device during an outage and replayed automatically when connectivity returns. For SMS relay, send this compact payload to the configured LGU relay number.</p>
        {smsPayload && <div className="mt-3 flex flex-wrap gap-2"><code className="min-w-0 flex-1 rounded-md bg-paper-50 px-3 py-2 text-[10px] text-ink-950 break-all">{smsPayload}</code><a href={`sms:?body=${encodeURIComponent(smsPayload)}`} className="rounded-full bg-signal-500 px-3 py-2 text-[11px] font-semibold text-ink-1000">Open SMS</a></div>}
        {pendingFamilies.length > 0 && <button type="button" onClick={syncPendingFamilies} className="mt-3 text-xs font-semibold text-signal-700 underline underline-offset-2">Sync queued records now</button>}
        <div className="mt-4 border-t border-signal-500/20 pt-3"><label className="block text-[11px] font-semibold text-ink-950">Import incoming SMS relay payload<textarea value={smsImport} onChange={(event) => setSmsImport(event.target.value)} rows={2} placeholder="TR|FAM|FAM-1234|Amas|5|Very High Priority|Emergency Food Packs:2" className="mt-1.5 w-full resize-none rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 font-mono text-[10px] focus:border-signal-500" /></label><button type="button" onClick={importSmsPayload} disabled={!smsImport.trim()} className="mt-2 rounded-full border border-signal-500/50 px-3 py-1.5 text-[11px] font-semibold text-signal-700 disabled:opacity-40">Import SMS record</button></div>
      </div>

      {confirmation && (
        <div className="rounded-lg border border-verified-500/30 bg-verified-500/8 px-4 py-3 text-xs text-verified-700">
          {confirmation}
        </div>
      )}
    </form>
  );
}
