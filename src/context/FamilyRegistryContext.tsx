import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { calamitySummary, families as initialFamilies } from "../data/mockData";
import { useAuth } from "./AuthContext";
import {
  AGENCY_TYPES,
  type AgencyType,
  type AcknowledgementType,
  type Family,
  type FamilyVerificationStatus,
  type NeedsAssessment,
  type NeedsAssessmentRatings,
  type ReliefAllocation,
  type StoredEvidenceImage,
} from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";
import { ensureFamilyPresentationData } from "../lib/familyAssessment";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel, NEEDS_PRIORITY_LABELS } from "../lib/needsAssessment";
import { normalizeUrgencyValue } from "../lib/urgency";
import { getIslandGroupForRegion, LEGACY_FAMILY_LOCATION, normalizeRegionLabel } from "../data/philippineLocations";
import { useSystemGovernance } from "./SystemGovernanceContext";
import { illustrativeFamilies } from "../data/illustrativeDisasterRecords";

const STORAGE_KEY = "transparelief.family-registry";
const SEED_VERSION_KEY = "transparelief.family-registry.seed-version";
const FAMILY_SEED_VERSION = "v3";
const QUEUE_KEY = "transparelief.offline-family-queue";
const ASSESSMENTS_KEY = "transparelief.needs-assessments";
const ALLOCATIONS_KEY = "transparelief.relief-allocations";
const LEGACY_BARANGAY_NAMES: Record<string, string> = {
  "Barangay Look": "Amas",
  "Barangay Tubod": "Poblacion",
  "Barangay Riverside": "Ginatilan",
  "Barangay Sto. Niño": "Santo Niño",
  "Barangay Bagong Sikat": "Balabag",
};
interface FamilyRegistryValue {
  families: Family[];
  assessments: NeedsAssessment[];
  reliefAllocations: ReliefAllocation[];
  updateFamily: (family: Family) => Promise<void>;
  recordNeedsAssessment: (assessment: NeedsAssessment) => Promise<void>;
  recordFamilyDonationAllocation: (input: {
    familyId: string;
    amountPhp: number;
    items: string[];
    sourceName: string;
    sourceReference: string;
    relatedDonationIds?: string[];
  }) => ReliefAllocation;
  allocateRelief: (input: {
    familyId: string;
    amountPhp: number;
    items: string[];
    itemDetails?: Family["needs"];
    sourceReference?: string;
    relatedDonationIds?: string[];
  }) => ReliefAllocation;
  confirmReliefReceived: (
    allocationId: string,
    acknowledgementReceipt: StoredEvidenceImage,
    acknowledgementType: AcknowledgementType,
    photoProof: StoredEvidenceImage,
  ) => ReliefAllocation;
  pendingFamilies: Family[];
  queueFamily: (family: Family) => void;
  registerBeneficiary: (family: Family) => Promise<void>;
  setVerificationStatus: (familyId: string, status: FamilyVerificationStatus) => Promise<void>;
  syncPendingFamilies: () => void;
}
const FamilyRegistryContext = createContext<FamilyRegistryValue | null>(null);

