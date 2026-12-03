import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { initialDisasters } from "../data/disasters";
import { writeLocalStorageJson } from "../lib/localStorage";
import { normalizeUrgencyValue, URGENCY_LEVELS } from "../lib/urgency";
import { normalizeRegionLabel } from "../data/philippineLocations";
import { getCityCoordinates } from "../data/psgcLocations";
import type {
  AgencyType,
  DisasterReport,
  DisasterStatus,
  DisasterType,
  IslandGroup,
  StoredEvidenceImage,
} from "../types";
import { AGENCY_TYPES } from "../types";
import { useAuth } from "./AuthContext";
import { useSystemGovernance } from "./SystemGovernanceContext";

const STORAGE_KEY = "transparelief.disaster-watch";
const DISASTER_TYPES: DisasterType[] = [
  "Typhoon",
  "Flood",
  "Earthquake",
  "Volcanic Activity",
  "Landslide",
  "Fire",
  "Drought",
];
const ISLAND_GROUPS: IslandGroup[] = ["Luzon", "Visayas", "Mindanao"];
const DISASTER_STATUSES: DisasterStatus[] = [
  "Pending",
  "Verified",
  "Rejected",
  "Active Response",
  "Recovery",
  "Closed",
];

export type NewDisasterReport = Omit<
  DisasterReport,
  "id" | "status" | "submittedByLgu" | "verifiedBy" | "createdAt" | "lastUpdatedAt" | "updatesLog" | "isSeedData"
> & { latitude: number; longitude: number };

interface DisasterContextValue {
  disasters: DisasterReport[];
  submitDisasterReport: (input: NewDisasterReport) => Promise<void>;
  transitionDisaster: (disasterId: string, status: DisasterStatus) => Promise<void>;
  appendSituationUpdate: (disasterId: string, summary: string) => Promise<void>;
}

const DisasterContext = createContext<DisasterContextValue | null>(null);

function isStoredEvidenceImage(value: unknown): value is StoredEvidenceImage {
  if (typeof value !== "object" || value === null) return false;
  const image = value as Record<string, unknown>;
  return typeof image.fileName === "string"
    && typeof image.dataUrl === "string"
    && image.dataUrl.startsWith("data:image/");
}

function isDisasterReport(value: unknown): value is DisasterReport {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Record<string, unknown>;
  return typeof report.id === "string"
    && typeof report.title === "string"
    && DISASTER_TYPES.includes(report.disasterType as DisasterType)
    && ISLAND_GROUPS.includes(report.islandGroup as IslandGroup)
    && typeof report.region === "string"
    && typeof report.province === "string"
    && typeof report.cityMunicipality === "string"
    && (report.latitude === undefined || (typeof report.latitude === "number" && Number.isFinite(report.latitude)))
    && (report.longitude === undefined || (typeof report.longitude === "number" && Number.isFinite(report.longitude)))
    && Array.isArray(report.barangaysAffected)
    && report.barangaysAffected.every((barangay) => typeof barangay === "string")
    && URGENCY_LEVELS.includes(report.severity as (typeof URGENCY_LEVELS)[number])
    && DISASTER_STATUSES.includes(report.status as DisasterStatus)
    && (report.reportedByAgency === undefined || AGENCY_TYPES.includes(report.reportedByAgency as AgencyType))
    && (report.verifiedByAgencies === undefined
      || (Array.isArray(report.verifiedByAgencies) && report.verifiedByAgencies.every((agency) => AGENCY_TYPES.includes(agency as AgencyType))))
    && typeof report.stateOfCalamity === "boolean"
    && typeof report.estimatedImpactPhp === "number"
    && Number.isFinite(report.estimatedImpactPhp)
    && typeof report.impactSummary === "string"
    && typeof report.affectedFamiliesCount === "number"
    && Number.isFinite(report.affectedFamiliesCount)
    && Array.isArray(report.supportingDocuments)
    && report.supportingDocuments.every(isStoredEvidenceImage)
    && typeof report.submittedByLgu === "string"
    && typeof report.createdAt === "string"
    && typeof report.lastUpdatedAt === "string"
    && Array.isArray(report.updatesLog)
    && report.updatesLog.every((entry) => {
      if (typeof entry !== "object" || entry === null) return false;
      const log = entry as Record<string, unknown>;
      return typeof log.id === "string"
        && typeof log.timestamp === "string"
        && typeof log.updatedBy === "string"
        && typeof log.summary === "string"
        && Array.isArray(log.changedFields)
        && log.changedFields.every((field) => typeof field === "string");
    });
}

