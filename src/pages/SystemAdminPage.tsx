import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  ClipboardList,
  Fingerprint,
  Landmark,
  Search,
  ShieldCheck,
  ShieldX,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import {
  GOVERNANCE_ACTIONS,
  GOVERNANCE_ROLES,
  useSystemGovernance,
  verifyAuditChain,
  type GovernanceAction,
  type GovernanceRole,
  type WhitelistedSupplier,
} from "../context/SystemGovernanceContext";
import { getFamilyReliefAllocation } from "../utils/reliefAllocation";
import { notifyToast } from "../lib/toast";

type Module = "audit" | "rbac" | "treasury" | "integrity" | "accounts";
type AccountCategory = "families" | "agencies" | "public";
type SupplierForm = Omit<WhitelistedSupplier, "id" | "verified" | "active">;

const EMPTY_SUPPLIER: SupplierForm = {
  name: "",
  permitId: "",
  payoutAddress: "",
  category: "Food & Water",
};

function formatAccountDate(value?: string): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function getDuplicateCases(families: ReturnType<typeof useFamilyRegistry>["families"]) {
  const grouped = new Map<string, typeof families>();
  const idCounts = new Map<string, number>();
  for (const family of families) {
    idCounts.set(family.id.toUpperCase(), (idCounts.get(family.id.toUpperCase()) ?? 0) + 1);
    const surname = family.householdHeadName?.trim().split(/\s+/).pop()?.toLowerCase() ?? "";
    if (!surname) continue;
    const key = `${family.barangay.trim().toLowerCase()}|${surname}|${family.members}`;
    grouped.set(key, [...(grouped.get(key) ?? []), family]);
  }

  const cases: { id: string; title: string; detail: string; target: string }[] = [];
  for (const [familyId, count] of idCounts) {
    if (count > 1) cases.push({
      id: `duplicate-id:${familyId}`,
      title: "Duplicate household ID",
      detail: `${familyId} appears ${count} times in the registry.`,
      target: familyId,
    });
  }
  for (const [key, matches] of grouped) {
    if (matches.length < 2) continue;
    const [barangay, surname, memberCount] = key.split("|");
    cases.push({
      id: `household-match:${key}`,
      title: "Potential duplicate registration",
      detail: `${matches.map((family) => family.id).join(", ")} share barangay ${barangay}, surname ${surname}, and family size ${memberCount}.`,
      target: matches.map((family) => family.id).join(", "),
    });
  }
  for (const family of families) {
    const norms = new Map(getFamilyReliefAllocation(family).items.map((item) => [item.id, item.quantity]));
    const excessive = family.needs.filter((request) => {
      const norm = norms.get(request.id);
      return norm !== undefined
        ? request.quantity > norm
        : request.quantity > Math.max(12, family.members * 4);
    });
    if (excessive.length) cases.push({
      id: `large-request:${family.id}`,
      title: "Supply request exceeds priority-tier norms",
      detail: excessive.map((item) => `${item.label}: ${item.quantity} requested (tier norm ${norms.get(item.id) ?? Math.max(12, family.members * 4)})`).join("; "),
      target: family.id,
    });
  }
  return cases;
}

