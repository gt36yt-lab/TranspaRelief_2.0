import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AppUser, Family, NeedsAssessment } from "../types";
import { useAuth } from "./AuthContext";
import { writeLocalStorageJson } from "../lib/localStorage";

export const GOVERNANCE_ROLES = [
  "LGU Field Encoders",
  "CDRRMO Operations",
  "DSWD Eligibility Officers",
  "System Administrators",
] as const;
export type GovernanceRole = (typeof GOVERNANCE_ROLES)[number];

export const GOVERNANCE_ACTIONS = [
  "Draft Household Assessments",
  "Approve Relief Eligibility",
  "Confirm Proof-of-Delivery",
  "Modify Calamity Declarations",
  "Authorize Treasury Payouts",
] as const;
export type GovernanceAction = (typeof GOVERNANCE_ACTIONS)[number];

export interface GovernanceAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  agency: string;
  actionType: string;
  targetId: string;
  before: string;
  after: string;
  previousHash: string;
  hash: string;
}

export interface WhitelistedSupplier {
  id: string;
  name: string;
  permitId: string;
  payoutAddress: string;
  category: string;
  verified: boolean;
  active: boolean;
}

export interface TreasurySettings {
  walletAddress: string;
  highValueThresholdPhp: number;
  requiredSigners: number;
  totalSigners: number;
}

export interface EvacuationCenter {
  id: string;
  name: string;
  barangay: string;
  evacuees: number;
  capacity: number;
  open: boolean;
  region: string;
  province: string;
  cityMunicipality: string;
  islandGroup: "Luzon" | "Visayas" | "Mindanao";
  isIllustrative?: boolean;
}

export interface WarehouseStockItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  isIllustrative?: boolean;
}

export interface FieldInventory {
  centers: EvacuationCenter[];
  stock: WarehouseStockItem[];
}

export type OfflineFieldOperation =
  | { id: string; kind: "family-registration"; payload: Family; createdAt: string; actor: string }
  | { id: string; kind: "family-update"; payload: Family; createdAt: string; actor: string }
  | { id: string; kind: "needs-assessment"; payload: NeedsAssessment; createdAt: string; actor: string };

export type AnomalyResolution = "cleared" | "field-reverification" | "held";

interface AuditInput {
  actionType: string;
  targetId: string;
  before: string;
  after: string;
  actor?: string;
  agency?: string;
}

interface SupplierInput {
  name: string;
  permitId: string;
  payoutAddress: string;
  category: string;
}

interface GovernanceContextValue {
  auditEntries: GovernanceAuditEntry[];
  recordAudit: (input: AuditInput) => Promise<void>;
  permissions: Record<GovernanceRole, Record<GovernanceAction, boolean>>;
  hasPermission: (user: AppUser | null, action: GovernanceAction) => boolean;
  setPermission: (role: GovernanceRole, action: GovernanceAction, allowed: boolean) => Promise<void>;
  suppliers: WhitelistedSupplier[];
  addSupplier: (input: SupplierInput) => Promise<WhitelistedSupplier>;
  updateSupplier: (id: string, patch: Partial<Pick<WhitelistedSupplier, "verified" | "active">>) => Promise<void>;
  treasurySettings: TreasurySettings;
  updateTreasurySettings: (settings: TreasurySettings) => Promise<void>;
  inventory: FieldInventory;
  adjustStock: (itemId: string, delta: number) => Promise<void>;
  updateCenter: (centerId: string, patch: Partial<Pick<EvacuationCenter, "evacuees" | "capacity" | "open">>) => Promise<void>;
  simulatedOffline: boolean;
  isOnline: boolean;
  offlineQueue: OfflineFieldOperation[];
  setSimulatedOffline: (offline: boolean) => void;
  enqueueOfflineOperation: (operation: Omit<OfflineFieldOperation, "id" | "createdAt">) => void;
  registerOfflineSyncHandler: (handler: (items: OfflineFieldOperation[]) => Promise<void>) => () => void;
  syncOfflineQueue: () => Promise<number>;
  anomalyResolutions: Record<string, AnomalyResolution>;
  resolveAnomaly: (id: string, resolution: AnomalyResolution) => Promise<void>;
}

