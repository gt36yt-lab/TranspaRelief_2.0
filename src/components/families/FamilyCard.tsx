import { MapPin, Users } from "lucide-react";
import type { Family, UrgencyLevel } from "../../types";
import { getFamilyTotalCostPhp } from "../../data/mockData";
import { formatPhp } from "../../lib/format";
import { Badge } from "../ui/Badge";
import { StampBadge } from "../ui/StampBadge";
import { ProgressBar } from "../ui/ProgressBar";
import { NeedsPriorityBadge } from "../NeedsPriorityBadge";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { ReceiptProofViewer } from "../relief/ReceiptProofViewer";
import { formatUrgencyLabel, normalizeUrgencyValue } from "../../lib/urgency";
import { formatPhilippineLocation, LEGACY_FAMILY_LOCATION } from "../../data/philippineLocations";

const URGENCY_TONE: Record<UrgencyLevel, "alert" | "signal" | "khaki" | "verified"> = {
  "Very High Priority": "alert",
  "High Priority": "signal",
  "Moderate Priority": "khaki",
  "Low Priority": "verified",
};

const DELIVERY_STAMP = {
  delivered: { label: "Delivered", tone: "verified" },
  claimed_verified: { label: "Claimed & Verified", tone: "verified" },
  in_transit: { label: "In transit", tone: "transit" },
  pending: { label: "Pending", tone: "pending" },
} as const;

export function FamilyCard({ family }: { family: Family }) {
  const { reliefAllocations } = useFamilyRegistry();
  const totalCost = getFamilyTotalCostPhp(family);
  const pct = totalCost > 0 ? (family.amountFundedPhp / totalCost) * 100 : 0;
  const urgency = normalizeUrgencyValue(family.urgency);
  const location = formatPhilippineLocation({
    islandGroup: family.islandGroup ?? LEGACY_FAMILY_LOCATION.islandGroup,
    region: family.region ?? LEGACY_FAMILY_LOCATION.region,
    province: family.province ?? LEGACY_FAMILY_LOCATION.province,
    cityMunicipality: family.cityMunicipality ?? LEGACY_FAMILY_LOCATION.cityMunicipality,
    barangay: family.barangay,
  });
  const stamp = DELIVERY_STAMP[family.deliveryStatus];
  const latestClaim = reliefAllocations
    .filter((allocation) => allocation.familyId.toUpperCase() === family.id.toUpperCase() && allocation.status === "claimed_verified")
    .sort((first, second) => new Date(second.claimedAt ?? "").getTime() - new Date(first.claimedAt ?? "").getTime())[0];

  return (
    <div className="flex flex-col rounded-xl border border-paper-300 bg-paper-50 p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-ink-950">
              {family.alias}
            </span>
            {family.identityStatus === "verified" && <span className="rounded-full bg-verified-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-verified-700">Identity verified</span>}
            {family.identityStatus === "manual_review" && <span className="rounded-full bg-signal-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-signal-700">Manual review</span>}
            {family.verificationStatus === "verified"
              ? <span className="rounded-full bg-verified-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-verified-700">Eligible for relief</span>
              : family.verificationStatus === "rejected"
                ? <span className="rounded-full bg-alert-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-alert-700">Verification rejected</span>
                : <span className="rounded-full bg-signal-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-signal-700">Inspection pending</span>}
          </div>
          <div className="mt-1 space-y-1 text-[11px] text-khaki-600">
            <div className="flex items-start gap-1">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{location}</span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              {family.householdSize} members
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          {family.latestNeedsAssessment ? (
            <NeedsPriorityBadge
              score={family.latestNeedsAssessment.weightedScore}
              level={family.latestNeedsAssessment.priorityLevel}
            />
          ) : (
            <Badge tone={URGENCY_TONE[urgency]}>{formatUrgencyLabel(urgency)}</Badge>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-lg bg-alert-500/8 px-3 py-2 text-xs text-alert-700">
        Affected by <span className="font-semibold">{family.disasterName}</span>
      </div>

      <ul className="mt-4 space-y-1.5 border-t border-paper-200 pt-3">
        {family.needs.map((n) => (
          <li key={n.id} className="flex justify-between text-xs text-ink-950/80">
            <span>
              {n.quantity} {n.label}
            </span>
            <span className="font-mono-num text-khaki-600">
              @ {formatPhp(n.unitCostPhp)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4">
        <div className="flex justify-between text-[11px] text-khaki-600">
          <span>{formatPhp(family.amountFundedPhp, { compact: true })} funded</span>
          <span>{formatPhp(totalCost, { compact: true })} total</span>
        </div>
        <ProgressBar percent={pct} tone="signal" size="sm" className="mt-1.5" />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <StampBadge label={stamp.label} tone={stamp.tone} />
        <span className="text-[10px] font-medium text-khaki-600">
          {family.verificationStatus === "verified" ? "Allocated by response team" : "Awaiting inspection"}
        </span>
      </div>
      {latestClaim && (
        <div className="mt-3 border-t border-paper-200 pt-3">
          <ReceiptProofViewer allocation={latestClaim} />
        </div>
      )}
    </div>
  );
}