function readDisasters(): DisasterReport[] {
  if (typeof window === "undefined") return initialDisasters;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!Array.isArray(stored)) return initialDisasters;
    const storedReports = stored.filter(isDisasterReport).map((report) => {
      const seedRecord = report.isSeedData
        ? initialDisasters.find((seed) => seed.id === report.id)
        : undefined;
      const updatesLog = seedRecord
        ? [
            ...report.updatesLog,
            ...seedRecord.updatesLog.filter((seedUpdate) =>
              !report.updatesLog.some((update) => update.id === seedUpdate.id),
            ),
          ].sort((first, second) => first.timestamp.localeCompare(second.timestamp))
        : report.updatesLog;
      return {
        ...report,
        updatesLog,
        reportedByAgency: report.reportedByAgency ?? seedRecord?.reportedByAgency ?? "LGU",
        verifiedByAgencies: report.verifiedByAgencies ?? seedRecord?.verifiedByAgencies ?? [],
        severity: normalizeUrgencyValue(report.severity),
        region: normalizeRegionLabel(report.region) ?? report.region,
        ...((typeof report.latitude === "number" && typeof report.longitude === "number")
          ? {}
          : getCityCoordinates(report.cityMunicipality, report.province) ?? {}),
      };
    });
    const storedIds = new Set(storedReports.map((report) => report.id));
    return [
      ...storedReports,
      ...initialDisasters.filter((disaster) => !storedIds.has(disaster.id)),
    ];
  } catch {
    return initialDisasters;
  }
}

function canManageDisasters(user: ReturnType<typeof useAuth>["user"]): boolean {
  return user?.role === "super_admin"
    || (user?.role === "lgu" && user.verificationStatus === "verified");
}

