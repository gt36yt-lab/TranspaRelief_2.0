import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { calamitySummary, families as initialFamilies } from "../data/mockData";
import type { Family, FamilyVerificationStatus } from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";

const STORAGE_KEY = "transparelief.family-registry";
const QUEUE_KEY = "transparelief.offline-family-queue";
const LEGACY_BARANGAY_NAMES: Record<string, string> = {
  "Barangay Look": "Amas",
  "Barangay Tubod": "Poblacion",
  "Barangay Riverside": "Ginatilan",
  "Barangay Sto. Niño": "Santo Niño",
  "Barangay Bagong Sikat": "Balabag",
};
interface FamilyRegistryValue {
  families: Family[];
  updateFamily: (family: Family) => void;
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

export function FamilyRegistryProvider({ children }: { children: ReactNode }) {
  const [families, setFamilies] = useState<Family[]>(readFamilies);
  const [pendingFamilies, setPendingFamilies] = useState<Family[]>(readPendingFamilies);
  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, families);
  }, [families]);
  useEffect(() => {
    writeLocalStorageJson(QUEUE_KEY, pendingFamilies);
  }, [pendingFamilies]);
  useEffect(() => {
    const sync = () => {
      if (navigator.onLine) syncPendingFamilies();
    };
    window.addEventListener("online", sync);
    sync();
    return () => window.removeEventListener("online", sync);
  }, [pendingFamilies]);
  function updateFamily(family: Family) {
    setFamilies((current) => current.map((item) => item.id === family.id ? family : item));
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
  return <FamilyRegistryContext.Provider value={{ families, updateFamily, pendingFamilies, queueFamily, registerBeneficiary, setVerificationStatus, syncPendingFamilies }}>{children}</FamilyRegistryContext.Provider>;
}

export function useFamilyRegistry(): FamilyRegistryValue {
  const context = useContext(FamilyRegistryContext);
  if (!context) throw new Error("useFamilyRegistry must be used within FamilyRegistryProvider");
  return context;
}
