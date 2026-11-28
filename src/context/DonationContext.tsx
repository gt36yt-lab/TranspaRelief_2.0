import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { LedgerInflow } from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";

const STORAGE_KEY = "transparelief.confirmed-donations";

interface DonationContextValue {
  donations: LedgerInflow[];
  addDonation: (donation: LedgerInflow) => void;
}

const DonationContext = createContext<DonationContextValue | null>(null);

function readStoredDonations(): LedgerInflow[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value)
      ? (value as LedgerInflow[]).map((donation) =>
        donation.donorPublic === false ? { ...donation, donorAlias: "Anonymous Donor" } : donation,
      )
      : [];
  } catch {
    return [];
  }
}

export function DonationProvider({ children }: { children: ReactNode }) {
  const [donations, setDonations] = useState<LedgerInflow[]>(readStoredDonations);

  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, donations);
  }, [donations]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setDonations(readStoredDonations());
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  function addDonation(donation: LedgerInflow) {
    const publicDonation = donation.donorPublic === false
      ? { ...donation, donorAlias: "Anonymous Donor" }
      : donation;
    setDonations((current) => [publicDonation, ...current.filter((item) => item.txHash !== donation.txHash)]);
  }

  return (
    <DonationContext.Provider value={{ donations, addDonation }}>
      {children}
    </DonationContext.Provider>
  );
}

export function useDonations(): DonationContextValue {
  const context = useContext(DonationContext);
  if (!context) throw new Error("useDonations must be used within DonationProvider");
  return context;
}
