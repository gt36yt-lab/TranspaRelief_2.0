import { ChevronDown, ChevronUp, MapPin, Users } from "lucide-react";
import { useState } from "react";
import type { Family } from "../../types";
import { getFamilyTotalCostPhp } from "../../data/mockData";
import { formatPhp } from "../../lib/format";
import { StampBadge } from "../ui/StampBadge";
import { ProgressBar } from "../ui/ProgressBar";
import { NeedsPriorityBadge } from "../NeedsPriorityBadge";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { ReceiptProofViewer } from "../relief/ReceiptProofViewer";
import { formatPhilippineLocation, LEGACY_FAMILY_LOCATION } from "../../data/philippineLocations";
import { getFamilyPriorityDetails, getFamilyVulnerabilityNote } from "../../lib/familyAssessment";
import { getFamilyReliefAllocation } from "../../utils/reliefAllocation";
import { ReliefPlanSummary } from "./ReliefPlanSummary";

const DELIVERY_STAMP = {
  delivered: { label: "Delivered", tone: "verified" },
  claimed_verified: { label: "Claimed & Verified", tone: "verified" },
  in_transit: { label: "In transit", tone: "transit" },
  pending: { label: "Pending", tone: "pending" },
} as const;

function formatDeliveryTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Timestamp unavailable"
    : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

