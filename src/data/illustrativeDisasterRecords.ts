import type { Family, LedgerInflow, LedgerOutflow } from "../types";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel, NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";
import { ensureFamilyPresentationData } from "../lib/familyAssessment";
import { calculateReliefAllocation } from "../utils/reliefAllocation";
import { initialDisasters } from "./disasters";

const FAMILY_IDS = [
  ["FAM-0614", "FAM-0628", "FAM-0632"],
  ["FAM-0703", "FAM-0711", "FAM-0719"],
  ["FAM-0745", "FAM-0752", "FAM-0758"],
  ["FAM-0812", "FAM-0819", "FAM-0826"],
  ["FAM-0834", "FAM-0841", "FAM-0848"],
  ["FAM-0855", "FAM-0862", "FAM-0869"],
  ["FAM-0876", "FAM-0883", "FAM-0890"],
  ["FAM-0901", "FAM-0908", "FAM-0915"],
  ["FAM-0922", "FAM-0929", "FAM-0936"],
] as const;

const FAMILY_PROFILES = [
  {
    members: 5,
    infantsToddlers: 1,
    seniors: 0,
    pwds: 0,
    pregnantOrLactatingMembers: 0,
    femaleCount: 2,
    pregnantCount: 0,
    femaleMenstruatingAge: 2,
    urgencyRatings: { propertyDamage: 5, basicNeedsUrgency: 5, householdVulnerability: 4, livelihoodLoss: 4 },
    deliveryStatus: "in_transit",
  },
  {
    members: 4,
    infantsToddlers: 0,
    seniors: 1,
    pwds: 0,
    pregnantOrLactatingMembers: 1,
    femaleCount: 1,
    pregnantCount: 1,
    femaleMenstruatingAge: 1,
    urgencyRatings: { propertyDamage: 4, basicNeedsUrgency: 4, householdVulnerability: 3, livelihoodLoss: 3 },
    deliveryStatus: "delivered",
  },
  {
    members: 7,
    infantsToddlers: 2,
    seniors: 1,
    pwds: 1,
    pregnantOrLactatingMembers: 0,
    femaleCount: 3,
    pregnantCount: 0,
    femaleMenstruatingAge: 3,
    urgencyRatings: { propertyDamage: 3, basicNeedsUrgency: 3, householdVulnerability: 2, livelihoodLoss: 2 },
    deliveryStatus: "pending",
  },
] as const;

const SAMPLE_ASSESSORS = ["LGU", "CDRRMO", "DSWD"] as const;
const ANOMALY_SAMPLE_FAMILY_IDS = new Set(["FAM-0614", "FAM-0703", "FAM-0834"]);

export function illustrativeHash(value: string): string {
  let state = 0x811c9dc5;
  for (const character of value) {
    state = Math.imul(state ^ character.charCodeAt(0), 0x01000193);
  }
  let output = "";
  for (let index = 0; index < 64; index += 1) {
    state = Math.imul(state ^ (index + 1), 0x01000193);
    output += ((state >>> 28) & 0xf).toString(16);
  }
  return output;
}

