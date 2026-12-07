import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AGENCY_TYPES, type AgencyType, type AppUser, type FamilyVerificationStatus, type LguVerificationStatus, type StoredEvidenceImage, type UserRole } from "../types";
import { writeLocalStorageJson } from "../lib/localStorage";

export type { UserRole } from "../types";

interface AuthContextValue {
  user: AppUser | null;
  registeredUsers: AppUser[];
  signInPreview: (role: UserRole, agency?: AgencyType) => void;
  signInRegistered: (identifier: string) => { ok: true; user: AppUser } | { ok: false; error: string };
  signInPublic: (name: string, email: string) => { ok: true; user: AppUser } | { ok: false; error: string };
  registerDonor: (input: { name: string; email?: string; walletAddress?: string; displayNamePublic: boolean }) => { ok: true } | { ok: false; error: string };
  registerLgu: (input: { name: string; email?: string; position: string; agency: AgencyType; officeName: string; employeeId: string; employeeIdImage: StoredEvidenceImage; islandGroup: AppUser["islandGroup"]; region: string; province: string; cityMunicipality: string; regionPsgcCode?: string; provincePsgcCode?: string; cityPsgcCode?: string }) => { ok: true } | { ok: false; error: string };
  registerFamilyAccount: (input: { name: string; email?: string; familyId: string; islandGroup: AppUser["islandGroup"]; region: string; province: string; cityMunicipality: string; barangay: string; regionPsgcCode?: string; provincePsgcCode?: string; cityPsgcCode?: string; barangayPsgcCode?: string }) => { ok: true } | { ok: false; error: string };
  setDisplayNamePublic: (displayNamePublic: boolean) => void;
  approveLgu: (userId: string) => { ok: true } | { ok: false; error: string };
  rejectLgu: (userId: string) => void;
  updateFamilyAccountVerification: (familyId: string, status: FamilyVerificationStatus) => void;
  signOut: () => void;
}

const SESSION_KEY = "transparelief.auth-user";
const USERS_KEY = "transparelief.registered-users";
export const AUTHORIZED_LGU_CAP = 10;

const AuthContext = createContext<AuthContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeUser(value: unknown): AppUser | null {
  if (!isRecord(value) || typeof value.name !== "string") return null;
  const legacyRole = value.role === "admin" ? "super_admin" : value.role;
  if (!["donor", "family", "lgu", "super_admin", "public"].includes(String(legacyRole))) return null;
  const role = legacyRole as UserRole;
  const id = typeof value.id === "string" ? value.id : `legacy-${role}-${value.name}`;
  const verificationStatus = value.verificationStatus;
  const agency = typeof value.agency === "string" && AGENCY_TYPES.includes(value.agency as AgencyType)
    ? value.agency as AgencyType
    : role === "lgu" ? "LGU" : role === "super_admin" ? "NDRRMC / OCD" : undefined;

  return {
    id,
    role,
    name: value.name,
    ...(typeof value.email === "string" ? { email: value.email } : {}),
    ...(typeof value.createdAt === "string" ? { createdAt: value.createdAt } : {}),
    ...(typeof value.lastActiveAt === "string" ? { lastActiveAt: value.lastActiveAt } : {}),
    ...(typeof value.walletAddress === "string" ? { walletAddress: value.walletAddress } : {}),
    ...(typeof value.displayNamePublic === "boolean" ? { displayNamePublic: value.displayNamePublic } : role === "donor" ? { displayNamePublic: true } : {}),
    ...(role === "lgu"
      ? { verificationStatus: verificationStatus === "verified" || verificationStatus === "rejected" ? verificationStatus : "pending_verification" }
      : role === "family"
        ? { verificationStatus: verificationStatus === "verified" || verificationStatus === "rejected" ? verificationStatus : "unverified" }
        : role === "public"
          ? { verificationStatus: "verified" }
          : {}),
    ...(typeof value.position === "string" ? { position: value.position } : {}),
    ...(agency ? { agency } : {}),
    ...(typeof value.officeName === "string" ? { officeName: value.officeName } : {}),
    ...(typeof value.employeeId === "string" ? { employeeId: value.employeeId } : {}),
    ...(isRecord(value.employeeIdImage) && typeof value.employeeIdImage.fileName === "string" && typeof value.employeeIdImage.dataUrl === "string"
      ? { employeeIdImage: value.employeeIdImage as unknown as StoredEvidenceImage }
      : {}),
    ...(typeof value.familyId === "string" ? { familyId: value.familyId } : {}),
    ...(typeof value.islandGroup === "string" && ["Luzon", "Visayas", "Mindanao"].includes(value.islandGroup)
      ? { islandGroup: value.islandGroup as AppUser["islandGroup"] }
      : {}),
    ...(typeof value.region === "string" ? { region: value.region } : {}),
    ...(typeof value.province === "string" ? { province: value.province } : {}),
    ...(typeof value.cityMunicipality === "string" ? { cityMunicipality: value.cityMunicipality } : {}),
    ...(typeof value.barangay === "string" ? { barangay: value.barangay } : {}),
  };
}

