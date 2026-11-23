import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { calamitySummary, families as initialFamilies } from "../data/mockData";
import type { Family } from "../types";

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
  syncPendingFamilies: () => void;
}
const FamilyRegistryContext = createContext<FamilyRegistryValue | null>(null);

function readFamilies(): Family[] {
  if (typeof window === "undefined") return initialFamilies;
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return Array.isArray(value)
      ? (value as Family[]).map((family) => ({
        ...family,
        barangay: LEGACY_BARANGAY_NAMES[family.barangay] ?? family.barangay,
        disasterName: family.disasterName || calamitySummary.calamityName,
      }))
      : initialFamilies;
  } catch {
    return initialFamilies;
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
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(families));
  }, [families]);
  useEffect(() => {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(pendingFamilies));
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
    setPendingFamilies((current) => [...current, family]);
    if (navigator.onLine) {
      setFamilies((current) => [...current, family]);
      setPendingFamilies((current) => current.filter((item) => item.id !== family.id));
    }
  }
  function syncPendingFamilies() {
    if (pendingFamilies.length === 0) return;
    setFamilies((current) => {
      const ids = new Set(current.map((item) => item.id));
      return [...current, ...pendingFamilies.filter((item) => !ids.has(item.id))];
    });
    setPendingFamilies([]);
  }
  return <FamilyRegistryContext.Provider value={{ families, updateFamily, pendingFamilies, queueFamily, syncPendingFamilies }}>{children}</FamilyRegistryContext.Provider>;
}

export function useFamilyRegistry(): FamilyRegistryValue {
  const context = useContext(FamilyRegistryContext);
  if (!context) throw new Error("useFamilyRegistry must be used within FamilyRegistryProvider");
  return context;
}