function makeLogEntry(summary: string, updatedBy: string, changedFields: string[], timestamp: string) {
  return {
    id: `disaster-update-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp,
    updatedBy,
    summary,
    changedFields,
  };
}

function makeDisasterId(existing: DisasterReport[]): string {
  const year = new Date().getFullYear();
  const prefix = `DIS-${year}-`;
  const nextNumber = existing.reduce((highest, disaster) => {
    if (!disaster.id.startsWith(prefix)) return highest;
    return Math.max(highest, Number(disaster.id.slice(prefix.length)) || 0);
  }, 0) + 1;
  return `${prefix}${String(nextNumber).padStart(3, "0")}`;
}

export function DisasterProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { recordAudit, hasPermission } = useSystemGovernance();
  const [disasters, setDisasters] = useState<DisasterReport[]>(readDisasters);
  const disastersRef = useRef(disasters);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      const next = readDisasters();
      disastersRef.current = next;
      setDisasters(next);
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const persist = useCallback((next: DisasterReport[]) => {
    writeLocalStorageJson(STORAGE_KEY, next);
    disastersRef.current = next;
    setDisasters(next);
  }, []);

  async function submitDisasterReport(input: NewDisasterReport) {
    if (user?.role !== "super_admin") {
      throw new Error("Only the System Administrator can create a disaster report or set its map coordinates.");
    }
    if (input.stateOfCalamity && !hasPermission(user, "Modify Calamity Declarations")) {
      throw new Error("Your RBAC role is not permitted to modify calamity declarations.");
    }
    const barangaysAffected = input.barangaysAffected.map((barangay) => barangay.trim()).filter(Boolean);
    if (
      !input.title.trim()
      || !input.region.trim()
      || !input.province.trim()
      || !input.cityMunicipality.trim()
      || !Number.isFinite(input.latitude)
      || !Number.isFinite(input.longitude)
      || input.latitude < 4.5
      || input.latitude > 21.2
      || input.longitude < 116.8
      || input.longitude > 126.6
      || barangaysAffected.length === 0
      || !input.impactSummary.trim()
      || !Number.isFinite(input.estimatedImpactPhp)
      || input.estimatedImpactPhp < 0
      || (input.lguCalamityFundPhp !== undefined
        && (!Number.isFinite(input.lguCalamityFundPhp) || input.lguCalamityFundPhp < 0))
      || (input.totalVerifiedNeedPhp !== undefined
        && (!Number.isFinite(input.totalVerifiedNeedPhp) || input.totalVerifiedNeedPhp < 0))
      || !Number.isInteger(input.affectedFamiliesCount)
      || input.affectedFamiliesCount < 0
      || !input.supportingDocuments.every(isStoredEvidenceImage)
    ) {
      throw new Error("Complete the disaster location, impact summary, affected barangays, and valid impact estimates.");
    }

    const now = new Date().toISOString();
    const report: DisasterReport = {
      ...input,
      id: makeDisasterId(disastersRef.current),
      title: input.title.trim(),
      region: input.region.trim(),
      province: input.province.trim(),
      cityMunicipality: input.cityMunicipality.trim(),
      barangaysAffected,
      severity: normalizeUrgencyValue(input.severity),
      status: "Pending",
      stateOfCalamity: Boolean(input.stateOfCalamity),
      ...(input.calamityDeclarationRef?.trim() ? { calamityDeclarationRef: input.calamityDeclarationRef.trim() } : {}),
      ...(input.calamityDeclaredDate ? { calamityDeclaredDate: input.calamityDeclaredDate } : {}),
      impactSummary: input.impactSummary.trim(),
      submittedByLgu: user.name,
      reportedByAgency: input.reportedByAgency ?? user.agency ?? (user.role === "super_admin" ? "NDRRMC / OCD" : "LGU"),
      createdAt: now,
      lastUpdatedAt: now,
      updatesLog: [makeLogEntry(
        "Disaster report submitted for verification.",
        user.name,
        ["title", "location", "severity", "stateOfCalamity", "impact estimates", "supporting documents"],
        now,
      )],
    };
    await recordAudit({
      actionType: input.stateOfCalamity ? "Calamity declaration submitted" : "Disaster report submitted",
      targetId: report.id,
      before: "No report",
      after: `${report.status} · ${report.title}${report.stateOfCalamity ? " · State of Calamity" : ""}`,
    });
    persist([report, ...disastersRef.current]);
  }

  async function transitionDisaster(disasterId: string, status: DisasterStatus) {
    if (!user || !canManageDisasters(user)) {
      throw new Error("Only verified coordinating agency personnel or the System Administrator can review disaster reports.");
    }
    const current = disastersRef.current.find((disaster) => disaster.id === disasterId);
    if (!current) throw new Error("This disaster report could not be found.");

    const allowedTransitions: Record<DisasterStatus, DisasterStatus[]> = {
      Pending: ["Verified", "Rejected"],
      Verified: ["Active Response"],
      Rejected: [],
      "Active Response": ["Recovery"],
      Recovery: ["Closed"],
      Closed: [],
    };
    if (!allowedTransitions[current.status].includes(status)) {
      throw new Error(`A report cannot transition from ${current.status} to ${status}.`);
    }

    const now = new Date().toISOString();
    const updated: DisasterReport = {
      ...current,
      status,
      ...(status === "Verified" ? { verifiedBy: user.name } : {}),
      ...(status === "Verified"
        ? { verifiedByAgencies: Array.from(new Set([...(current.verifiedByAgencies ?? []), user.agency ?? (user.role === "super_admin" ? "NDRRMC / OCD" : "LGU")])) }
        : {}),
      lastUpdatedAt: now,
      updatesLog: [
        ...current.updatesLog,
        makeLogEntry(`Status changed from ${current.status} to ${status}.`, user.name, ["status"], now),
      ],
    };
    await recordAudit({
      actionType: "Disaster report status changed",
      targetId: disasterId,
      before: current.status,
      after: status,
    });
    persist(disastersRef.current.map((disaster) => disaster.id === disasterId ? updated : disaster));
  }

  async function appendSituationUpdate(disasterId: string, summary: string) {
    if (!user || !canManageDisasters(user)) {
      throw new Error("Only verified coordinating agency personnel or the System Administrator can add situation updates.");
    }
    const note = summary.trim();
    if (!note) throw new Error("Enter a situation update before saving.");
    const current = disastersRef.current.find((disaster) => disaster.id === disasterId);
    if (!current) throw new Error("This disaster report could not be found.");
    if (current.status === "Rejected" || current.status === "Closed") {
      throw new Error("Situation updates are unavailable for rejected or closed reports.");
    }

    const now = new Date().toISOString();
    const updated: DisasterReport = {
      ...current,
      lastUpdatedAt: now,
      updatesLog: [
        ...current.updatesLog,
        makeLogEntry(note, user.name, ["situation update"], now),
      ],
    };
    await recordAudit({
      actionType: "Disaster situation update added",
      targetId: disasterId,
      before: "No current update",
      after: note,
    });
    persist(disastersRef.current.map((disaster) => disaster.id === disasterId ? updated : disaster));
  }

  return (
    <DisasterContext.Provider value={{ disasters, submitDisasterReport, transitionDisaster, appendSituationUpdate }}>
      {children}
    </DisasterContext.Provider>
  );
}

export function useDisasters(): DisasterContextValue {
  const context = useContext(DisasterContext);
  if (!context) throw new Error("useDisasters must be used within DisasterProvider");
  return context;
}
