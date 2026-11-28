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

type Tab = "approvals" | "registry" | "family" | "budget" | "payout" | "requests" | "assessment" | "allocations" | "messages" | "disasters";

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
];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("registry");
  const { user, signOut } = useAuth();

  if (!user || (user.role !== "super_admin" && user.role !== "lgu")) {
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  }

  if (user.role === "lgu" && user.verificationStatus !== "verified") {
    const rejected = user.verificationStatus === "rejected";
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className={`rounded-xl border p-6 ${rejected ? "border-alert-500/40 bg-alert-500/5" : "border-signal-500/40 bg-signal-500/5"}`}>
          <ShieldCheck className={`h-7 w-7 ${rejected ? "text-alert-600" : "text-signal-600"}`} />
          <h1 className="mt-3 font-display text-2xl font-bold text-ink-950">
            {rejected ? "LGU Account Verification Rejected" : "Account Pending Super Admin Verification"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-khaki-700">
            {rejected
              ? "Your application was not approved. Contact the system Super Admin if you believe this is an error."
              : "Your personnel details and employee ID are awaiting review. Admin tools remain unavailable until the Super Admin approves your account."}
          </p>
          <button type="button" onClick={signOut} className="mt-5 text-xs font-semibold text-alert-600 hover:underline">Sign out</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-800 bg-ink-950 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-paper-200">
          <ShieldCheck className="h-3 w-3 text-signal-400" /> Restricted access
        </span>
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
          LGU Management Portal
        </span>
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-ink-950">
        Admin interface
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-khaki-700">
        Signed in as <strong>{user.name}</strong> ({user.role === "lgu" ? "verified LGU personnel" : "Super Admin"}). Registry edits are stored for this browser in this frontend demo.
      </p>
      <button type="button" onClick={signOut} className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-alert-600 hover:underline"><LogOut className="h-3.5 w-3.5" /> Sign out</button>

      <div className="mt-8 grid gap-6 md:grid-cols-[200px_1fr]">
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-ink-950 text-paper-50"
                  : "text-khaki-700 hover:bg-paper-100"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="rounded-xl border border-paper-300 bg-paper-50 p-6">
          {tab === "approvals" && <VerificationApprovalsPanel />}
          {tab === "registry" && <FamilyRegistryEditor />}
          {tab === "family" && <FamilyForm />}
          {tab === "budget" && <BudgetForm />}
          {tab === "payout" && <PayoutForm />}
          {tab === "requests" && <HelpRequestsPanel />}
          {tab === "assessment" && <NeedsAssessmentPanel />}
          {tab === "allocations" && <ReliefAllocationPanel />}
          {tab === "messages" && <FamilyMessagesPanel />}
          {tab === "disasters" && <DisasterManagementPanel />}
        </div>
      </div>
    </div>
  );
}