const STORAGE = {
  audit: "transparelief.governance-audit",
  permissions: "transparelief.governance-permissions",
  suppliers: "transparelief.whitelisted-suppliers",
  treasury: "transparelief.treasury-settings",
  inventory: "transparelief.field-inventory",
  offlineMode: "transparelief.simulated-offline",
  offlineQueue: "transparelief.pending-offline-queue",
  anomalies: "transparelief.anomaly-resolutions",
} as const;
const AUDIT_EVENT = "transparelief:audit-updated";

const DEFAULT_PERMISSIONS: Record<GovernanceRole, Record<GovernanceAction, boolean>> = {
  "LGU Field Encoders": {
    "Draft Household Assessments": true,
    "Approve Relief Eligibility": true,
    "Confirm Proof-of-Delivery": true,
    "Modify Calamity Declarations": true,
    "Authorize Treasury Payouts": false,
  },
  "CDRRMO Operations": {
    "Draft Household Assessments": true,
    "Approve Relief Eligibility": false,
    "Confirm Proof-of-Delivery": true,
    "Modify Calamity Declarations": true,
    "Authorize Treasury Payouts": false,
  },
  "DSWD Eligibility Officers": {
    "Draft Household Assessments": true,
    "Approve Relief Eligibility": true,
    "Confirm Proof-of-Delivery": true,
    "Modify Calamity Declarations": false,
    "Authorize Treasury Payouts": false,
  },
  "System Administrators": {
    "Draft Household Assessments": true,
    "Approve Relief Eligibility": true,
    "Confirm Proof-of-Delivery": true,
    "Modify Calamity Declarations": true,
    "Authorize Treasury Payouts": true,
  },
};

const DEFAULT_TREASURY_SETTINGS: TreasurySettings = {
  walletAddress: "GDTVFSXEPG…RZA7L2XMGN",
  highValueThresholdPhp: 50000,
  requiredSigners: 2,
  totalSigners: 3,
};