export function FamilyCard({ family }: { family: Family }) {
  const [expanded, setExpanded] = useState(false);
  const { reliefAllocations } = useFamilyRegistry();
  const totalCost = getFamilyTotalCostPhp(family);
  const pct = totalCost > 0 ? (family.amountFundedPhp / totalCost) * 100 : 0;
  const priorityDetails = getFamilyPriorityDetails(family);
  const vulnerabilityNote = getFamilyVulnerabilityNote(family);
  const identityVerified = family.identityVerified ?? family.identityStatus !== "manual_review";
  const hasReceivedRelief = ["delivered", "distributed", "claimed_verified"].includes(String(family.deliveryStatus));
  const isCritical = String(family.urgency).trim().toLocaleLowerCase("en") === "critical";
  const reliefPlan = getFamilyReliefAllocation(family);
  const location = formatPhilippineLocation({
    islandGroup: family.islandGroup ?? LEGACY_FAMILY_LOCATION.islandGroup,
    region: family.region ?? LEGACY_FAMILY_LOCATION.region,
    province: family.province ?? LEGACY_FAMILY_LOCATION.province,
    cityMunicipality: family.cityMunicipality ?? LEGACY_FAMILY_LOCATION.cityMunicipality,
    barangay: family.barangay,
  });
  const stamp = family.isIllustrative && family.deliveryStatus === "pending"
    ? { label: "Verified & Queued", tone: "pending" as const }
    : String(family.deliveryStatus) === "distributed"
      ? { label: "Delivered", tone: "verified" as const }
      : DELIVERY_STAMP[family.deliveryStatus];
  const latestClaim = reliefAllocations
    .filter((allocation) => allocation.familyId.toUpperCase() === family.id.toUpperCase() && allocation.status === "claimed_verified")
    .sort((first, second) => new Date(second.claimedAt ?? "").getTime() - new Date(first.claimedAt ?? "").getTime())[0];

  return (
    <div className="flex flex-col rounded-xl border border-paper-300 bg-paper-50 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-signal-500/40 hover:shadow-lg">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-sm font-bold text-[#0F172A]">#{family.id.toUpperCase()}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <NeedsPriorityBadge
                score={priorityDetails.score}
                level={priorityDetails.assessment.priorityLevel}
                critical={isCritical}
              />
              {identityVerified
                ? <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-950">Identity verified</span>
                : <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-950">Identity review</span>}
              <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                family.verificationStatus === "verified" ? "border-emerald-300 bg-emerald-100 text-emerald-950"
                  : family.verificationStatus === "rejected" ? "border-red-300 bg-red-100 text-red-950"
                    : "border-amber-300 bg-amber-100 text-amber-950"
              }`}>
                {family.verificationStatus === "verified" ? "Eligible" : family.verificationStatus === "rejected" ? "Not eligible" : "Eligibility pending"}
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`family-details-${family.id}`}
            onClick={() => setExpanded((open) => !open)}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-100"
          >
            {expanded ? "View Less" : "View More"}
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-950">
          Disaster: <span className="font-semibold">{family.disasterName}</span>
        </p>
      </div>
      {expanded && <div id={`family-details-${family.id}`} className="mt-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-ink-950">
              {family.alias}
            </span>
            {family.isIllustrative && <StampBadge label="Illustrative sample" tone="illustrative" className="!rotate-0 !border-emerald-700 !bg-emerald-100 !font-bold !text-emerald-900" />}
            {hasReceivedRelief && <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide !text-emerald-950">RELIEF DELIVERED</span>}
            {identityVerified && <span className="rounded-full bg-verified-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-verified-700">Identity verified</span>}
            {!identityVerified && <span className="rounded-full bg-signal-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-signal-700">Manual review</span>}
            {family.verificationStatus === "verified"
              ? <span className="rounded-full bg-verified-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-verified-700">Eligible for relief</span>
              : family.verificationStatus === "rejected"
                ? <span className="rounded-full bg-alert-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-alert-700">Verification rejected</span>
                : <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[9px] !font-semibold uppercase tracking-wide !text-amber-950">Inspection pending</span>}
          </div>
          <div className="mt-1 space-y-1 text-[11px] text-khaki-600">
            <div className="flex items-start gap-1">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{location}</span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              {family.members} members
            </div>
            <p className="pl-4 text-[10px] text-khaki-600">{vulnerabilityNote}</p>
            {family.verificationStatus === "verified" && family.verifiedByAgency && (
              <div className="text-[9px] font-medium text-verified-700">
                Eligibility verified by {family.verifiedByAgency}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <NeedsPriorityBadge
            score={priorityDetails.score}
            level={priorityDetails.assessment.priorityLevel}
            critical={isCritical}
          />
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
        Affected by <span className="font-semibold">{family.disasterName}</span>
      </div>

      <div className="mt-3 rounded-lg border border-paper-200 bg-white/70 px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[9px] font-semibold uppercase tracking-widest text-khaki-600">Weighted priority meter</span>
          <span className="font-mono text-[10px] font-bold tabular-nums text-ink-950">{priorityDetails.score.toFixed(2)} / 5.00</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-paper-200">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 transition-[width] duration-500" style={{ width: `${((priorityDetails.score - 1) / 4) * 100}%` }} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {([
            ["D", "Damage · 40%", priorityDetails.ratings.propertyDamage],
            ["U", "Urgency · 30%", priorityDetails.ratings.basicNeedsUrgency],
            ["V", "Vulnerability · 20%", priorityDetails.ratings.householdVulnerability],
            ["L", "Livelihood · 10%", priorityDetails.ratings.livelihoodLoss],
          ] as const).map(([label, factorLabel, score]) => (
            <div key={label} className="min-w-0 rounded-md border border-slate-200 bg-white p-2" title={`${factorLabel}: ${score} of 5`}>
              <span className="mb-1 flex items-center justify-between gap-1 text-[10px] font-semibold text-[#334155]">
                <span>{factorLabel}</span>
                <span className="shrink-0 font-mono tabular-nums">{score}/5</span>
              </span>
              <span className="flex gap-0.5" aria-hidden="true">
                {Array.from({ length: 5 }, (_, index) => (
                  <span key={index} className={`h-1.5 flex-1 rounded-full ${index < score ? "bg-gradient-to-r from-orange-500 to-red-400" : "bg-paper-200"}`} />
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 border-t border-paper-200 pt-2 text-[9px] text-khaki-600">
          Assessed by {priorityDetails.assessedBy}
          {priorityDetails.coVerifiedBy.length
            ? ` · Co-verified by ${priorityDetails.coVerifiedBy.join(", ")}`
            : ""}
        </p>
      </div>

      <ul className="mt-4 space-y-1.5 border-t border-paper-200 pt-3">
        {family.needs.map((n) => (
          <li key={n.id} className="flex justify-between text-xs">
            <span className="font-semibold text-[#0F172A]">
              {n.quantity} × {n.label}
            </span>
            <span className="font-mono-num text-[#334155]">
              {n.unitCostPhp > 0 ? `${formatPhp(n.unitCostPhp)} / unit` : "₱TBD / unit"}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-lg border border-paper-200 bg-white/70 p-3">
        <ReliefPlanSummary plan={reliefPlan} contentsLabel="View Kit Contents" />
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-[11px] text-khaki-600">
          <span>{formatPhp(family.amountFundedPhp, { compact: true })} funded</span>
          <span>{totalCost > 0 ? `${formatPhp(totalCost, { compact: true })} total` : "Total value TBD"}</span>
        </div>
        <ProgressBar percent={pct} tone="signal" size="sm" className="mt-1.5" />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <StampBadge
          label={stamp.label}
          tone={stamp.tone}
          className={stamp.tone === "pending" ? "!border-amber-300 !bg-amber-100 !font-semibold !text-amber-950" : ""}
        />
        <span className="text-[10px] font-medium text-khaki-600">
          {family.verificationStatus === "verified" ? "Allocated by response team" : "Awaiting inspection"}
        </span>
      </div>
      {family.proofOfDelivery && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-emerald-900">Proof-of-delivery receipt hash{family.isIllustrative ? " · illustrative" : ""}</p>
          <p className="mt-1 break-all font-mono text-[9px] text-emerald-800">{family.proofOfDelivery.reference}</p>
          <p className="mt-1 text-[9px] font-medium text-emerald-900">Recorded {formatDeliveryTimestamp(family.proofOfDelivery.recordedAt)}</p>
        </div>
      )}
      {hasReceivedRelief && !family.proofOfDelivery && (
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[10px] font-medium text-amber-950">
          Proof-of-delivery receipt is not recorded for this household.
        </p>
      )}
      {latestClaim && (
        <div className="mt-3 border-t border-paper-200 pt-3">
          <ReceiptProofViewer allocation={latestClaim} />
        </div>
      )}
      </div>}
    </div>
  );
}