function readRegisteredUsers(): AppUser[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(USERS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.map(normalizeUser).filter((user): user is AppUser => user !== null) : [];
  } catch {
    return [];
  }
}

function previewUser(role: UserRole, agency: AgencyType = "LGU"): AppUser {
  if (role === "super_admin") return { id: "demo-super-admin", role, name: "System Administrator Preview", agency: "NDRRMC / OCD" };
  if (role === "lgu") {
    const agencyIdentity = agency === "CDRRMO" ? "cdrrmo" : agency === "DSWD" ? "dswd" : "lgu";
    return {
      id: `demo-${agencyIdentity}`,
      role,
      name: `Authorized Agencies Preview`,
      position: `${agency} Field Officer`,
      agency,
      officeName: `${agency} Participating Office`,
      verificationStatus: "verified",
    };
  }
  if (role === "family") return { id: "demo-family", role, name: "Registered Household Preview", familyId: "FAM-0422", verificationStatus: "verified" };
  if (role === "public") return { id: "demo-public", role, name: "Public User Preview", email: "public.preview@transparelief.local", verificationStatus: "verified" };
  return { id: "demo-donor", role, name: "Community Donor Preview", displayNamePublic: true };
}

function readCurrentUser(users: AppUser[]): AppUser | null {
  if (typeof window === "undefined") return null;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? "null");
    if (typeof stored === "string") {
      if (stored.startsWith("demo-")) {
        const savedPreview = users.find((candidate) => candidate.id === stored);
        if (savedPreview) return savedPreview;
        const role: UserRole = stored === "demo-super-admin" ? "super_admin"
          : ["demo-verified-lgu", "demo-lgu", "demo-cdrrmo", "demo-dswd"].includes(stored) ? "lgu"
            : stored === "demo-family" ? "family" : stored === "demo-public" ? "public" : "donor";
        const agency: AgencyType = stored === "demo-cdrrmo" ? "CDRRMO" : stored === "demo-dswd" ? "DSWD" : "LGU";
        return previewUser(role, agency);
      }
      return users.find((user) => user.id === stored) ?? null;
    }
    const legacyUser = normalizeUser(stored);
    return legacyUser ? users.find((user) => user.id === legacyUser.id) ?? legacyUser : null;
  } catch {
    return null;
  }
}