function withLegacyDefaults(family: Family, defaultStatus: FamilyVerificationStatus): Family {
  const region = normalizeRegionLabel(family.region) || LEGACY_FAMILY_LOCATION.region;
  const members = Number.isFinite(family.members) && family.members > 0
    ? Math.floor(family.members)
    : Math.max(1, Math.floor(family.householdSize || 1));
  const femaleCount = Math.min(members, Math.max(0, Math.floor(family.femaleCount ?? family.femaleMenstruatingAge ?? 0)));
  const pregnantCount = Math.min(members, Math.max(0, Math.floor(family.pregnantCount ?? family.pregnantOrLactatingMembers ?? 0)));
  const verificationStatus = family.verificationStatus ?? defaultStatus;
  const verifiedByAgency = AGENCY_TYPES.includes(family.verifiedByAgency as AgencyType)
    ? family.verifiedByAgency as AgencyType
    : verificationStatus === "verified" ? "LGU" : undefined;
  return ensureFamilyPresentationData({
    ...family,
    members,
    householdSize: members,
    infantsToddlers: Math.max(0, Math.floor(family.infantsToddlers ?? 0)),
    seniors: Math.max(0, Math.floor(family.seniors ?? 0)),
    pwds: Math.max(0, Math.floor(family.pwds ?? 0)),
    femaleCount,
    pregnantCount,
    pregnantOrLactatingMembers: pregnantCount,
    femaleMenstruatingAge: femaleCount,
    barangay: LEGACY_BARANGAY_NAMES[family.barangay] ?? family.barangay,
    islandGroup: family.islandGroup ?? getIslandGroupForRegion(region) ?? LEGACY_FAMILY_LOCATION.islandGroup,
    region,
    province: family.province?.trim() || LEGACY_FAMILY_LOCATION.province,
    cityMunicipality: family.cityMunicipality?.trim() || LEGACY_FAMILY_LOCATION.cityMunicipality,
    disasterName: family.disasterName || calamitySummary.calamityName,
    urgency: normalizeUrgencyValue(family.urgency),
    verificationStatus,
    ...(verifiedByAgency ? { verifiedByAgency } : {}),
  });
}

function readFamilies(): Family[] {
  const seedFamilies = [...initialFamilies, ...illustrativeFamilies]
    .map((family) => withLegacyDefaults(family, "verified"));
  if (typeof window === "undefined") return seedFamilies;
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!Array.isArray(value)) return seedFamilies;
    const seedVersionIsCurrent = window.localStorage.getItem(SEED_VERSION_KEY) === JSON.stringify(FAMILY_SEED_VERSION);
    const seedsById = new Map(seedFamilies.map((family) => [family.id.toUpperCase(), family]));
    const storedFamilies = (value as Family[]).map((family) => {
      const seed = seedsById.get(family.id.toUpperCase());
      const migratedFamily = seed && !seedVersionIsCurrent
        ? {
            ...seed,
            ...family,
            identityStatus: "verified" as const,
            identityVerified: true,
            isIllustrative: true,
            vulnerabilityNote: family.vulnerabilityNote ?? seed.vulnerabilityNote,
            priorityScore: family.priorityScore ?? seed.priorityScore,
            priorityBreakdown: family.priorityBreakdown ?? seed.priorityBreakdown,
            assessedBy: family.assessedBy ?? seed.assessedBy,
            coVerifiedBy: family.coVerifiedBy ?? seed.coVerifiedBy,
            latestNeedsAssessment: family.latestNeedsAssessment ?? seed.latestNeedsAssessment,
            proofOfDelivery: family.proofOfDelivery ?? seed.proofOfDelivery,
          }
        : family;
      return withLegacyDefaults(migratedFamily, "unverified");
    });
    const storedIds = new Set(storedFamilies.map((family) => family.id.toUpperCase()));
    return [
      ...storedFamilies,
      ...seedFamilies.filter((family) => !storedIds.has(family.id.toUpperCase())),
    ];
  } catch {
    return seedFamilies;
  }
}

function readPendingFamilies(): Family[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(value)
      ? (value as Family[]).map((family) => withLegacyDefaults(family, "unverified"))
      : [];
  } catch {
    return [];
  }
}