function createIllustrativeFamily(
  disasterIndex: number,
  profileIndex: number,
  familyId: string,
): Family {
  const disaster = initialDisasters[disasterIndex + 1];
  const profile = FAMILY_PROFILES[profileIndex];
  const assessor = SAMPLE_ASSESSORS[(disasterIndex + profileIndex) % SAMPLE_ASSESSORS.length];
  const weightedScore = calculateWeightedNeedsScore(profile.urgencyRatings);
  const priorityLevel = getNeedsPriorityLevel(weightedScore);
  const assessmentAt = new Date(Date.now() - (disasterIndex * 12 + profileIndex * 5 + 2) * 60 * 60 * 1000).toISOString();
  const maternalNote = profile.pregnantCount
    ? " One pregnant or lactating member is included in the care plan."
    : "";
  const anomalyNote = ANOMALY_SAMPLE_FAMILY_IDS.has(familyId)
    ? " An extra water-ration request is retained as an illustrative field-review flag."
    : "";
  const deliveryStatus = profile.deliveryStatus;
  const proofOfDelivery = deliveryStatus === "delivered"
    ? {
        method: "receipt_reference" as const,
        reference: illustrativeHash(`pod-receipt:${familyId}`),
        recordedAt: new Date(Date.now() - (disasterIndex * 7 + 3) * 60 * 60 * 1000).toISOString(),
        recordedBy: `${assessor} regional distribution desk · illustrative`,
      }
    : undefined;
  const family: Family = {
    id: familyId,
    alias: `Family #${familyId}`,
    disasterName: disaster.title,
    islandGroup: disaster.islandGroup,
    region: disaster.region,
    province: disaster.province,
    cityMunicipality: disaster.cityMunicipality,
    barangay: disaster.barangaysAffected[profileIndex % disaster.barangaysAffected.length],
    members: profile.members,
    householdSize: profile.members,
    infantsToddlers: profile.infantsToddlers,
    seniors: profile.seniors,
    pwds: profile.pwds,
    pregnantOrLactatingMembers: profile.pregnantOrLactatingMembers,
    femaleCount: profile.femaleCount,
    pregnantCount: profile.pregnantCount,
    femaleMenstruatingAge: profile.femaleMenstruatingAge,
    urgency: NEEDS_PRIORITY_LABELS[priorityLevel],
    needs: [],
    amountFundedPhp: [7200, 5200, 3100][profileIndex],
    deliveryStatus,
    isIllustrative: true,
    registeredOn: `2026-11-${String(20 + (disasterIndex + profileIndex) % 10).padStart(2, "0")}`,
    identityHash: illustrativeHash(`family-id:${familyId}`),
    identityStatus: "verified",
    identityVerified: true,
    identitySource: "demo-lgu-registry",
    verificationStatus: "verified",
    verifiedByAgency: assessor,
    verifiedByName: `${assessor} sample review desk`,
    ...(proofOfDelivery ? { proofOfDelivery } : {}),
    latestNeedsAssessment: {
      id: `assessment-${familyId}`,
      familyId,
      barangay: disaster.barangaysAffected[profileIndex % disaster.barangaysAffected.length],
      assessorName: `${assessor} sample field team`,
      assessorRole: "lgu",
      assessedAt: assessmentAt,
      ratings: { ...profile.urgencyRatings },
      weightedScore,
      priorityLevel,
      members: profile.members,
      infantsToddlers: profile.infantsToddlers,
      seniors: profile.seniors,
      pwds: profile.pwds,
      femaleCount: profile.femaleCount,
      pregnantCount: profile.pregnantCount,
      femaleMenstruatingAge: profile.femaleMenstruatingAge,
      observations: `Illustrative household assessment for ${disaster.title}; property condition and immediate needs verified for prototype display.${maternalNote}${anomalyNote}`,
      assessedByAgency: assessor,
      coVerifiedByAgencies: [assessor === "LGU" ? "CDRRMO" : "LGU", "DSWD"],
    },
  };
  const plan = calculateReliefAllocation({
    priorityLevel,
    members: family.members,
    infantsToddlers: family.infantsToddlers,
    seniors: family.seniors,
    pwds: family.pwds,
    femaleCount: family.femaleCount,
    pregnantCount: family.pregnantCount,
    pregnantOrLactatingMembers: family.pregnantOrLactatingMembers,
    femaleMenstruatingAge: family.femaleMenstruatingAge,
  });
  family.needs = plan.items.map((item) => ({
    id: item.id,
    label: item.label,
    quantity: ANOMALY_SAMPLE_FAMILY_IDS.has(familyId) && item.id === "individual-water-ration"
      ? item.quantity + 4
      : item.quantity,
    unitCostPhp: item.unitCostPhp,
  }));
  return ensureFamilyPresentationData(family);
}

export const illustrativeFamilies: Family[] = FAMILY_IDS.flatMap((ids, disasterIndex) =>
  ids.map((familyId, profileIndex) => createIllustrativeFamily(disasterIndex, profileIndex, familyId)),
);

const DONOR_NAMES = [
  "GCash demo checkout",
  "Manila Civic Relief Foundation",
  "Overseas Filipino Bayanihan Pool",
  "BPI Relief Match",
  "Davao Chamber of Commerce",
  "Cebu Tech Community Fund",
] as const;
const DONATION_AMOUNTS_PHP = [
  [125_000, 85_500],
  [240_000, 96_000],
  [85_500, 72_000],
  [310_000, 125_000],
  [175_000, 90_000],
  [92_500, 64_000],
  [208_000, 112_500],
  [156_500, 88_000],
  [133_000, 76_500],
  [99_500, 58_000],
] as const;
const RELIEF_POOLS = ["Food & Water", "Shelter & Roofing", "Medical & Hygiene", "Livelihood Recovery"] as const;

export const illustrativeDonations: LedgerInflow[] = initialDisasters.flatMap((disaster, disasterIndex) =>
  DONATION_AMOUNTS_PHP[disasterIndex].map((phpEquivalent, donationIndex) => {
    const asset = donationIndex === 0 ? "PHPC" : "USDC";
    return {
      id: `seed-donation-${disaster.id}-${donationIndex + 1}`,
      type: "inflow",
      txHash: illustrativeHash(`testnet-donation:${disaster.id}:${donationIndex + 1}`),
      donorAlias: DONOR_NAMES[(disasterIndex * 2 + donationIndex) % DONOR_NAMES.length],
      asset,
      assetAmount: asset === "PHPC" ? phpEquivalent : Number((phpEquivalent / 58.15).toFixed(2)),
      phpEquivalent,
      destination: disaster.id,
      disasterId: disaster.id,
      reliefPool: RELIEF_POOLS[(disasterIndex + donationIndex) % RELIEF_POOLS.length],
      timestamp: new Date(Date.now() - (disasterIndex * 17 + donationIndex * 9 + 1) * 60 * 60 * 1000).toISOString(),
      donorPublic: true,
      isIllustrative: true,
    };
  }),
);