const DEFAULT_INVENTORY: FieldInventory = {
  centers: [
    { id: "evac-amas", name: "Amas Elementary School", barangay: "Amas", evacuees: 118, capacity: 250, open: true, cityMunicipality: "Kidapawan City", province: "Cotabato", region: "Region XII (SOCCSKSARGEN)", islandGroup: "Mindanao", isIllustrative: true },
    { id: "evac-poblacion", name: "Kidapawan City Gymnasium", barangay: "Poblacion", evacuees: 84, capacity: 180, open: true, cityMunicipality: "Kidapawan City", province: "Cotabato", region: "Region XII (SOCCSKSARGEN)", islandGroup: "Mindanao", isIllustrative: true },
    { id: "evac-ginatilan", name: "Ginatilan Barangay Hall", barangay: "Ginatilan", evacuees: 0, capacity: 90, open: false, cityMunicipality: "Kidapawan City", province: "Cotabato", region: "Region XII (SOCCSKSARGEN)", islandGroup: "Mindanao", isIllustrative: true },
    { id: "evac-mayon-padang", name: "Padang Community Evacuation Center", barangay: "Padang", evacuees: 86, capacity: 180, open: true, region: "Region V (Bicol Region)", province: "Albay", cityMunicipality: "Legazpi City", islandGroup: "Luzon", isIllustrative: true },
    { id: "evac-tuguegarao-buntun", name: "Buntun Riverside Evacuation Center", barangay: "Buntun", evacuees: 124, capacity: 240, open: true, region: "Region II (Cagayan Valley)", province: "Cagayan", cityMunicipality: "Tuguegarao City", islandGroup: "Luzon", isIllustrative: true },
    { id: "evac-marikina-nangka", name: "Nangka Elementary School", barangay: "Nangka", evacuees: 143, capacity: 300, open: true, region: "NCR (National Capital Region)", province: "Metro Manila", cityMunicipality: "Marikina City", islandGroup: "Luzon", isIllustrative: true },
    { id: "evac-tacloban-70", name: "Barangay 70 Multi-Purpose Hall", barangay: "70", evacuees: 98, capacity: 220, open: true, region: "Region VIII (Eastern Visayas)", province: "Leyte", cityMunicipality: "Tacloban City", islandGroup: "Visayas", isIllustrative: true },
    { id: "evac-tagbilaran-bool", name: "Bool Barangay Evacuation School", barangay: "Bool", evacuees: 67, capacity: 150, open: true, region: "Region VII (Central Visayas)", province: "Bohol", cityMunicipality: "Tagbilaran City", islandGroup: "Visayas", isIllustrative: true },
    { id: "evac-cebu-mambaling", name: "Mambaling Community Center", barangay: "Mambaling", evacuees: 54, capacity: 130, open: false, region: "Region VII (Central Visayas)", province: "Cebu", cityMunicipality: "Cebu City", islandGroup: "Visayas", isIllustrative: true },
    { id: "evac-davao-agdao", name: "Agdao District Relief Center", barangay: "Agdao", evacuees: 112, capacity: 260, open: true, region: "Region XI (Davao Region)", province: "Davao del Sur", cityMunicipality: "Davao City", islandGroup: "Mindanao", isIllustrative: true },
    { id: "evac-midsayap-anonang", name: "Anonang Covered Court", barangay: "Anonang", evacuees: 73, capacity: 160, open: true, region: "Region XII (SOCCSKSARGEN)", province: "Cotabato", cityMunicipality: "Midsayap", islandGroup: "Mindanao", isIllustrative: true },
  ],
  stock: [
    { id: "ffp", name: "Family Food Packs (FFPs)", quantity: 420, unit: "packs" },
    { id: "hygiene", name: "Hygiene & Sleep Kits", quantity: 280, unit: "kits" },
    { id: "shelter", name: "Emergency Shelter Kits", quantity: 96, unit: "kits" },
    { id: "water", name: "Water Purification Tablets", quantity: 1800, unit: "tablets" },
    { id: "regional-luzon-food", name: "Emergency Family Food Packs", quantity: 610, unit: "packs", region: "Luzon · Bicol / Cagayan / NCR", isIllustrative: true },
    { id: "regional-visayas-food", name: "Emergency Family Food Packs", quantity: 430, unit: "packs", region: "Visayas · Eastern / Central Visayas", isIllustrative: true },
    { id: "regional-mindanao-food", name: "Emergency Family Food Packs", quantity: 540, unit: "packs", region: "Mindanao · Davao / SOCCSKSARGEN", isIllustrative: true },
    { id: "regional-luzon-water", name: "Water Purification Kits", quantity: 920, unit: "kits", region: "Luzon · Bicol / Cagayan / NCR", isIllustrative: true },
    { id: "regional-visayas-hygiene", name: "Hygiene & Infant Care Kits", quantity: 315, unit: "kits", region: "Visayas · Eastern / Central Visayas", isIllustrative: true },
    { id: "regional-mindanao-shelter", name: "Tarpaulin Shelter Kits", quantity: 225, unit: "kits", region: "Mindanao · Davao / SOCCSKSARGEN", isIllustrative: true },
    { id: "municipal-stock-dis-001", name: "Family Food Packs", quantity: 240, unit: "packs", region: "Region XII (SOCCSKSARGEN)", province: "Cotabato", cityMunicipality: "Kidapawan City", isIllustrative: true },
    { id: "municipal-stock-dis-002", name: "Ashfall Protection & Family Kits", quantity: 180, unit: "kits", region: "Region V (Bicol Region)", province: "Albay", cityMunicipality: "Legazpi City", isIllustrative: true },
    { id: "municipal-stock-dis-003", name: "Emergency Shelter Kits", quantity: 126, unit: "kits", region: "Region VIII (Eastern Visayas)", province: "Leyte", cityMunicipality: "Tacloban City", isIllustrative: true },
    { id: "municipal-stock-dis-004", name: "Water & Hygiene Kits", quantity: 310, unit: "kits", region: "Region II (Cagayan Valley)", province: "Cagayan", cityMunicipality: "Tuguegarao City", isIllustrative: true },
    { id: "municipal-stock-dis-005", name: "Emergency Family Food Packs", quantity: 195, unit: "packs", region: "Region VII (Central Visayas)", province: "Bohol", cityMunicipality: "Tagbilaran City", isIllustrative: true },
    { id: "municipal-stock-dis-006", name: "Water & Hygiene Kits", quantity: 280, unit: "kits", region: "Region XI (Davao Region)", province: "Davao del Sur", cityMunicipality: "Davao City", isIllustrative: true },
    { id: "municipal-stock-dis-007", name: "Flood Recovery Family Packs", quantity: 325, unit: "packs", region: "NCR (National Capital Region)", province: "Metro Manila", cityMunicipality: "Marikina City", isIllustrative: true },
    { id: "municipal-stock-dis-008", name: "Emergency Shelter & Water Kits", quantity: 215, unit: "kits", region: "Region III (Central Luzon)", province: "Pampanga", cityMunicipality: "San Fernando", isIllustrative: true },
    { id: "municipal-stock-dis-009", name: "Seismic Safety & Hygiene Kits", quantity: 170, unit: "kits", region: "Region VII (Central Visayas)", province: "Cebu", cityMunicipality: "Cebu City", isIllustrative: true },
    { id: "municipal-stock-dis-010", name: "Family Food Packs", quantity: 205, unit: "packs", region: "Region XII (SOCCSKSARGEN)", province: "Cotabato", cityMunicipality: "Midsayap", isIllustrative: true },
  ],
};