function isNeedsAssessment(value: unknown): value is NeedsAssessment {
  if (typeof value !== "object" || value === null) return false;
  const assessment = value as Record<string, unknown>;
  if (
    typeof assessment.id !== "string"
    || typeof assessment.familyId !== "string"
    || typeof assessment.barangay !== "string"
    || typeof assessment.assessorName !== "string"
    || (assessment.assessorRole !== "lgu" && assessment.assessorRole !== "super_admin")
    || typeof assessment.assessedAt !== "string"
    || typeof assessment.weightedScore !== "number"
    || typeof assessment.observations !== "string"
    || !["very_high", "high", "moderate", "low"].includes(String(assessment.priorityLevel))
    || (assessment.assessedByAgency !== undefined && !AGENCY_TYPES.includes(assessment.assessedByAgency as AgencyType))
    || (assessment.coVerifiedByAgencies !== undefined
      && (!Array.isArray(assessment.coVerifiedByAgencies)
        || !assessment.coVerifiedByAgencies.every((agency) => AGENCY_TYPES.includes(agency as AgencyType))))
    || typeof assessment.ratings !== "object"
    || assessment.ratings === null
  ) return false;
  const ratings = assessment.ratings as Record<string, unknown>;
  return ["propertyDamage", "basicNeedsUrgency", "householdVulnerability", "livelihoodLoss"]
    .every((key) => typeof ratings[key] === "number" && ratings[key] >= 1 && ratings[key] <= 5);
}

function readAssessments(): NeedsAssessment[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(ASSESSMENTS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isNeedsAssessment) : [];
  } catch {
    return [];
  }
}

function isStoredEvidenceImage(value: unknown): value is StoredEvidenceImage {
  if (typeof value !== "object" || value === null) return false;
  const image = value as Record<string, unknown>;
  return typeof image.fileName === "string"
    && typeof image.dataUrl === "string"
    && image.dataUrl.startsWith("data:image/");
}

function isReliefAllocation(value: unknown): value is ReliefAllocation {
  if (typeof value !== "object" || value === null) return false;
  const allocation = value as Record<string, unknown>;
  if (
    typeof allocation.id !== "string"
    || typeof allocation.familyId !== "string"
    || typeof allocation.familyAlias !== "string"
    || typeof allocation.barangay !== "string"
    || !Array.isArray(allocation.items)
    || !allocation.items.every((item) => typeof item === "string")
    || typeof allocation.allocatedAmountPhp !== "number"
    || !Number.isFinite(allocation.allocatedAmountPhp)
    || (allocation.sourceType !== "family_donation" && allocation.sourceType !== "lgu_allocation")
    || typeof allocation.sourceName !== "string"
    || (allocation.sourceAgency !== undefined && !AGENCY_TYPES.includes(allocation.sourceAgency as AgencyType))
    || (allocation.sourceReference !== undefined && typeof allocation.sourceReference !== "string")
    || (allocation.relatedDonationIds !== undefined
      && (!Array.isArray(allocation.relatedDonationIds) || !allocation.relatedDonationIds.every((id) => typeof id === "string")))
    || (allocation.itemDetails !== undefined
      && (!Array.isArray(allocation.itemDetails) || !allocation.itemDetails.every((item) =>
        typeof item === "object" && item !== null
        && typeof item.id === "string"
        && typeof item.label === "string"
        && typeof item.quantity === "number"
        && typeof item.unitCostPhp === "number",
      )))
    || typeof allocation.allocatedAt !== "string"
    || (allocation.status !== "ready_for_claiming" && allocation.status !== "claimed_verified")
  ) return false;
  if (allocation.status === "claimed_verified") {
    return isStoredEvidenceImage(allocation.acknowledgementReceipt)
      && isStoredEvidenceImage(allocation.photoProof)
      && (allocation.acknowledgementType === "uploaded_scan" || allocation.acknowledgementType === "electronic_signature")
      && typeof allocation.claimedAt === "string";
  }
  return true;
}

function readReliefAllocations(): ReliefAllocation[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(ALLOCATIONS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isReliefAllocation) : [];
  } catch {
    return [];
  }
}