const VENDORS = [
  "Bayanihan Food & Water Cooperative",
  "Regional Shelter and Hygiene Supply Depot",
  "Community Relief Logistics Cooperative",
  "Provincial Emergency Goods Consortium",
] as const;
const PRIMARY_ITEMS = [
  [
    { label: "Emergency food packs", quantity: 120, unit: "packs", unitPricePhp: 750 },
    { label: "Potable water", quantity: 180, unit: "5-gallon containers", unitPricePhp: 120 },
  ],
  [
    { label: "Emergency food packs", quantity: 160, unit: "packs", unitPricePhp: 750 },
    { label: "Water purification kits", quantity: 140, unit: "kits", unitPricePhp: 210 },
  ],
  [
    { label: "Family food packs", quantity: 145, unit: "packs", unitPricePhp: 820 },
    { label: "Potable water", quantity: 210, unit: "5-gallon containers", unitPricePhp: 120 },
  ],
] as const;
const SECONDARY_ITEMS = [
  [
    { label: "Hygiene kits", quantity: 96, unit: "kits", unitPricePhp: 350 },
    { label: "Tarpaulin shelter kits", quantity: 42, unit: "kits", unitPricePhp: 890 },
  ],
  [
    { label: "Solar lanterns", quantity: 75, unit: "units", unitPricePhp: 640 },
    { label: "First-aid and hygiene kits", quantity: 80, unit: "kits", unitPricePhp: 520 },
  ],
  [
    { label: "Emergency blankets", quantity: 110, unit: "blankets", unitPricePhp: 420 },
    { label: "Hygiene kits", quantity: 88, unit: "kits", unitPricePhp: 350 },
  ],
] as const;

function createOutflow(
  disasterIndex: number,
  outflowIndex: 0 | 1,
  items: readonly { label: string; quantity: number; unit: string; unitPricePhp: number }[],
): LedgerOutflow {
  const disaster = initialDisasters[disasterIndex];
  const lineItems = items.map((item) => ({
    ...item,
    quantity: item.quantity + (disasterIndex % 4) * 8,
    totalPhp: (item.quantity + (disasterIndex % 4) * 8) * item.unitPricePhp,
  }));
  const phpAmount = lineItems.reduce((sum, item) => sum + item.totalPhp, 0);
  const deliveryStatus = outflowIndex === 0 ? "delivered" : "in_transit";
  const fulfillingAgency = (["CDRRMO", "LGU", "DSWD"] as const)[(disasterIndex + outflowIndex) % 3];
  const transactionLabel = `${disaster.id}:${outflowIndex + 1}`;
  const servedBarangays = disaster.barangaysAffected.slice(outflowIndex, outflowIndex + 2);
  return {
    id: `seed-outflow-${transactionLabel}`,
    type: "outflow",
    txHash: illustrativeHash(`testnet-outflow:${transactionLabel}`),
    disasterId: disaster.id,
    isIllustrative: true,
    vendor: VENDORS[(disasterIndex + outflowIndex) % VENDORS.length],
    purpose: `${lineItems.map((item) => `${item.quantity} ${item.label.toLowerCase()}`).join(" and ")} for ${disaster.title} response`,
    phpAmount,
    lineItems,
    deliveryStatus,
    ...(deliveryStatus === "delivered"
      ? { proofOfDeliveryHash: illustrativeHash(`pod-receipt:${transactionLabel}`) }
      : {}),
    receiptImageNote: `Illustrative receipt TR-${String(disasterIndex + 1).padStart(2, "0")}-${outflowIndex + 1}`,
    deliveryPhotoNote: deliveryStatus === "delivered"
      ? "Illustrative warehouse hand-off and barangay receipt"
      : "Illustrative dispatch manifest · delivery in transit",
    barangaysServed: servedBarangays.length > 0 ? servedBarangays : disaster.barangaysAffected.slice(0, 1),
    islandGroup: disaster.islandGroup,
    region: disaster.region,
    province: disaster.province,
    cityMunicipality: disaster.cityMunicipality,
    fulfillingAgency,
    timestamp: new Date(Date.now() - (disasterIndex * 13 + outflowIndex * 8 + 5) * 60 * 60 * 1000).toISOString(),
  };
}

export const illustrativeLedgerOutflows: LedgerOutflow[] = initialDisasters.flatMap((_, disasterIndex) => [
  createOutflow(disasterIndex, 0, PRIMARY_ITEMS[disasterIndex % PRIMARY_ITEMS.length]),
  createOutflow(disasterIndex, 1, SECONDARY_ITEMS[disasterIndex % SECONDARY_ITEMS.length]),
]);