export default function SystemAdminPage() {
  const { user, registeredUsers } = useAuth();
  const { families } = useFamilyRegistry();
  const {
    auditEntries,
    recordAudit,
    permissions,
    setPermission,
    suppliers,
    addSupplier,
    updateSupplier,
    treasurySettings,
    updateTreasurySettings,
    anomalyResolutions,
    resolveAnomaly,
  } = useSystemGovernance();
  const [module, setModule] = useState<Module>("audit");
  const [accountCategory, setAccountCategory] = useState<AccountCategory>("families");
  const [search, setSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("all");
  const [integrity, setIntegrity] = useState<"unchecked" | "valid" | "invalid">("unchecked");
  const [supplierDraft, setSupplierDraft] = useState<SupplierForm>(EMPTY_SUPPLIER);
  const [supplierError, setSupplierError] = useState("");
  const [settingsDraft, setSettingsDraft] = useState(treasurySettings);
  const [treasuryError, setTreasuryError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void recordAudit({
      actionType: "System Admin portal accessed",
      targetId: "System Admin Portal",
      before: "Closed",
      after: "Opened",
    }).catch((error: unknown) => notifyToast(error instanceof Error ? error.message : "Audit entry failed.", "error"));
  }, [recordAudit]);

  const anomalies = useMemo(() => getDuplicateCases(families), [families]);
  const filteredAudit = useMemo(() => [...auditEntries]
    .reverse()
    .filter((entry) => auditFilter === "all" || entry.actionType === auditFilter)
    .filter((entry) => !search || [
      entry.actor, entry.agency, entry.actionType, entry.targetId, entry.before, entry.after,
    ].some((value) => value.toLowerCase().includes(search.toLowerCase()))), [auditEntries, auditFilter, search]);
  const actionTypes = useMemo(() => [...new Set(auditEntries.map((entry) => entry.actionType))].sort(), [auditEntries]);
  const familyRecordsById = useMemo(
    () => new Map(families.map((family) => [family.id.toUpperCase(), family])),
    [families],
  );
  const verifiedFamilyAccounts = useMemo(
    () => registeredUsers
      .filter((account) => account.role === "family" && account.verificationStatus === "verified")
      .sort((first, second) => first.name.localeCompare(second.name)),
    [registeredUsers],
  );
  const verifiedAgencyAccounts = useMemo(
    () => registeredUsers
      .filter((account) => account.role === "lgu" && account.verificationStatus === "verified")
      .sort((first, second) => first.name.localeCompare(second.name)),
    [registeredUsers],
  );
  const publicAccounts = useMemo(
    () => registeredUsers
      .filter((account) => account.role === "public" || account.role === "donor")
      .sort((first, second) => first.name.localeCompare(second.name)),
    [registeredUsers],
  );

  async function handlePermissionChange(role: GovernanceRole, action: GovernanceAction, allowed: boolean) {
    try {
      await setPermission(role, action, allowed);
      setNotice(`${role} · ${action} ${allowed ? "granted" : "revoked"}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not update permission.";
      setNotice(message);
      notifyToast(message, "error");
    }
  }

  async function submitSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSupplierError("");
    if (!/^G[A-Z2-7]{55}$/.test(supplierDraft.payoutAddress.trim())) {
      setSupplierError("Enter a valid Stellar public payout address beginning with G (56 characters).");
      return;
    }
    try {
      await addSupplier(supplierDraft);
      setSupplierDraft(EMPTY_SUPPLIER);
      setNotice("Supplier submitted for verification. It cannot be selected for payouts until whitelisted.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Supplier could not be added.";
      setSupplierError(message);
      notifyToast(message, "error");
    }
  }

  async function saveTreasury(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTreasuryError("");
    try {
      await updateTreasurySettings(settingsDraft);
      setNotice("Treasury wallet and multisignature policy saved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Treasury settings could not be saved.";
      setTreasuryError(message);
      notifyToast(message, "error");
    }
  }

  async function setSupplierState(supplier: WhitelistedSupplier, patch: Partial<Pick<WhitelistedSupplier, "verified" | "active">>) {
    try {
      await updateSupplier(supplier.id, patch);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Supplier status could not be changed.", "error");
    }
  }

  async function reviewAnomaly(id: string, resolution: "cleared" | "field-reverification" | "held") {
    try {
      await resolveAnomaly(id, resolution);
      setNotice(`Integrity case marked ${resolution.replace("-", " ")}.`);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Integrity action could not be recorded.", "error");
    }
  }

  async function checkIntegrity() {
    try {
      const valid = await verifyAuditChain(auditEntries);
      setIntegrity(valid ? "valid" : "invalid");
    } catch (error) {
      setIntegrity("invalid");
      notifyToast(error instanceof Error ? error.message : "Audit chain verification failed.", "error");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <header className="rounded-2xl border border-[#E5DEC9] bg-[#FAF6EE] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#0F172A] text-white"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B83A14]">Restricted governance workspace</p>
              <h1 className="font-display text-2xl font-bold text-[#0F172A] sm:text-3xl">System Admin Portal</h1>
              <p className="mt-1 text-xs text-[#475569]">Signed in as {user?.name} · browser-local prototype controls</p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">System Administrator only</span>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {([
            ["audit", "Tamper-Proof Audit Log", ClipboardList],
            ["rbac", "Agency Permissions (RBAC Matrix)", Users],
            ["treasury", "Verified Local Supplier Whitelist", Landmark],
            ["integrity", "Duplicate Family Anomaly Queue", Search],
            ["accounts", "Existing Accounts", Users],
          ] as const).map(([id, label, Icon]) => (
            <button type="button" key={id} onClick={() => setModule(id)} className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${module === id ? "border-[#B83A14] bg-white text-[#7C2D12] shadow-sm" : "border-[#E5DEC9] bg-white/70 text-[#334155] hover:bg-white"}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
        {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">{notice}</p>}
      </header>

      {module === "audit" && (
        <section className="mt-6 rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A]">Tamper-Proof Audit Log</h2>
              <p className="mt-1 text-xs text-[#475569]">Append-only, SHA-256 hash-chained local audit records. Browser storage is demonstrative and is not a production immutable ledger.</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void checkIntegrity()} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">Verify chain</button>
              <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${integrity === "valid" ? "bg-emerald-100 text-emerald-800" : integrity === "invalid" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}>
                {integrity === "valid" ? "Chain valid" : integrity === "invalid" ? "Integrity check failed" : "Not checked"}
              </span>
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_260px]">
            <label className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search actor, target, or before/after values" className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900" />
            </label>
            <select value={auditFilter} onChange={(event) => setAuditFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900">
              <option value="all">All action types</option>
              {actionTypes.map((action) => <option key={action}>{action}</option>)}
            </select>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[900px] w-full border-collapse text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                <th className="px-2 py-2">Timestamp</th><th className="px-2 py-2">Actor / Agency</th><th className="px-2 py-2">Action Type</th><th className="px-2 py-2">Target ID</th><th className="px-2 py-2">Before → After</th><th className="px-2 py-2">Hash</th>
              </tr></thead>
              <tbody>
                {filteredAudit.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100 align-top text-slate-800">
                    <td className="whitespace-nowrap px-2 py-3">{new Date(entry.timestamp).toLocaleString()}</td>
                    <td className="px-2 py-3">{entry.actor}<span className="block text-[10px] text-slate-500">{entry.agency}</span></td>
                    <td className="px-2 py-3 font-semibold">{entry.actionType}</td>
                    <td className="px-2 py-3 font-mono">{entry.targetId}</td>
                    <td className="max-w-sm px-2 py-3"><span className="text-slate-500">{entry.before}</span><span className="mx-1">→</span>{entry.after}</td>
                    <td className="max-w-40 break-all px-2 py-3 font-mono text-[9px] text-slate-500">{entry.hash}</td>
                  </tr>
                ))}
                {filteredAudit.length === 0 && <tr><td colSpan={6} className="px-2 py-8 text-center text-slate-500">No audit entries match the current filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {module === "rbac" && (
        <section className="mt-6 rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldX className="h-5 w-5 text-[#B83A14]" />
            <div><h2 className="font-display text-xl font-bold text-[#0F172A]">Role-Based Access Control Matrix</h2><p className="mt-1 text-xs text-[#475569]">Permission changes are saved in this browser and written to the audit chain.</p></div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[900px] w-full border-collapse text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500"><th className="px-3 py-3">Governance tier</th>{GOVERNANCE_ACTIONS.map((action) => <th key={action} className="max-w-40 px-3 py-3">{action}</th>)}</tr></thead>
              <tbody>{GOVERNANCE_ROLES.map((role) => (
                <tr key={role} className="border-b border-slate-100">
                  <th scope="row" className="px-3 py-4 font-semibold text-slate-800">{role}</th>
                  {GOVERNANCE_ACTIONS.map((action) => <td key={action} className="px-3 py-4">
                    <label className="inline-flex items-center gap-2 text-[10px] font-medium text-slate-700">
                      <input type="checkbox" checked={permissions[role][action]} onChange={(event) => void handlePermissionChange(role as GovernanceRole, action, event.target.checked)} className="h-4 w-4 accent-[#D94832]" />
                      {permissions[role][action] ? "Allowed" : "Denied"}
                    </label>
                  </td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {module === "treasury" && (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <form onSubmit={saveTreasury} className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Landmark className="h-5 w-5 text-[#B83A14]" /><h2 className="font-display text-xl font-bold text-[#0F172A]">Stellar Treasury Controls</h2></div>
            <p className="mt-1 text-xs text-[#475569]">Configure the treasury display and high-value multisignature policy.</p>
            <label className="mt-4 block text-xs font-semibold text-slate-800">Relief Treasury Wallet
              <input value={settingsDraft.walletAddress} onChange={(event) => setSettingsDraft({ ...settingsDraft, walletAddress: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900" required />
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-800">Large payout threshold (₱)
                <input type="number" min={1} value={settingsDraft.highValueThresholdPhp} onChange={(event) => setSettingsDraft({ ...settingsDraft, highValueThresholdPhp: Number(event.target.value) })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-800">Required signers
                <input type="number" min={1} max={settingsDraft.totalSigners} value={settingsDraft.requiredSigners} onChange={(event) => setSettingsDraft({ ...settingsDraft, requiredSigners: Number(event.target.value) })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-800">Total signers
                <input type="number" value={settingsDraft.totalSigners} readOnly aria-readonly="true" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700" />
              </label>
            </div>
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">Disbursements at or above ₱{settingsDraft.highValueThresholdPhp.toLocaleString()} require {settingsDraft.requiredSigners}-of-{settingsDraft.totalSigners} approvals.</p>
            {treasuryError && <p role="alert" className="mt-3 text-xs text-red-700">{treasuryError}</p>}
            <button type="submit" className="mt-4 rounded-full bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700">Save treasury policy</button>
          </form>

          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-emerald-700" /><h2 className="font-display text-xl font-bold text-[#0F172A]">Verified Local Supplier Whitelist</h2></div>
            <p className="mt-1 text-xs text-[#475569]">Only verified, active suppliers can be selected in Agency Portal payouts.</p>
            <form onSubmit={(event) => void submitSupplier(event)} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-800">Supplier name<input value={supplierDraft.name} onChange={(event) => setSupplierDraft({ ...supplierDraft, name: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900" required /></label>
              <label className="text-xs font-semibold text-slate-800">DTI / Mayor’s Permit ID<input value={supplierDraft.permitId} onChange={(event) => setSupplierDraft({ ...supplierDraft, permitId: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900" required /></label>
              <label className="text-xs font-semibold text-slate-800 sm:col-span-2">Stellar payout address<input value={supplierDraft.payoutAddress} onChange={(event) => setSupplierDraft({ ...supplierDraft, payoutAddress: event.target.value.toUpperCase() })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900" required /></label>
              <label className="text-xs font-semibold text-slate-800">Category<select value={supplierDraft.category} onChange={(event) => setSupplierDraft({ ...supplierDraft, category: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"><option>Food &amp; Water</option><option>Hygiene &amp; Sleep</option><option>Shelter &amp; Repair</option><option>Medical</option><option>Other</option></select></label>
              <button type="submit" className="self-end rounded-full bg-[#D94832] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B83A14]">Add supplier for review</button>
            </form>
            {supplierError && <p role="alert" className="mt-2 text-xs text-red-700">{supplierError}</p>}
            <div className="mt-4 space-y-2">
              {suppliers.map((supplier) => (
                <article key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{supplier.name} <span className="font-normal text-slate-500">· {supplier.category}</span></p>
                    <p className="mt-1 break-all font-mono text-[9px] text-slate-600">{supplier.permitId} · {supplier.payoutAddress}</p>
                    <p className="mt-1 text-[10px] text-slate-600">{supplier.verified ? supplier.active ? "Verified · Whitelisted" : "Verified · Suspended" : "Pending verification"}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!supplier.verified && <button type="button" onClick={() => void setSupplierState(supplier, { verified: true })} className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">Verify</button>}
                    {supplier.verified && <button type="button" onClick={() => void setSupplierState(supplier, { active: !supplier.active })} className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${supplier.active ? "border-red-300 bg-red-50 text-red-800" : "border-emerald-300 bg-emerald-50 text-emerald-800"}`}>{supplier.active ? "Suspend" : "Whitelist"}</button>}
                  </div>
                </article>
              ))}
              {suppliers.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500">No suppliers submitted for verification.</p>}
            </div>
          </section>
        </div>
      )}

      {module === "integrity" && (
        <section className="mt-6 rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2"><Fingerprint className="h-5 w-5 text-[#B83A14]" /><div><h2 className="font-display text-xl font-bold text-[#0F172A]">Duplicate &amp; Anomaly Flagging Queue</h2><p className="mt-1 text-xs text-[#475569]">Scans local household records for repeated barangay/surname/family-size combinations and quantities beyond the calculated priority-tier pack norms.</p></div></div>
          <div className="mt-4 space-y-3">
            {anomalies.map((item) => {
              const status = anomalyResolutions[item.id];
              return <article key={item.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><span className="rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold uppercase text-amber-900">{item.title}</span><p className="mt-2 text-xs font-semibold text-slate-900">Target: {item.target}</p><p className="mt-1 text-xs leading-relaxed text-slate-700">{item.detail}</p></div>
                  {status && <span className="rounded-full bg-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-700">Reviewed · {status.replace("-", " ")}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void reviewAnomaly(item.id, "cleared")} className="rounded-full bg-emerald-700 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-800">Approve &amp; Clear</button>
                  <button type="button" onClick={() => void reviewAnomaly(item.id, "field-reverification")} className="rounded-full border border-amber-400 bg-white px-3 py-1.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100">Flag for Field Re-Verification</button>
                  <button type="button" onClick={() => void reviewAnomaly(item.id, "held")} className="rounded-full border border-red-300 bg-white px-3 py-1.5 text-[10px] font-semibold text-red-800 hover:bg-red-50">Hold Disbursement</button>
                </div>
              </article>;
            })}
            {anomalies.length === 0 && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">No household duplicates or unusually large supply requests detected in the current registry.</p>}
          </div>
        </section>
      )}

      {module === "accounts" && (
        <section className="mt-6 rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-sm">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">Existing Accounts</h2>
            <p className="mt-1 text-xs text-[#475569]">Verified family and agency accounts are listed separately from pending applications. Public accounts are tracked automatically.</p>
            <p className="mt-1 text-xs text-[#475569]">Pending registrations remain in User &amp; Verification Approvals until approved.</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Existing account categories">
            {([
              ["families", "Verified Family Accounts", verifiedFamilyAccounts.length],
              ["agencies", "Verified Agency Personnel", verifiedAgencyAccounts.length],
              ["public", "Public Users", publicAccounts.length],
            ] as const).map(([category, label, count]) => (
              <button
                key={category}
                type="button"
                aria-pressed={accountCategory === category}
                onClick={() => setAccountCategory(category)}
                className={`rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
                  accountCategory === category
                    ? "border-[#B83A14] bg-[#FFF7ED] text-[#7C2D12]"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {label} <span className="ml-1 font-mono">({count})</span>
              </button>
            ))}
          </div>

          {accountCategory === "families" && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {verifiedFamilyAccounts.map((account) => {
                const family = familyRecordsById.get((account.familyId ?? "").toUpperCase());
                const location = [
                  account.barangay ?? family?.barangay,
                  account.cityMunicipality ?? family?.cityMunicipality,
                  account.province ?? family?.province,
                ].filter(Boolean).join(", ");
                return (
                  <article key={account.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-slate-900">{account.familyId ?? "Family ID not provided"}</p>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{family?.householdHeadName ?? account.name}</h3>
                      </div>
                      <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">Verified / Approved</span>
                    </div>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div><dt className="font-semibold text-slate-500">Barangay / City</dt><dd className="mt-0.5 text-slate-800">{location || "Location not provided"}</dd></div>
                      <div><dt className="font-semibold text-slate-500">Assigned Disaster</dt><dd className="mt-0.5 text-slate-800">{family?.disasterName ?? "Not linked"}</dd></div>
                    </dl>
                  </article>
                );
              })}
              {verifiedFamilyAccounts.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-600 md:col-span-2">No verified family accounts yet. Pending households are kept in the approvals queue.</p>}
            </div>
          )}

          {accountCategory === "agencies" && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {verifiedAgencyAccounts.map((account) => {
                const jurisdiction = [account.cityMunicipality, account.province, account.region].filter(Boolean).join(" · ");
                const agency = account.agency === "LGU" ? "Government" : account.agency ?? "Government";
                return (
                  <article key={account.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{account.name}</h3>
                        <p className="mt-1 text-xs text-slate-700">{agency} · {account.officeName ?? "Participating Office"}</p>
                      </div>
                      <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">Verified / Approved</span>
                    </div>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div><dt className="font-semibold text-slate-500">Jurisdiction</dt><dd className="mt-0.5 text-slate-800">{jurisdiction || "Not specified"}</dd></div>
                      <div><dt className="font-semibold text-slate-500">Role</dt><dd className="mt-0.5 text-slate-800">{account.position ?? "Agency Personnel"}</dd></div>
                    </dl>
                  </article>
                );
              })}
              {verifiedAgencyAccounts.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-600 md:col-span-2">No verified agency personnel accounts yet. Pending applications are kept in the approvals queue.</p>}
            </div>
          )}

          {accountCategory === "public" && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {publicAccounts.map((account) => (
                <article key={account.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{account.name}</h3>
                      <p className="mt-1 break-all text-xs text-slate-700">{account.email ?? "Email not provided"}</p>
                    </div>
                    <span className="rounded-full border border-sky-300 bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800">Auto-Tracked Public Account</span>
                  </div>
                  <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div><dt className="font-semibold text-slate-500">Joined</dt><dd className="mt-0.5 text-slate-800">{formatAccountDate(account.createdAt)}</dd></div>
                    <div><dt className="font-semibold text-slate-500">Last Active</dt><dd className="mt-0.5 text-slate-800">{formatAccountDate(account.lastActiveAt)}</dd></div>
                  </dl>
                </article>
              ))}
              {publicAccounts.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-600 md:col-span-2">No public user accounts have been registered.</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
