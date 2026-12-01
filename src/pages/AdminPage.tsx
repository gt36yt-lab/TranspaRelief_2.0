import { useState } from "react";
import { BadgeCheck, ClipboardCheck, Inbox, Landmark, LogOut, Map, MessageCircle, PackageCheck, Send, ShieldCheck, UserPlus } from "lucide-react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { FamilyForm } from "../components/admin/FamilyForm";
import { FamilyRegistryEditor } from "../components/admin/FamilyRegistryEditor";
import { BudgetForm } from "../components/admin/BudgetForm";
import { PayoutForm } from "../components/admin/PayoutForm";
import { HelpRequestsPanel } from "../components/admin/HelpRequestsPanel";
import { VerificationApprovalsPanel } from "../components/admin/VerificationApprovalsPanel";
import { NeedsAssessmentPanel } from "../components/admin/NeedsAssessmentPanel";
import { ReliefAllocationPanel } from "../components/admin/ReliefAllocationPanel";
import { FamilyMessagesPanel } from "../components/admin/FamilyMessagesPanel";
import { DisasterManagementPanel } from "../components/DisasterManagementPanel";
import { InteragencySyncPanel } from "../components/admin/InteragencySyncPanel";
import { NationalDatasetSettings } from "../components/admin/NationalDatasetSettings";

type Tab = "approvals" | "registry" | "family" | "budget" | "payout" | "requests" | "assessment" | "allocations" | "messages" | "disasters" | "interagency" | "settings";

const TABS: { id: Tab; label: string; icon: typeof UserPlus }[] = [
  { id: "approvals", label: "User & Verification Approvals", icon: BadgeCheck },
  { id: "registry", label: "Edit Registry", icon: UserPlus },
  { id: "family", label: "Family Profile", icon: UserPlus },
  { id: "budget", label: "Calamity Budget", icon: Landmark },
  { id: "payout", label: "Vendor Payout", icon: Send },
  { id: "requests", label: "Help Requests", icon: Inbox },
  { id: "assessment", label: "Needs Assessment", icon: ClipboardCheck },
  { id: "allocations", label: "Relief Allocations", icon: PackageCheck },
  { id: "messages", label: "Family Inquiries / Messages", icon: MessageCircle },
  { id: "disasters", label: "Disaster Management", icon: Map },
  { id: "interagency", label: "Interagency Sync", icon: MessageCircle },
  { id: "settings", label: "National Dataset Settings", icon: ShieldCheck },
];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("registry");
  const { user, signOut } = useAuth();

  if (!user) {
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  }
  if (user.role === "public") return <Navigate to="/" replace />;
  if (user.role !== "super_admin" && user.role !== "lgu") {
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  }

  if (user.role === "lgu" && user.verificationStatus !== "verified") {
    const rejected = user.verificationStatus === "rejected";
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className={`rounded-xl border p-6 ${rejected ? "border-alert-500/40 bg-alert-500/5" : "border-signal-500/40 bg-signal-500/5"}`}>
          <ShieldCheck className={`h-7 w-7 ${rejected ? "text-alert-600" : "text-signal-600"}`} />
          <h1 className="mt-3 font-display text-2xl font-bold text-ink-950">
            {rejected ? "Agency Account Verification Rejected" : "Account Pending System Administrator Verification"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-khaki-700">
            {rejected
              ? "Your application was not approved. Contact the System Administrator if you believe this is an error."
              : "Your personnel details and employee ID are awaiting review. Agency coordination tools remain unavailable until the System Administrator approves your account."}
          </p>
          <button type="button" onClick={signOut} className="mt-5 text-xs font-semibold text-alert-600 hover:underline">Sign out</button>
        </div>
      </div>
    );
  }

  const allowedTabIds: Tab[] = user.role === "super_admin"
    ? TABS.map((item) => item.id)
    : user.agency === "CDRRMO"
      ? ["disasters", "messages", "interagency"]
      : user.agency === "DSWD"
        ? ["approvals", "allocations", "messages", "interagency"]
        : user.agency === "PDRRMO / MDRRMO"
          ? ["disasters", "messages", "interagency"]
          : TABS.filter((item) => item.id !== "settings").map((item) => item.id);
  const visibleTabs = TABS.filter((item) => allowedTabIds.includes(item.id));
  const defaultAgencyTab: Tab = user.agency === "CDRRMO" || user.agency === "PDRRMO / MDRRMO"
    ? "disasters"
    : user.agency === "DSWD" ? "approvals" : "registry";
  const activeTab = allowedTabIds.includes(tab) ? tab : defaultAgencyTab;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F172A] bg-[#0F172A] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-white">
          <ShieldCheck className="h-3 w-3 text-signal-400" /> Restricted access
        </span>
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
          Multi-Agency Relief Coordination
        </span>
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-ink-950">Agency Portal</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-khaki-700">
        Workspace for LGU, CDRRMO, and DSWD personnel to verify disaster reports, assess household needs, and coordinate relief delivery.
      </p>
      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-khaki-600">
        Signed in as <strong className="text-ink-950">{user.name}</strong> ({user.role === "lgu" ? `${user.agency ?? "LGU"} · ${user.officeName ?? "verified personnel"}` : "System Administrator · National Interagency Command"}). Records currently persist in this browser profile.
      </p>
      <button type="button" onClick={signOut} className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-alert-600 hover:underline"><LogOut className="h-3.5 w-3.5" /> Sign out</button>

      <div className="mt-8 grid min-w-0 gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:pb-0">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
                activeTab === t.id
                  ? "border border-[#D6CEC0] bg-[#FCF9F2] text-[#0F172A] shadow-sm"
                  : "text-[#4A453E] hover:bg-[#F0EBE0]"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 rounded-xl border border-paper-300 bg-paper-50 p-4 shadow-sm transition-shadow duration-200 hover:shadow-lg sm:p-6">
          {activeTab === "approvals" && <VerificationApprovalsPanel />}
          {activeTab === "registry" && <FamilyRegistryEditor />}
          {activeTab === "family" && <FamilyForm />}
          {activeTab === "budget" && <BudgetForm />}
          {activeTab === "payout" && <PayoutForm />}
          {activeTab === "requests" && <HelpRequestsPanel />}
          {activeTab === "assessment" && <NeedsAssessmentPanel />}
          {activeTab === "allocations" && <ReliefAllocationPanel />}
          {activeTab === "messages" && <FamilyMessagesPanel />}
          {activeTab === "disasters" && <DisasterManagementPanel />}
          {activeTab === "interagency" && <InteragencySyncPanel />}
          {activeTab === "settings" && <NationalDatasetSettings />}
        </div>
      </div>
    </div>
  );
}
