import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  RELIEF_POOL_CATEGORIES,
  type DonorContributionStatus,
  type DonorContributionUpdate,
  type InKindPledge,
  type LedgerInflow,
} from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";
import { illustrativeDonations } from "../data/illustrativeDisasterRecords";

const STORAGE_KEY = "transparelief.confirmed-donations";
const DONOR_UPDATES_KEY = "transparelief.donor-contribution-updates";
const IN_KIND_PLEDGES_KEY = "transparelief.in-kind-pledges";

interface DonationContextValue {
  donations: LedgerInflow[];
  donorUpdates: DonorContributionUpdate[];
  inKindPledges: InKindPledge[];
  addDonation: (donation: LedgerInflow) => void;
  addInKindPledge: (pledge: InKindPledge) => void;
  markInKindPledgeReceived: (pledgeId: string, receivedBy: string) => void;
  recordAllocationUpdate: (familyId: string, allocationId: string, relatedDonationIds?: string[], timestamp?: string) => void;
  recordClaimUpdate: (familyId: string, allocationId: string, relatedDonationIds?: string[], timestamp?: string) => void;
}

const DonationContext = createContext<DonationContextValue | null>(null);

function readStoredDonations(): LedgerInflow[] {
  if (typeof window === "undefined") return illustrativeDonations;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    const storedDonations = Array.isArray(value)
      ? (value as LedgerInflow[]).map((donation) =>
        donation.donorPublic === false ? { ...donation, donorAlias: "Anonymous Donor" } : donation,
      )
      : [];
    const storedIds = new Set(storedDonations.map((donation) => donation.id));
    const storedHashes = new Set(storedDonations.map((donation) => donation.txHash));
    return [
      ...storedDonations,
      ...illustrativeDonations.filter((donation) =>
        !storedIds.has(donation.id) && !storedHashes.has(donation.txHash),
      ),
    ];
  } catch {
    return illustrativeDonations;
  }
}

function isDonorContributionUpdate(value: unknown): value is DonorContributionUpdate {
  if (typeof value !== "object" || value === null) return false;
  const update = value as Record<string, unknown>;
  return typeof update.id === "string"
    && typeof update.donationId === "string"
    && typeof update.txHash === "string"
    && typeof update.donorName === "string"
    && typeof update.donorPublic === "boolean"
    && (update.donorIdentityName === undefined || typeof update.donorIdentityName === "string")
    && (update.disasterId === undefined || typeof update.disasterId === "string")
    && (update.reliefPool === undefined
      || (typeof update.reliefPool === "string" && RELIEF_POOL_CATEGORIES.some((pool) => pool === update.reliefPool)))
    && typeof update.amountPhp === "number"
    && Number.isFinite(update.amountPhp)
    && ["donation_received", "allocated_to_verified_household", "claimed_verified"].includes(String(update.status))
    && typeof update.statusAt === "string";
}

function readStoredDonorUpdates(): DonorContributionUpdate[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(DONOR_UPDATES_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isDonorContributionUpdate) : [];
  } catch {
    return [];
  }
}