const ILLUSTRATIVE_AUDIT_RECORDS: Omit<GovernanceAuditEntry, "previousHash" | "hash">[] = [
  { id: "seed-audit-luzon-001", timestamp: "2026-11-29T02:20:00.000Z", actor: "Illustrative LGU Desk", agency: "LGU · Luzon", actionType: "Household needs review · illustrative", targetId: "DIS-2026-002 · Region V", before: "Field assessment pending", after: "Illustrative assessment cohort reviewed; no live beneficiary data." },
  { id: "seed-audit-luzon-002", timestamp: "2026-11-29T03:45:00.000Z", actor: "Illustrative CDRRMO Desk", agency: "CDRRMO · Luzon", actionType: "Evacuation headcount sync · illustrative", targetId: "DIS-2026-004 · Region II", before: "Previous sample count: 108", after: "Illustrative sample count: 124 evacuees; center capacity 240." },
  { id: "seed-audit-visayas-001", timestamp: "2026-11-29T05:10:00.000Z", actor: "Illustrative DSWD Desk", agency: "DSWD · Visayas", actionType: "Relief delivery verification · illustrative", targetId: "DIS-2026-003 · Region VIII", before: "Dispatch manifest recorded", after: "Illustrative food and shelter delivery receipt linked to sample transaction." },
  { id: "seed-audit-visayas-002", timestamp: "2026-11-29T06:35:00.000Z", actor: "Illustrative LGU Desk", agency: "LGU · Visayas", actionType: "Warehouse stock reconciliation · illustrative", targetId: "DIS-2026-005 · Region VII", before: "Sample stock count submitted", after: "Illustrative hygiene and water kit count reconciled for prototype display." },
  { id: "seed-audit-mindanao-001", timestamp: "2026-11-29T08:00:00.000Z", actor: "Illustrative CDRRMO Desk", agency: "CDRRMO · Mindanao", actionType: "Household request flagged · illustrative", targetId: "DIS-2026-006 · Region XI", before: "Water ration request within review queue", after: "Illustrative quantity flag routed for field review; no live disbursement." },
  { id: "seed-audit-mindanao-002", timestamp: "2026-11-29T09:25:00.000Z", actor: "Illustrative DSWD Desk", agency: "DSWD · Mindanao", actionType: "Relief allocation reconciliation · illustrative", targetId: "DIS-2026-010 · Region XII", before: "Sample campaign pool recorded", after: "Illustrative allocation and proof-of-delivery references reconciled." },
];

function mergeById<T extends { id: string }>(defaults: T[], stored: unknown): T[] {
  const saved = Array.isArray(stored)
    ? stored.filter((item): item is T =>
        typeof item === "object" && item !== null && typeof (item as { id?: unknown }).id === "string",
      )
    : [];
  const defaultsById = new Map(defaults.map((item) => [item.id, item]));
  const savedIds = new Set(saved.map((item) => item.id));
  return [
    ...saved.map((item) => {
      const seed = defaultsById.get(item.id);
      return seed ? { ...seed, ...item } : item;
    }),
    ...defaults.filter((item) => !savedIds.has(item.id)),
  ];
}

