import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { calamitySummary, families as initialFamilies } from "../data/mockData";
import type { Family, FamilyVerificationStatus, NeedsAssessment, NeedsAssessmentRatings } from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel } from "../lib/needsAssessment";

const STORAGE_KEY = "transparelief.family-registry";
const QUEUE_KEY = "transparelief.offline-family-queue";
const ASSESSMENTS_KEY = "transparelief.needs-assessments";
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
  updateFamily: (family: Family) => void;
  recordNeedsAssessment: (assessment: NeedsAssessment) => void;
  pendingFamilies: Family[];
  queueFamily: (family: Family) => void;
  registerBeneficiary: (family: Family) => void;
  setVerificationStatus: (familyId: string, status: FamilyVerificationStatus) => void;
  syncPendingFamilies: () => void;
}
const FamilyRegistryContext = createContext<FamilyRegistryValue | null>(null);

function withLegacyDefaults(family: Family, defaultStatus: FamilyVerificationStatus): Family {
  return {
    ...family,
    barangay: LEGACY_BARANGAY_NAMES[family.barangay] ?? family.barangay,
    disasterName: family.disasterName || calamitySummary.calamityName,
    verificationStatus: family.verificationStatus ?? defaultStatus,
  };
}

function readFamilies(): Family[] {
  if (typeof window === "undefined") return initialFamilies;
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return Array.isArray(value)
      ? (value as Family[]).map((family) => withLegacyDefaults(family, "unverified"))
      : initialFamilies.map((family) => withLegacyDefaults(family, "verified"));
  } catch {
    return initialFamilies.map((family) => withLegacyDefaults(family, "verified"));
  }
}

function readPendingFamilies(): Family[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(value) ? (value as Family[]) : [];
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

export function FamilyRegistryProvider({ children }: { children: ReactNode }) {
  const [families, setFamilies] = useState<Family[]>(readFamilies);
  const [pendingFamilies, setPendingFamilies] = useState<Family[]>(readPendingFamilies);
  const [assessments, setAssessments] = useState<NeedsAssessment[]>(readAssessments);
  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, families);
  }, [families]);
  useEffect(() => {
    writeLocalStorageJson(QUEUE_KEY, pendingFamilies);
  }, [pendingFamilies]);
  useEffect(() => {
    writeLocalStorageJson(ASSESSMENTS_KEY, assessments);
  }, [assessments]);
  useEffect(() => {
    const sync = () => {
      if (navigator.onLine) syncPendingFamilies();
    };
    window.addEventListener("online", sync);
    sync();
    return () => window.removeEventListener("online", sync);
  }, [pendingFamilies]);
  function updateFamily(family: Family) {
    setFamilies((current) => current.map((item) => {
      if (item.id !== family.id) return item;
      const currentAssessment = item.latestNeedsAssessment;
      const incomingAssessment = family.latestNeedsAssessment;
      const latestNeedsAssessment = currentAssessment && incomingAssessment
        ? new Date(currentAssessment.assessedAt).getTime() > new Date(incomingAssessment.assessedAt).getTime()
          ? currentAssessment
          : incomingAssessment
        : currentAssessment ?? incomingAssessment;
      return { ...family, ...(latestNeedsAssessment ? { latestNeedsAssessment } : {}) };
    }));
  }
  function recordNeedsAssessment(assessment: NeedsAssessment) {
    const ratings: NeedsAssessmentRatings = assessment.ratings;
    if (
      !assessment.familyId.trim()
      || !assessment.assessorName.trim()
      || !["lgu", "super_admin"].includes(assessment.assessorRole)
      || !Object.values(ratings).every((rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5)
    ) {
      throw new Error("Complete the family, assessor, and all four 1–5 ratings before saving.");
    }

    const weightedScore = calculateWeightedNeedsScore(ratings);
    const savedAssessment: NeedsAssessment = {
      ...assessment,
      familyId: assessment.familyId.trim().toUpperCase(),
      barangay: assessment.barangay.trim(),
      assessorName: assessment.assessorName.trim(),
      assessedAt: assessment.assessedAt || new Date().toISOString(),
      weightedScore,
      priorityLevel: getNeedsPriorityLevel(weightedScore),
      observations: assessment.observations.trim() || "N/A",
    };
    const nextAssessments = [savedAssessment, ...assessments];
    const matchingFamily = families.find((family) => family.id.toUpperCase() === savedAssessment.familyId);
    let nextFamilies: Family[] | undefined;

    if (matchingFamily) {
      const urgency = savedAssessment.priorityLevel === "very_high"
        ? "critical"
        : savedAssessment.priorityLevel;
      nextFamilies = families.map((family) => family.id === matchingFamily.id
        ? { ...family, urgency, latestNeedsAssessment: savedAssessment }
        : family);
      writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    }

    writeLocalStorageJson(ASSESSMENTS_KEY, nextAssessments);
    if (nextFamilies) setFamilies(nextFamilies);
    setAssessments(nextAssessments);
  }
  function queueFamily(family: Family) {
    const pendingFamily = withLegacyDefaults(family, "unverified");
    setPendingFamilies((current) => [...current, pendingFamily]);
    if (navigator.onLine) {
      setFamilies((current) => [...current, pendingFamily]);
      setPendingFamilies((current) => current.filter((item) => item.id !== pendingFamily.id));
    }
  }
  function registerBeneficiary(family: Family) {
    if (families.some((item) => item.id === family.id)) {
      throw new Error("That family ID is already registered.");
    }
    const newFamily = { ...family, verificationStatus: "unverified" as const };
    const nextFamilies = [newFamily, ...families];
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setFamilies(nextFamilies);
  }
  function setVerificationStatus(familyId: string, status: FamilyVerificationStatus) {
    const family = families.find((item) => item.id === familyId);
    if (!family || family.verificationStatus !== "unverified") return;
    const nextFamilies = families.map((item) => item.id === familyId ? { ...item, verificationStatus: status } : item);
    writeLocalStorageJson(STORAGE_KEY, nextFamilies);
    setFamilies(nextFamilies);
  }
  function syncPendingFamilies() {
    if (pendingFamilies.length === 0) return;
    setFamilies((current) => {
      const ids = new Set(current.map((item) => item.id));
      return [...current, ...pendingFamilies.filter((item) => !ids.has(item.id))];
    });
    setPendingFamilies([]);
  }
  return <FamilyRegistryContext.Provider value={{ families, assessments, updateFamily, recordNeedsAssessment, pendingFamilies, queueFamily, registerBeneficiary, setVerificationStatus, syncPendingFamilies }}>{children}</FamilyRegistryContext.Provider>;
}

export function useFamilyRegistry(): FamilyRegistryValue {
  const context = useContext(FamilyRegistryContext);
  if (!context) throw new Error("useFamilyRegistry must be used within FamilyRegistryProvider");
  return context;
}