function makeAllocationId(): string {
  return `relief-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function FamilyRegistryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const {
    simulatedOffline,
    isOnline,
    enqueueOfflineOperation,
    registerOfflineSyncHandler,
    recordAudit,
    hasPermission,
  } = useSystemGovernance();
  const [families, setFamilies] = useState<Family[]>(readFamilies);
  const [pendingFamilies, setPendingFamilies] = useState<Family[]>(readPendingFamilies);
  const [assessments, setAssessments] = useState<NeedsAssessment[]>(readAssessments);
  const [reliefAllocations, setReliefAllocations] = useState<ReliefAllocation[]>(readReliefAllocations);
  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, families);
    writeLocalStorageJson(SEED_VERSION_KEY, FAMILY_SEED_VERSION);
  }, [families]);
  useEffect(() => {
    writeLocalStorageJson(QUEUE_KEY, pendingFamilies);
  }, [pendingFamilies]);
  useEffect(() => {
    writeLocalStorageJson(ASSESSMENTS_KEY, assessments);
  }, [assessments]);
  useEffect(() => {
    writeLocalStorageJson(ALLOCATIONS_KEY, reliefAllocations);
  }, [reliefAllocations]);
  useEffect(() => {
    const sync = () => {
      if (navigator.onLine) syncPendingFamilies();
    };
    window.addEventListener("online", sync);
    sync();
    return () => window.removeEventListener("online", sync);
  }, [pendingFamilies]);
  useEffect(() => registerOfflineSyncHandler(async (operations) => {
    let nextFamilies = [...families];
    let nextAssessments = [...assessments];
    for (const operation of operations) {
      if (operation.kind === "family-registration") {
        const family = withLegacyDefaults(operation.payload, "unverified");
        if (!nextFamilies.some((item) => item.id === family.id)) nextFamilies = [family, ...nextFamilies];
        await recordAudit({
          actor: operation.actor,
          actionType: "Offline household registration synchronized",
          targetId: family.id,
          before: "Pending offline registration",
          after: "Added to local household registry",
        });
      } else if (operation.kind === "family-update") {
        const updated = withLegacyDefaults(operation.payload, operation.payload.verificationStatus ?? "unverified");
        nextFamilies = nextFamilies.map((item) => item.id === updated.id ? {
          ...updated,
          deliveryStatus: item.deliveryStatus === "claimed_verified" ? item.deliveryStatus : updated.deliveryStatus,
          ...(item.latestNeedsAssessment && !updated.latestNeedsAssessment
            ? { latestNeedsAssessment: item.latestNeedsAssessment }
            : {}),
        } : item);
        await recordAudit({
          actor: operation.actor,
          actionType: "Offline household update synchronized",
          targetId: updated.id,
          before: "Pending offline update",
          after: `Household record synchronized · ${updated.deliveryStatus}`,
        });
      } else {
        const assessment = operation.payload;
        if (!nextAssessments.some((item) => item.id === assessment.id)) nextAssessments = [assessment, ...nextAssessments];
        const matching = nextFamilies.find((item) => item.id.toUpperCase() === assessment.familyId.toUpperCase());
        if (matching) {
          nextFamilies = nextFamilies.map((family) => family.id === matching.id ? ensureFamilyPresentationData({
            ...family,
            urgency: normalizeUrgencyValue(NEEDS_PRIORITY_LABELS[assessment.priorityLevel]),
            latestNeedsAssessment: assessment,
          }) : family);
        }
        await recordAudit({
          actor: operation.actor,
          actionType: "Offline needs assessment synchronized",
          targetId: assessment.familyId,
          before: "Pending offline assessment",
          after: `${assessment.priorityLevel} · score ${assessment.weightedScore.toFixed(2)}`,
        });
      }
    }
    setFamilies(nextFamilies);
    setAssessments(nextAssessments);
  }), [assessments, families, recordAudit, registerOfflineSyncHandler]);
  async function updateFamily(family: Family) {
    const normalizedFamily = withLegacyDefaults(family, family.verificationStatus ?? "unverified");
    const existing = families.find((item) => item.id === normalizedFamily.id);
    const offline = simulatedOffline || !isOnline;
    const transitionedToDelivered = existing?.deliveryStatus === "in_transit" && normalizedFamily.deliveryStatus === "delivered";
    if (transitionedToDelivered && !normalizedFamily.proofOfDelivery?.reference.trim()) {
      throw new Error("A delivery receipt reference, QR scan code, or photo verification hash is required before confirming delivery.");
    }
    if (transitionedToDelivered && !hasPermission(user, "Confirm Proof-of-Delivery")) {
      throw new Error("Your role is not permitted to confirm Proof-of-Delivery.");
    }
    await recordAudit({
      actionType: offline
        ? transitionedToDelivered ? "Proof-of-Delivery queued offline" : "Household update queued offline"
        : transitionedToDelivered
          ? "Proof-of-Delivery verified"
          : "Household registry record updated",
      targetId: normalizedFamily.id,
      before: existing
        ? `${existing.urgency} · ${existing.deliveryStatus}${existing.proofOfDelivery ? ` · ${existing.proofOfDelivery.reference}` : ""}`
        : "No existing registry record",
      after: `${normalizedFamily.urgency} · ${normalizedFamily.deliveryStatus}${normalizedFamily.proofOfDelivery ? ` · ${normalizedFamily.proofOfDelivery.reference}` : ""}`,
    });
    if (simulatedOffline || !isOnline) {
      enqueueOfflineOperation({
        kind: "family-update",
        payload: normalizedFamily,
        actor: user?.name ?? "Authorized Agency",
      });
      return;
    }
    setFamilies((current) => current.map((item) => {
      if (item.id !== normalizedFamily.id) return item;
      const currentAssessment = item.latestNeedsAssessment;
      const incomingAssessment = normalizedFamily.latestNeedsAssessment;
      const latestNeedsAssessment = currentAssessment && incomingAssessment
        ? new Date(currentAssessment.assessedAt).getTime() > new Date(incomingAssessment.assessedAt).getTime()
          ? currentAssessment
          : incomingAssessment
        : currentAssessment ?? incomingAssessment;
      return ensureFamilyPresentationData({
        ...normalizedFamily,
        deliveryStatus: item.deliveryStatus === "claimed_verified" ? item.deliveryStatus : normalizedFamily.deliveryStatus,
        ...(latestNeedsAssessment ? { latestNeedsAssessment } : {}),
      });
    }));
  }
  async function recordNeedsAssessment(assessment: NeedsAssessment) {
    const ratings: NeedsAssessmentRatings = assessment.ratings;
    if (!hasPermission(user, "Draft Household Assessments")) {
      throw new Error("Your role is not permitted to draft household assessments.");
    }
    if (
      !assessment.familyId.trim()
      || !assessment.assessorName.trim()
      || !["lgu", "super_admin"].includes(assessment.assessorRole)
      || !Object.values(ratings).every((rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5)
    ) {
      throw new Error("Complete the family, assessor, and all four 1–5 ratings before saving.");
    }

    const weightedScore = calculateWeightedNeedsScore(ratings);
    const matchingFamily = families.find((family) => family.id.toUpperCase() === assessment.familyId.trim().toUpperCase());
    const savedAssessment: NeedsAssessment = {
      ...assessment,
      familyId: assessment.familyId.trim().toUpperCase(),
      barangay: assessment.barangay.trim(),
      assessorName: assessment.assessorName.trim(),
      assessedAt: assessment.assessedAt || new Date().toISOString(),
      weightedScore,
      priorityLevel: getNeedsPriorityLevel(weightedScore),
      observations: assessment.observations.trim() || "N/A",
      assessedByAgency: assessment.assessedByAgency ?? user?.agency ?? (user?.role === "super_admin" ? "NDRRMC / OCD" : "LGU"),
    };
    if (simulatedOffline || !isOnline) {
      await recordAudit({
        actionType: "Needs assessment queued offline",
        targetId: savedAssessment.familyId,
        before: "No queued assessment",
        after: `${savedAssessment.priorityLevel} · score ${savedAssessment.weightedScore.toFixed(2)}`,
      });
      enqueueOfflineOperation({
        kind: "needs-assessment",
        payload: savedAssessment,
        actor: user?.name ?? "Authorized Agency",
      });
      return;
    }
    await recordAudit({
      actionType: "Household needs assessment recorded",
      targetId: savedAssessment.familyId,
      before: matchingFamily?.urgency ?? "No priority recorded",
      after: `${savedAssessment.priorityLevel} · score ${savedAssessment.weightedScore.toFixed(2)}`,
    });
    const nextAssessments = [savedAssessment, ...assessments];
    let nextFamilies: Family[] | undefined;

    if (matchingFamily) {
      const urgency = normalizeUrgencyValue(NEEDS_PRIORITY_LABELS[savedAssessment.priorityLevel]);
      nextFamilies = families.map((family) => family.id === matchingFamily.id
        ? ensureFamilyPresentationData({
          ...family,
          urgency,
          latestNeedsAssessment: savedAssessment,
          ...(savedAssessment.members !== undefined ? {
            members: savedAssessment.members,
            householdSize: savedAssessment.members,
          } : {}),
          ...(savedAssessment.infantsToddlers !== undefined ? { infantsToddlers: savedAssessment.infantsToddlers } : {}),
          ...(savedAssessment.seniors !== undefined ? { seniors: savedAssessment.seniors } : {}),
          ...(savedAssessment.pwds !== undefined ? { pwds: savedAssessment.pwds } : {}),
          ...(savedAssessment.femaleCount !== undefined ? {
            femaleCount: savedAssessment.femaleCount,
            femaleMenstruatingAge: savedAssessment.femaleCount,
          } : {}),
          ...(savedAssessment.pregnantCount !== undefined ? {
            pregnantCount: savedAssessment.pregnantCount,
            pregnantOrLactatingMembers: savedAssessment.pregnantCount,
          } : {}),
        })
        : family);
      writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    }

    writeLocalStorageJson(ASSESSMENTS_KEY, nextAssessments);
    if (nextFamilies) setFamilies(nextFamilies);
    setAssessments(nextAssessments);
  }
  function recordFamilyDonationAllocation(input: {
    familyId: string;
    amountPhp: number;
    items: string[];
    sourceName: string;
    sourceReference: string;
    relatedDonationIds?: string[];
  }): ReliefAllocation {
    const family = families.find((item) => item.id.toUpperCase() === input.familyId.trim().toUpperCase());
    if (!family || family.verificationStatus !== "verified") {
      throw new Error("Relief can only be allocated to a verified family.");
    }
    if (!Number.isFinite(input.amountPhp) || input.amountPhp <= 0 || !input.sourceReference.trim()) {
      throw new Error("A positive allocation amount and donation reference are required.");
    }
    const existing = reliefAllocations.find(
      (allocation) => allocation.sourceType === "family_donation" && allocation.sourceReference === input.sourceReference,
    );
    if (existing) return existing;

    const allocation: ReliefAllocation = {
      id: makeAllocationId(),
      familyId: family.id,
      familyAlias: family.alias,
      barangay: family.barangay,
      items: input.items.filter(Boolean),
      allocatedAmountPhp: input.amountPhp,
      sourceType: "family_donation",
      sourceName: input.sourceName.trim() || "Community Donor",
      sourceReference: input.sourceReference,
      ...(input.relatedDonationIds?.length ? { relatedDonationIds: input.relatedDonationIds } : {}),
      allocatedAt: new Date().toISOString(),
      status: "ready_for_claiming",
    };
    const nextAllocations = [allocation, ...reliefAllocations];
    const nextFamilies = families.map((item) => item.id === family.id
      ? { ...item, amountFundedPhp: item.amountFundedPhp + input.amountPhp }
      : item);
    writeLocalStorageJson(ALLOCATIONS_KEY, nextAllocations);
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setReliefAllocations(nextAllocations);
    setFamilies(nextFamilies);
    return allocation;
  }
  function allocateRelief(input: {
    familyId: string;
    amountPhp: number;
    items: string[];
    itemDetails?: Family["needs"];
    sourceReference?: string;
    relatedDonationIds?: string[];
  }): ReliefAllocation {
    if (
      user?.role !== "super_admin"
      && !(user?.role === "lgu" && user.verificationStatus === "verified")
    ) throw new Error("Only verified coordinating agency personnel or the System Administrator can allocate relief.");
    const family = families.find((item) => item.id.toUpperCase() === input.familyId.trim().toUpperCase());
    if (!family || family.verificationStatus !== "verified") {
      throw new Error("Relief can only be allocated to a verified family.");
    }
    const items = input.items.map((item) => item.trim()).filter(Boolean);
    if (!Number.isFinite(input.amountPhp) || input.amountPhp <= 0 || items.length === 0) {
      throw new Error("Enter a positive allocation amount and at least one relief item.");
    }
    const allocation: ReliefAllocation = {
      id: makeAllocationId(),
      familyId: family.id,
      familyAlias: family.alias,
      barangay: family.barangay,
      items,
      ...(input.itemDetails?.length ? { itemDetails: input.itemDetails.map((item) => ({ ...item })) } : {}),
      allocatedAmountPhp: input.amountPhp,
      sourceType: "lgu_allocation",
      sourceName: user.name,
      sourceAgency: user.agency ?? "LGU",
      ...(input.sourceReference?.trim() ? { sourceReference: input.sourceReference.trim() } : {}),
      ...(input.relatedDonationIds?.length ? { relatedDonationIds: input.relatedDonationIds } : {}),
      allocatedAt: new Date().toISOString(),
      status: "ready_for_claiming",
    };
    const nextAllocations = [allocation, ...reliefAllocations];
    writeLocalStorageJson(ALLOCATIONS_KEY, nextAllocations);
    setReliefAllocations(nextAllocations);
    return allocation;
  }
  function confirmReliefReceived(
    allocationId: string,
    acknowledgementReceipt: StoredEvidenceImage,
    acknowledgementType: AcknowledgementType,
    photoProof: StoredEvidenceImage,
  ): ReliefAllocation {
    const allocation = reliefAllocations.find((item) => item.id === allocationId);
    if (!allocation) throw new Error("This relief allocation could not be found.");
    if (
      user?.role !== "family"
      || !user.familyId
      || user.verificationStatus !== "verified"
      || user.familyId.toUpperCase() !== allocation.familyId.toUpperCase()
    ) {
      throw new Error("Only the assigned beneficiary can confirm this relief allocation.");
    }
    const family = families.find((item) => item.id.toUpperCase() === allocation.familyId.toUpperCase());
    if (allocation.status !== "ready_for_claiming" || family?.verificationStatus !== "verified") {
      throw new Error("This allocation is not ready to be claimed by an eligible family.");
    }
    if (
      !isStoredEvidenceImage(acknowledgementReceipt)
      || !isStoredEvidenceImage(photoProof)
      || (acknowledgementType !== "uploaded_scan" && acknowledgementType !== "electronic_signature")
    ) {
      throw new Error("A signed acknowledgement and a photo proof of receipt are both required.");
    }

    const claimedAt = new Date().toISOString();
    const claimedAllocation: ReliefAllocation = {
      ...allocation,
      status: "claimed_verified",
      acknowledgementReceipt,
      acknowledgementType,
      photoProof,
      claimedAt,
    };
    const nextAllocations = reliefAllocations.map((item) => item.id === allocationId
      ? claimedAllocation
      : item);
    const nextFamilies = families.map((item) => item.id === family.id
      ? { ...item, deliveryStatus: "claimed_verified" as const }
      : item);
    writeLocalStorageJson(ALLOCATIONS_KEY, nextAllocations);
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setReliefAllocations(nextAllocations);
    setFamilies(nextFamilies);
    return claimedAllocation;
  }
  function queueFamily(family: Family) {
    const pendingFamily = withLegacyDefaults(family, "unverified");
    if (simulatedOffline || !isOnline) {
      enqueueOfflineOperation({
        kind: "family-registration",
        payload: pendingFamily,
        actor: user?.name ?? "Authorized Agency",
      });
      return;
    }
    setPendingFamilies((current) => [...current, pendingFamily]);
    if (navigator.onLine) {
      setFamilies((current) => [...current, pendingFamily]);
      setPendingFamilies((current) => current.filter((item) => item.id !== pendingFamily.id));
    }
  }
  async function registerBeneficiary(family: Family) {
    if (families.some((item) => item.id === family.id)) {
      throw new Error("That family ID is already registered.");
    }
    const newFamily = { ...withLegacyDefaults(family, "unverified"), verificationStatus: "unverified" as const };
    if (simulatedOffline || !isOnline) {
      await recordAudit({
        actor: user?.name ?? family.householdHeadName ?? "Household registrant",
        actionType: "Household registration queued offline",
        targetId: newFamily.id,
        before: "Not registered",
        after: `${newFamily.barangay} · ${newFamily.members} household members · pending sync`,
      });
      enqueueOfflineOperation({
        kind: "family-registration",
        payload: newFamily,
        actor: user?.name ?? "Authorized Agency",
      });
      return;
    }
    await recordAudit({
      actor: user?.name ?? family.householdHeadName ?? "Household registrant",
      actionType: "Household registered",
      targetId: newFamily.id,
      before: "Not registered",
      after: `${newFamily.barangay} · ${newFamily.members} household members`,
    });
    const nextFamilies = [newFamily, ...families];
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setFamilies(nextFamilies);
  }
  async function setVerificationStatus(familyId: string, status: FamilyVerificationStatus) {
    if (
      user?.role !== "super_admin"
      && !(user?.role === "lgu" && user.verificationStatus === "verified")
    ) throw new Error("Only authorized, verified personnel can review household eligibility.");
    if (!hasPermission(user, "Approve Relief Eligibility")) throw new Error("Your role is not permitted to approve relief eligibility.");
    const family = families.find((item) => item.id === familyId);
    if (!family || family.verificationStatus !== "unverified") return;
    await recordAudit({
      actionType: `Household eligibility ${status}`,
      targetId: familyId,
      before: family.verificationStatus,
      after: status,
    });
    const nextFamilies = families.map((item) => item.id === familyId ? {
      ...item,
      verificationStatus: status,
      ...(status === "verified" ? {
        verifiedByAgency: user.agency ?? (user.role === "super_admin" ? "NDRRMC / OCD" : "LGU"),
        verifiedByName: user.name,
      } : {}),
    } : item);
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setFamilies(nextFamilies);
  }
  function syncPendingFamilies() {
    if (pendingFamilies.length === 0) return;
    const normalizedPendingFamilies = pendingFamilies.map((family) => withLegacyDefaults(family, "unverified"));
    setFamilies((current) => {
      const ids = new Set(current.map((item) => item.id));
      return [...current, ...normalizedPendingFamilies.filter((item) => !ids.has(item.id))];
    });
    setPendingFamilies([]);
  }
  return <FamilyRegistryContext.Provider value={{ families, assessments, reliefAllocations, updateFamily, recordNeedsAssessment, recordFamilyDonationAllocation, allocateRelief, confirmReliefReceived, pendingFamilies, queueFamily, registerBeneficiary, setVerificationStatus, syncPendingFamilies }}>{children}</FamilyRegistryContext.Provider>;
}

export function useFamilyRegistry(): FamilyRegistryValue {
  const context = useContext(FamilyRegistryContext);
  if (!context) throw new Error("useFamilyRegistry must be used within FamilyRegistryProvider");
  return context;
}