function makeUserId(role: UserRole): string {
  return `${role}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [registeredUsers, setRegisteredUsers] = useState<AppUser[]>(readRegisteredUsers);
  const [user, setUser] = useState<AppUser | null>(() => readCurrentUser(readRegisteredUsers()));

  useEffect(() => {
    if (user) writeLocalStorageJson(SESSION_KEY, user.id);
    else window.localStorage.removeItem(SESSION_KEY);
  }, [user]);

  function commitUsers(nextUsers: AppUser[]) {
    writeLocalStorageJson(USERS_KEY, nextUsers);
    setRegisteredUsers(nextUsers);
  }

  function signInPreview(role: UserRole, agency?: AgencyType) {
    setUser(previewUser(role, agency));
  }

  function signInPublic(name: string, email: string) {
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedName) return { ok: false as const, error: "Enter your full name." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return { ok: false as const, error: "Enter a valid email address." };
    }

    const existingAccount = registeredUsers.find((candidate) => candidate.email?.trim().toLowerCase() === normalizedEmail);
    if (existingAccount && existingAccount.role !== "public") {
      return { ok: false as const, error: "That email belongs to another local account. Use a different email address." };
    }
    if (existingAccount) {
      const returningUser = {
        ...existingAccount,
        name: normalizedName,
        email: normalizedEmail,
        verificationStatus: "verified" as const,
        lastActiveAt: new Date().toISOString(),
      };
      commitUsers(registeredUsers.map((candidate) => candidate.id === existingAccount.id ? returningUser : candidate));
      setUser(returningUser);
      return { ok: true as const, user: returningUser };
    }

    const now = new Date().toISOString();
    const publicUser: AppUser = {
      id: makeUserId("public"),
      role: "public",
      name: normalizedName,
      email: normalizedEmail,
      verificationStatus: "verified",
      createdAt: now,
      lastActiveAt: now,
    };
    addRegisteredUser(publicUser);
    return { ok: true as const, user: publicUser };
  }

  function signInRegistered(identifier: string) {
    const normalizedIdentifier = identifier.trim().toLowerCase();
    const found = registeredUsers.find((candidate) =>
      [candidate.id, candidate.email, candidate.walletAddress, candidate.employeeId, candidate.familyId, candidate.name]
        .some((value) => value?.toLowerCase() === normalizedIdentifier),
    );
    if (!found) return { ok: false as const, error: "No local account matches that email, employee ID, family ID, or name." };
    const activeUser = { ...found, lastActiveAt: new Date().toISOString() };
    commitUsers(registeredUsers.map((candidate) => candidate.id === found.id ? activeUser : candidate));
    setUser(activeUser);
    return { ok: true as const, user: activeUser };
  }

  function addRegisteredUser(newUser: AppUser) {
    const nextUsers = [...registeredUsers, newUser];
    commitUsers(nextUsers);
    setUser(newUser);
  }

  function registerDonor(input: { name: string; email?: string; walletAddress?: string; displayNamePublic: boolean }) {
    const name = input.name.trim();
    if (!name) return { ok: false as const, error: "Enter a display name." };
    if (input.email && registeredUsers.some((candidate) => candidate.email?.toLowerCase() === input.email?.trim().toLowerCase())) {
      return { ok: false as const, error: "An account with that email already exists." };
    }
    addRegisteredUser({
      id: makeUserId("donor"),
      role: "donor",
      name,
      email: input.email?.trim() || undefined,
      walletAddress: input.walletAddress?.trim() || undefined,
      displayNamePublic: input.displayNamePublic,
    });
    return { ok: true as const };
  }

  function registerLgu(input: { name: string; email?: string; position: string; agency: AgencyType; officeName: string; employeeId: string; employeeIdImage: StoredEvidenceImage; islandGroup: AppUser["islandGroup"]; region: string; province: string; cityMunicipality: string; regionPsgcCode?: string; provincePsgcCode?: string; cityPsgcCode?: string }) {
    const employeeId = input.employeeId.trim();
    if (!input.name.trim() || !input.position.trim() || !input.officeName.trim() || !AGENCY_TYPES.includes(input.agency) || !employeeId || !input.employeeIdImage.dataUrl
      || !input.islandGroup || !input.region.trim() || !input.province.trim() || !input.cityMunicipality.trim()) {
      return { ok: false as const, error: "Complete the agency personnel details, Philippine location, and employee ID image." };
    }
    if (registeredUsers.some((candidate) => candidate.employeeId?.toLowerCase() === employeeId.toLowerCase())) {
      return { ok: false as const, error: "That employee ID already has a local application." };
    }
    addRegisteredUser({
      id: makeUserId("lgu"),
      role: "lgu",
      name: input.name.trim(),
      email: input.email?.trim() || undefined,
      position: input.position.trim(),
      agency: input.agency,
      officeName: input.officeName.trim(),
      islandGroup: input.islandGroup,
      region: input.region.trim(),
      province: input.province.trim(),
      cityMunicipality: input.cityMunicipality.trim(),
      regionPsgcCode: input.regionPsgcCode,
      provincePsgcCode: input.provincePsgcCode,
      cityPsgcCode: input.cityPsgcCode,
      employeeId,
      employeeIdImage: input.employeeIdImage,
      verificationStatus: "pending_verification",
    });
    return { ok: true as const };
  }

  function registerFamilyAccount(input: { name: string; email?: string; familyId: string; islandGroup: AppUser["islandGroup"]; region: string; province: string; cityMunicipality: string; barangay: string; regionPsgcCode?: string; provincePsgcCode?: string; cityPsgcCode?: string; barangayPsgcCode?: string }) {
    if (!input.name.trim() || !input.familyId.trim() || !input.islandGroup
      || !input.region.trim() || !input.province.trim() || !input.cityMunicipality.trim() || !input.barangay.trim()) {
      return { ok: false as const, error: "A household head name, family ID, and complete Philippine location are required." };
    }
    addRegisteredUser({
      id: makeUserId("family"),
      role: "family",
      name: input.name.trim(),
      email: input.email?.trim() || undefined,
      familyId: input.familyId.trim().toUpperCase(),
      islandGroup: input.islandGroup,
      region: input.region.trim(),
      province: input.province.trim(),
      cityMunicipality: input.cityMunicipality.trim(),
      barangay: input.barangay.trim(),
      regionPsgcCode: input.regionPsgcCode,
      provincePsgcCode: input.provincePsgcCode,
      cityPsgcCode: input.cityPsgcCode,
      barangayPsgcCode: input.barangayPsgcCode,
      verificationStatus: "unverified",
    });
    return { ok: true as const };
  }

  function setDisplayNamePublic(displayNamePublic: boolean) {
    if (!user || user.role !== "donor") return;
    const updatedUser = { ...user, displayNamePublic };
    const hasAccount = registeredUsers.some((candidate) => candidate.id === user.id);
    const nextUsers = hasAccount
      ? registeredUsers.map((candidate) => candidate.id === user.id ? updatedUser : candidate)
      : [...registeredUsers, updatedUser];
    commitUsers(nextUsers);
    setUser(updatedUser);
  }

  function approveLgu(userId: string) {
    if (user?.role !== "super_admin") return { ok: false as const, error: "Only the System Administrator can approve agency personnel." };
    const applicant = registeredUsers.find((candidate) => candidate.id === userId);
    if (!applicant || applicant.role !== "lgu" || applicant.verificationStatus !== "pending_verification") {
      return { ok: false as const, error: "This LGU application is no longer pending." };
    }
    const activeCount = registeredUsers.filter((candidate) => candidate.role === "lgu" && candidate.verificationStatus === "verified").length;
    if (activeCount >= AUTHORIZED_LGU_CAP) return { ok: false as const, error: "The authorized agency personnel cap has been reached." };
    commitUsers(registeredUsers.map((candidate) => candidate.id === userId ? { ...candidate, verificationStatus: "verified" as LguVerificationStatus } : candidate));
    return { ok: true as const };
  }

  function rejectLgu(userId: string) {
    if (user?.role !== "super_admin") return;
    commitUsers(registeredUsers.map((candidate) =>
      candidate.id === userId && candidate.role === "lgu" && candidate.verificationStatus === "pending_verification"
        ? { ...candidate, verificationStatus: "rejected" as LguVerificationStatus }
        : candidate,
    ));
  }

  function updateFamilyAccountVerification(familyId: string, status: FamilyVerificationStatus) {
    if (
      user?.role !== "super_admin"
      && !(user?.role === "lgu" && user.verificationStatus === "verified")
    ) return;
    const nextUsers = registeredUsers.map((candidate) =>
      candidate.role === "family" && candidate.familyId === familyId
        ? { ...candidate, verificationStatus: status }
        : candidate,
    );
    commitUsers(nextUsers);
  }

  function signOut() {
    setUser(null);
    navigate("/", { replace: true });
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        registeredUsers,
        signInPreview,
        signInRegistered,
        signInPublic,
        registerDonor,
        registerLgu,
        registerFamilyAccount,
        setDisplayNamePublic,
        approveLgu,
        rejectLgu,
        updateFamilyAccountVerification,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