function isInKindPledge(value: unknown): value is InKindPledge {
  if (typeof value !== "object" || value === null) return false;
  const pledge = value as Record<string, unknown>;
  return typeof pledge.id === "string"
    && typeof pledge.disasterId === "string"
    && typeof pledge.disasterTitle === "string"
    && typeof pledge.itemsDescription === "string"
    && (pledge.deliveryMethod === "drop_off" || pledge.deliveryMethod === "direct_delivery")
    && typeof pledge.donorIdentityName === "string"
    && typeof pledge.donorPublic === "boolean"
    && typeof pledge.donorMobile === "string"
    && typeof pledge.donorEmail === "string"
    && typeof pledge.donorOriginCity === "string"
    && pledge.conditionConfirmed === true
    && pledge.inspectionAuthorized === true
    && typeof pledge.signature === "string"
    && typeof pledge.signatureAt === "string"
    && (pledge.status === "pledged" || pledge.status === "received_verified")
    && typeof pledge.timestamp === "string"
    && (pledge.hubId === undefined || typeof pledge.hubId === "string")
    && (pledge.hubName === undefined || typeof pledge.hubName === "string")
    && (pledge.hubAddress === undefined || typeof pledge.hubAddress === "string")
    && (pledge.hubOperatingHours === undefined || typeof pledge.hubOperatingHours === "string")
    && (pledge.hubReceivingContact === undefined || typeof pledge.hubReceivingContact === "string")
    && (pledge.dropOffDate === undefined || typeof pledge.dropOffDate === "string")
    && (pledge.dropOffTimeWindow === undefined || typeof pledge.dropOffTimeWindow === "string")
    && (pledge.courierDetails === undefined || typeof pledge.courierDetails === "string")
    && (pledge.destination === undefined || typeof pledge.destination === "string")
    && (pledge.expectedArrival === undefined || typeof pledge.expectedArrival === "string")
    && (pledge.receivedAt === undefined || typeof pledge.receivedAt === "string")
    && (pledge.receivedBy === undefined || typeof pledge.receivedBy === "string");
}

function readStoredInKindPledges(): InKindPledge[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(IN_KIND_PLEDGES_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isInKindPledge) : [];
  } catch {
    return [];
  }
}

function createDonorUpdate(
  donation: LedgerInflow,
  status: DonorContributionStatus,
  statusAt: string,
  allocationId?: string,
): DonorContributionUpdate {
  return {
    id: `${donation.id}:${status}:${allocationId ?? "received"}`,
    donationId: donation.id,
    txHash: donation.txHash,
    ...(donation.donorUserId ? { donorUserId: donation.donorUserId } : {}),
    ...(donation.donorEmail ? { donorEmail: donation.donorEmail } : {}),
    ...(donation.donorWalletAddress ? { donorWalletAddress: donation.donorWalletAddress } : {}),
    ...(donation.donorIdentityName ? { donorIdentityName: donation.donorIdentityName } : {}),
    ...(donation.disasterId ? { disasterId: donation.disasterId } : {}),
    ...(donation.reliefPool ? { reliefPool: donation.reliefPool } : {}),
    donorName: donation.donorAlias,
    donorPublic: donation.donorPublic !== false,
    ...(donation.familyId ? { familyId: donation.familyId } : {}),
    amountPhp: donation.phpEquivalent,
    status,
    statusAt,
    ...(allocationId ? { allocationId } : {}),
  };
}