function mergeEvacuationCenters(defaults: EvacuationCenter[], stored: unknown): EvacuationCenter[] {
  const saved = Array.isArray(stored)
    ? stored.filter((item): item is EvacuationCenter =>
        typeof item === "object" && item !== null && typeof (item as { id?: unknown }).id === "string",
      )
    : [];
  const defaultsById = new Map(defaults.map((item) => [item.id, item]));
  const savedIds = new Set(saved.map((item) => item.id));
  return [
    ...saved.map((item) => {
      const seed = defaultsById.get(item.id);
      return seed
        ? {
            ...seed,
            ...item,
            barangay: seed.barangay,
            cityMunicipality: seed.cityMunicipality,
            province: seed.province,
            region: seed.region,
            islandGroup: seed.islandGroup,
            isIllustrative: seed.isIllustrative,
          }
        : item;
    }),
    ...defaults.filter((item) => !savedIds.has(item.id)),
  ];
}

function mergeFieldInventory(stored: Partial<FieldInventory>): FieldInventory {
  return {
    centers: mergeEvacuationCenters(DEFAULT_INVENTORY.centers, stored.centers),
    stock: mergeById(DEFAULT_INVENTORY.stock, stored.stock),
  };
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const raw = window.localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error(`Could not read ${key} from browser storage.`, error);
    return fallback;
  }
}

function governanceRoleForUser(user: AppUser): GovernanceRole | null {
  if (user.role === "super_admin") return "System Administrators";
  if (user.role !== "lgu" || user.verificationStatus !== "verified") return null;
  if (user.agency === "CDRRMO") return "CDRRMO Operations";
  if (user.agency === "DSWD") return "DSWD Eligibility Officers";
  return "LGU Field Encoders";
}

async function hashAuditPayload(payload: Omit<GovernanceAuditEntry, "hash">): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Secure SHA-256 audit hashing is unavailable in this browser.");
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyAuditChain(entries: GovernanceAuditEntry[]): Promise<boolean> {
  let previousHash = "GENESIS";
  for (const entry of entries) {
    if (entry.previousHash !== previousHash) return false;
    const { hash, ...payload } = entry;
    if (await hashAuditPayload(payload) !== hash) return false;
    previousHash = hash;
  }
  return true;
}

const GovernanceContext = createContext<GovernanceContextValue | null>(null);