export function DonationProvider({ children }: { children: ReactNode }) {
  const [donations, setDonations] = useState<LedgerInflow[]>(readStoredDonations);
  const [donorUpdates, setDonorUpdates] = useState<DonorContributionUpdate[]>(readStoredDonorUpdates);
  const [inKindPledges, setInKindPledges] = useState<InKindPledge[]>(readStoredInKindPledges);
  const donationsRef = useRef(donations);
  const donorUpdatesRef = useRef(donorUpdates);
  const inKindPledgesRef = useRef(inKindPledges);

  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, donations);
    donationsRef.current = donations;
  }, [donations]);

  useEffect(() => {
    writeLocalStorageJson(IN_KIND_PLEDGES_KEY, inKindPledges);
    inKindPledgesRef.current = inKindPledges;
  }, [inKindPledges]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) {
        const nextDonations = readStoredDonations();
        donationsRef.current = nextDonations;
        setDonations(nextDonations);
      }
      if (event.key === DONOR_UPDATES_KEY) {
        const nextUpdates = readStoredDonorUpdates();
        donorUpdatesRef.current = nextUpdates;
        setDonorUpdates(nextUpdates);
      }
      if (event.key === IN_KIND_PLEDGES_KEY) {
        const nextPledges = readStoredInKindPledges();
        inKindPledgesRef.current = nextPledges;
        setInKindPledges(nextPledges);
      }
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  function addDonation(donation: LedgerInflow) {
    const publicDonation = donation.donorPublic === false
      ? { ...donation, donorAlias: "Anonymous Donor" }
      : donation;
    const nextDonations = [publicDonation, ...donationsRef.current.filter((item) => item.txHash !== donation.txHash)];
    donationsRef.current = nextDonations;
    setDonations(nextDonations);
    const update = createDonorUpdate(publicDonation, "donation_received", donation.timestamp);
    if (!donorUpdatesRef.current.some((item) => item.id === update.id)) {
      const nextUpdates = [update, ...donorUpdatesRef.current];
      donorUpdatesRef.current = nextUpdates;
      setDonorUpdates(nextUpdates);
      writeLocalStorageJson(DONOR_UPDATES_KEY, nextUpdates);
    }
  }

  function addInKindPledge(pledge: InKindPledge) {
    if (!isInKindPledge(pledge)) throw new Error("The in-kind pledge is incomplete or invalid.");
    if (inKindPledgesRef.current.some((item) => item.id === pledge.id)) {
      throw new Error("That in-kind pledge tracking ID is already in use.");
    }
    const nextPledges = [pledge, ...inKindPledgesRef.current];
    writeLocalStorageJson(IN_KIND_PLEDGES_KEY, nextPledges);
    inKindPledgesRef.current = nextPledges;
    setInKindPledges(nextPledges);
  }

  function markInKindPledgeReceived(pledgeId: string, receivedBy: string) {
    const pledge = inKindPledgesRef.current.find((item) => item.id === pledgeId);
    if (!pledge) throw new Error("The in-kind pledge could not be found.");
    if (pledge.status === "received_verified") return;
    const nextPledges = inKindPledgesRef.current.map((item) =>
      item.id === pledgeId
        ? { ...item, status: "received_verified" as const, receivedAt: new Date().toISOString(), receivedBy }
        : item,
    );
    writeLocalStorageJson(IN_KIND_PLEDGES_KEY, nextPledges);
    inKindPledgesRef.current = nextPledges;
    setInKindPledges(nextPledges);
  }

  function recordLifecycleUpdate(
    familyId: string,
    allocationId: string,
    relatedDonationIds: string[] | undefined,
    status: Exclude<DonorContributionStatus, "donation_received">,
    timestamp = new Date().toISOString(),
  ) {
    const normalizedFamilyId = familyId.trim().toUpperCase();
    const linkedIds = new Set(relatedDonationIds ?? []);
    const linkedDonations = donationsRef.current.filter((donation) =>
      linkedIds.size > 0
        ? linkedIds.has(donation.id)
        : donation.familyId?.toUpperCase() === normalizedFamilyId || donation.destination.toUpperCase() === normalizedFamilyId,
    );
    if (linkedDonations.length === 0) return;

    const nextUpdates = [...donorUpdatesRef.current];
    for (const donation of linkedDonations) {
      const update = createDonorUpdate({ ...donation, familyId: normalizedFamilyId }, status, timestamp, allocationId);
      if (!nextUpdates.some((item) => item.id === update.id)) nextUpdates.unshift(update);
    }
    if (nextUpdates.length === donorUpdatesRef.current.length) return;
    donorUpdatesRef.current = nextUpdates;
    setDonorUpdates(nextUpdates);
    writeLocalStorageJson(DONOR_UPDATES_KEY, nextUpdates);
  }

  function recordAllocationUpdate(familyId: string, allocationId: string, relatedDonationIds?: string[], timestamp?: string) {
    recordLifecycleUpdate(familyId, allocationId, relatedDonationIds, "allocated_to_verified_household", timestamp);
  }

  function recordClaimUpdate(familyId: string, allocationId: string, relatedDonationIds?: string[], timestamp?: string) {
    recordLifecycleUpdate(familyId, allocationId, relatedDonationIds, "claimed_verified", timestamp);
  }

  return (
    <DonationContext.Provider value={{
      donations,
      donorUpdates,
      inKindPledges,
      addDonation,
      addInKindPledge,
      markInKindPledgeReceived,
      recordAllocationUpdate,
      recordClaimUpdate,
    }}>
      {children}
    </DonationContext.Provider>
  );
}

export function useDonations(): DonationContextValue {
  const context = useContext(DonationContext);
  if (!context) throw new Error("useDonations must be used within DonationProvider");
  return context;
}