export function SystemGovernanceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [auditEntries, setAuditEntries] = useState<GovernanceAuditEntry[]>(() => readStorage(STORAGE.audit, []));
  const [permissions, setPermissions] = useState(() => ({
    ...DEFAULT_PERMISSIONS,
    ...readStorage<Partial<typeof DEFAULT_PERMISSIONS>>(STORAGE.permissions, {}),
  }));
  const [suppliers, setSuppliers] = useState<WhitelistedSupplier[]>(() => readStorage(STORAGE.suppliers, []));
  const [treasurySettings, setTreasurySettings] = useState<TreasurySettings>(() => ({
    ...DEFAULT_TREASURY_SETTINGS,
    ...readStorage<Partial<TreasurySettings>>(STORAGE.treasury, {}),
  }));
  const [inventory, setInventory] = useState<FieldInventory>(() =>
    mergeFieldInventory(readStorage<Partial<FieldInventory>>(STORAGE.inventory, {})),
  );
  const [simulatedOffline, setSimulatedOfflineState] = useState<boolean>(() => readStorage(STORAGE.offlineMode, false));
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState<OfflineFieldOperation[]>(() => readStorage(STORAGE.offlineQueue, []));
  const [anomalyResolutions, setAnomalyResolutions] = useState<Record<string, AnomalyResolution>>(() => readStorage(STORAGE.anomalies, {}));
  const auditQueue = useRef<Promise<void>>(Promise.resolve());
  const syncHandler = useRef<((items: OfflineFieldOperation[]) => Promise<void>) | null>(null);

  useEffect(() => { writeLocalStorageJson(STORAGE.permissions, permissions); }, [permissions]);
  useEffect(() => { writeLocalStorageJson(STORAGE.suppliers, suppliers); }, [suppliers]);
  useEffect(() => { writeLocalStorageJson(STORAGE.treasury, treasurySettings); }, [treasurySettings]);
  useEffect(() => { writeLocalStorageJson(STORAGE.inventory, inventory); }, [inventory]);
  useEffect(() => { writeLocalStorageJson(STORAGE.offlineMode, simulatedOffline); }, [simulatedOffline]);
  useEffect(() => { writeLocalStorageJson(STORAGE.offlineQueue, offlineQueue); }, [offlineQueue]);
  useEffect(() => { writeLocalStorageJson(STORAGE.anomalies, anomalyResolutions); }, [anomalyResolutions]);

  const recordAudit = useCallback((input: AuditInput) => {
    const result = auditQueue.current.then(async () => {
      const current = readStorage<GovernanceAuditEntry[]>(STORAGE.audit, []);
      const last = current[current.length - 1];
      const payload: Omit<GovernanceAuditEntry, "hash"> = {
        id: `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toISOString(),
        actor: input.actor ?? user?.name ?? "Unknown actor",
        agency: input.agency ?? user?.agency ?? (user?.role === "super_admin" ? "System Administration" : "Unspecified"),
        actionType: input.actionType,
        targetId: input.targetId,
        before: input.before,
        after: input.after,
        previousHash: last?.hash ?? "GENESIS",
      };
      const entry: GovernanceAuditEntry = { ...payload, hash: await hashAuditPayload(payload) };
      const next = [...current, entry];
      writeLocalStorageJson(STORAGE.audit, next);
      setAuditEntries(next);
      window.dispatchEvent(new Event(AUDIT_EVENT));
    });
    auditQueue.current = result.catch(() => undefined);
    return result;
  }, [user]);

  useEffect(() => {
    const seedTask = auditQueue.current.then(async () => {
      const current = readStorage<GovernanceAuditEntry[]>(STORAGE.audit, []);
      const existingIds = new Set(current.map((entry) => entry.id));
      const missingRecords = ILLUSTRATIVE_AUDIT_RECORDS.filter((record) => !existingIds.has(record.id));
      if (missingRecords.length === 0) return;
      const next = [...current];
      for (const record of missingRecords) {
        const payload = {
          ...record,
          previousHash: next[next.length - 1]?.hash ?? "GENESIS",
        };
        next.push({ ...payload, hash: await hashAuditPayload(payload) });
      }
      writeLocalStorageJson(STORAGE.audit, next);
      setAuditEntries(next);
      window.dispatchEvent(new Event(AUDIT_EVENT));
    });
    auditQueue.current = seedTask.catch((error: unknown) => {
      console.error("Could not add illustrative records to the audit log.", error);
    });
  }, []);

  useEffect(() => {
    const refreshAudit = () => setAuditEntries(readStorage(STORAGE.audit, []));
    window.addEventListener(AUDIT_EVENT, refreshAudit);
    window.addEventListener("storage", refreshAudit);
    return () => {
      window.removeEventListener(AUDIT_EVENT, refreshAudit);
      window.removeEventListener("storage", refreshAudit);
    };
  }, []);

  const hasPermission = useCallback((currentUser: AppUser | null, action: GovernanceAction) => {
    if (!currentUser) return false;
    const role = governanceRoleForUser(currentUser);
    return role ? permissions[role][action] : false;
  }, [permissions]);

  const requireSystemAdministrator = useCallback(() => {
    if (user?.role !== "super_admin") {
      throw new Error("Only the System Administrator can change governance, treasury, and supplier whitelist settings.");
    }
  }, [user]);

  const setPermission = useCallback(async (role: GovernanceRole, action: GovernanceAction, allowed: boolean) => {
    requireSystemAdministrator();
    const before = permissions[role][action];
    if (before === allowed) return;
    await recordAudit({
      actionType: "RBAC permission updated",
      targetId: `${role} / ${action}`,
      before: String(before),
      after: String(allowed),
    });
    setPermissions((current) => ({ ...current, [role]: { ...current[role], [action]: allowed } }));
  }, [permissions, recordAudit, requireSystemAdministrator]);

  const addSupplier = useCallback(async (input: SupplierInput) => {
    requireSystemAdministrator();
    const supplier: WhitelistedSupplier = {
      id: `supplier-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: input.name.trim(),
      permitId: input.permitId.trim(),
      payoutAddress: input.payoutAddress.trim(),
      category: input.category.trim(),
      verified: false,
      active: false,
    };
    if (!supplier.name || !supplier.permitId || !supplier.payoutAddress || !supplier.category) {
      throw new Error("Complete supplier name, permit ID, Stellar address, and category.");
    }
    await recordAudit({
      actionType: "Supplier submitted for whitelist review",
      targetId: supplier.id,
      before: "Not listed",
      after: `${supplier.name} · Pending verification`,
    });
    setSuppliers((current) => [supplier, ...current]);
    return supplier;
  }, [recordAudit, requireSystemAdministrator]);

  const updateSupplier = useCallback(async (
    id: string,
    patch: Partial<Pick<WhitelistedSupplier, "verified" | "active">>,
  ) => {
    requireSystemAdministrator();
    const supplier = suppliers.find((item) => item.id === id);
    if (!supplier) throw new Error("Supplier record was not found.");
    const next = { ...supplier, ...patch };
    if (next.active && !next.verified) throw new Error("Verify a supplier before activating its payout whitelist entry.");
    await recordAudit({
      actionType: next.active ? "Supplier whitelisted" : patch.verified ? "Supplier verified" : "Supplier whitelist status changed",
      targetId: id,
      before: `${supplier.verified ? "Verified" : "Unverified"} / ${supplier.active ? "Active" : "Suspended"}`,
      after: `${next.verified ? "Verified" : "Unverified"} / ${next.active ? "Active" : "Suspended"}`,
    });
    setSuppliers((current) => current.map((item) => item.id === id ? next : item));
  }, [recordAudit, requireSystemAdministrator, suppliers]);

  const updateTreasurySettings = useCallback(async (settings: TreasurySettings) => {
    requireSystemAdministrator();
    if (!Number.isFinite(settings.highValueThresholdPhp) || settings.highValueThresholdPhp <= 0) {
      throw new Error("The large-payout threshold must be a positive amount.");
    }
    if (settings.totalSigners !== DEFAULT_TREASURY_SETTINGS.totalSigners) {
      throw new Error(`This prototype has ${DEFAULT_TREASURY_SETTINGS.totalSigners} configured signer identities; update the signer set before changing its size.`);
    }
    if (!Number.isInteger(settings.requiredSigners) || settings.requiredSigners < 1 || settings.requiredSigners > settings.totalSigners) {
      throw new Error("Required signers must be between 1 and the total signer count.");
    }
    const before = treasurySettings;
    await recordAudit({
      actionType: "Treasury controls updated",
      targetId: "Relief Treasury",
      before: `${before.walletAddress} · ${before.requiredSigners}-of-${before.totalSigners} above ₱${before.highValueThresholdPhp}`,
      after: `${settings.walletAddress} · ${settings.requiredSigners}-of-${settings.totalSigners} above ₱${settings.highValueThresholdPhp}`,
    });
    setTreasurySettings(settings);
  }, [recordAudit, requireSystemAdministrator, treasurySettings]);

  const adjustStock = useCallback(async (itemId: string, delta: number) => {
    const item = inventory.stock.find((entry) => entry.id === itemId);
    if (!item || !Number.isInteger(delta) || item.quantity + delta < 0) {
      throw new Error("Stock adjustment must be a whole-number change that does not make stock negative.");
    }
    await recordAudit({
      actionType: "Warehouse stock adjusted",
      targetId: itemId,
      before: `${item.quantity} ${item.unit}`,
      after: `${item.quantity + delta} ${item.unit}`,
    });
    setInventory((current) => ({
      ...current,
      stock: current.stock.map((entry) => entry.id === itemId ? { ...entry, quantity: entry.quantity + delta } : entry),
    }));
  }, [inventory.stock, recordAudit]);

  const updateCenter = useCallback(async (centerId: string, patch: Partial<Pick<EvacuationCenter, "evacuees" | "capacity" | "open">>) => {
    const center = inventory.centers.find((entry) => entry.id === centerId);
    if (!center) throw new Error("Evacuation center was not found.");
    const nextCenter = { ...center, ...patch };
    if (nextCenter.capacity < 0 || nextCenter.evacuees < 0 || nextCenter.evacuees > nextCenter.capacity) {
      throw new Error("Evacuee headcount must be between zero and the center's maximum capacity.");
    }
    await recordAudit({
      actionType: "Evacuation center status updated",
      targetId: centerId,
      before: `${center.evacuees}/${center.capacity} · ${center.open ? "Open" : "Closed"}`,
      after: `${nextCenter.evacuees}/${nextCenter.capacity} · ${nextCenter.open ? "Open" : "Closed"}`,
    });
    setInventory((current) => ({
      ...current,
      centers: current.centers.map((entry) => entry.id === centerId ? nextCenter : entry),
    }));
  }, [inventory.centers, recordAudit]);

  const setSimulatedOffline = useCallback((offline: boolean) => {
    setSimulatedOfflineState(offline);
  }, []);

  const enqueueOfflineOperation = useCallback((operation: Omit<OfflineFieldOperation, "id" | "createdAt">) => {
    const queued = {
      ...operation,
      id: `offline-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    } as OfflineFieldOperation;
    setOfflineQueue((current) => [...current, queued]);
  }, []);

  const registerOfflineSyncHandler = useCallback((
    handler: (items: OfflineFieldOperation[]) => Promise<void>,
  ) => {
    syncHandler.current = handler;
    return () => {
      if (syncHandler.current === handler) syncHandler.current = null;
    };
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline) throw new Error("Reconnect to the internet before syncing the pending field queue.");
    if (offlineQueue.length === 0) return 0;
    if (!syncHandler.current) throw new Error("The registry sync handler is not ready yet.");
    const batch = [...offlineQueue];
    await syncHandler.current(batch);
    const syncedIds = new Set(batch.map((item) => item.id));
    setOfflineQueue((current) => current.filter((item) => !syncedIds.has(item.id)));
    await recordAudit({
      actionType: "Offline field queue synchronized",
      targetId: `${batch.length} queued record${batch.length === 1 ? "" : "s"}`,
      before: `${offlineQueue.length} pending`,
      after: "Synced to local registry",
    });
    return batch.length;
  }, [isOnline, offlineQueue, recordAudit]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!simulatedOffline && offlineQueue.length > 0) {
        window.setTimeout(() => {
          void syncOfflineQueue().catch((error: unknown) => console.error("Automatic field queue sync failed.", error));
        }, 0);
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [offlineQueue.length, simulatedOffline, syncOfflineQueue]);

  const resolveAnomaly = useCallback(async (id: string, resolution: AnomalyResolution) => {
    requireSystemAdministrator();
    const before = anomalyResolutions[id] ?? "unreviewed";
    await recordAudit({
      actionType: `Integrity review: ${resolution}`,
      targetId: id,
      before,
      after: resolution,
    });
    setAnomalyResolutions((current) => ({ ...current, [id]: resolution }));
  }, [anomalyResolutions, recordAudit, requireSystemAdministrator]);

  const value: GovernanceContextValue = {
    auditEntries,
    recordAudit,
    permissions,
    hasPermission,
    setPermission,
    suppliers,
    addSupplier,
    updateSupplier,
    treasurySettings,
    updateTreasurySettings,
    inventory,
    adjustStock,
    updateCenter,
    simulatedOffline,
    isOnline,
    offlineQueue,
    setSimulatedOffline,
    enqueueOfflineOperation,
    registerOfflineSyncHandler,
    syncOfflineQueue,
    anomalyResolutions,
    resolveAnomaly,
  };

  return <GovernanceContext.Provider value={value}>{children}</GovernanceContext.Provider>;
}

export function useSystemGovernance(): GovernanceContextValue {
  const context = useContext(GovernanceContext);
  if (!context) throw new Error("useSystemGovernance must be used within SystemGovernanceProvider");
  return context;
}

