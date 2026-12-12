import { useState } from "react";
import { BadgeCheck, ClipboardCheck, Inbox, Landmark, LogOut, Map, MessageCircle, PackageCheck, Send, ShieldCheck, UserPlus, Warehouse, Wifi, WifiOff } from "lucide-react";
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
import { useSystemGovernance } from "../context/SystemGovernanceContext";
import { useDonations } from "../context/DonationContext";
import { notifyToast } from "../lib/toast";

type Tab = "approvals" | "registry" | "family" | "budget" | "payout" | "requests" | "assessment" | "allocations" | "messages" | "disasters" | "interagency" | "settings" | "inventory" | "in-kind";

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
  { id: "inventory", label: "Evacuation & Inventory", icon: Warehouse },
  { id: "in-kind", label: "In-Kind Goods Intake", icon: PackageCheck },
];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("registry");
  const { user, signOut } = useAuth();
  const { isOnline, simulatedOffline, offlineQueue, setSimulatedOffline, syncOfflineQueue } = useSystemGovernance();

  if (!user) {
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  }
  if (user.role === "public") return <Navigate to="/" replace />;
  if (user.role !== "lgu" && user.role !== "super_admin") {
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
    ? ["disasters", "messages", "interagency", "in-kind"]
      : user.agency === "DSWD"
      ? ["approvals", "allocations", "messages", "interagency", "in-kind"]
        : user.agency === "PDRRMO / MDRRMO"
        ? ["disasters", "messages", "interagency", "in-kind"]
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
        Workspace for Government, CDRRMO, and DSWD personnel to verify disaster reports, assess household needs, and coordinate relief delivery.
      </p>
      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-khaki-600">
        Signed in as <strong className="text-ink-950">{user.name}</strong> ({user.agency === "LGU" ? "Government" : user.agency ?? "Government"} · {user.officeName ?? "verified personnel"}). Records currently persist in this browser profile.
      </p>
      <section aria-label="Offline field sync queue" className={`mt-4 flex flex-wrap items-center gap-3 rounded-xl border p-3 ${simulatedOffline || !isOnline ? "border-amber-300 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${simulatedOffline || !isOnline ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
          {simulatedOffline || !isOnline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
          {simulatedOffline || !isOnline ? "Offline Field Sync Queue" : "Field sync online"}
        </span>
        <span className="text-xs font-medium text-slate-800">{offlineQueue.length} queued offline</span>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
          <input type="checkbox" checked={simulatedOffline} onChange={(event) => setSimulatedOffline(event.target.checked)} />
          Simulate Offline Mode
        </label>
        <button
          type="button"
          disabled={!offlineQueue.length || !isOnline}
          onClick={() => {
            void syncOfflineQueue().then((count) => {
              notifyToast(`${count} queued field record${count === 1 ? "" : "s"} synced to the local registry.`);
            }).catch((error: unknown) => notifyToast(error instanceof Error ? error.message : "The field queue could not be synced.", "error"));
          }}
          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Batch Sync Now
        </button>
      </section>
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
          {activeTab === "inventory" && <FieldOperationsPanel />}
          {activeTab === "in-kind" && <InKindPledgeQueue />}
        </div>
      </div>
    </div>
  );
}

function InKindPledgeQueue() {
  const { user } = useAuth();
  const { inKindPledges, markInKindPledgeReceived } = useDonations();
  const { recordAudit } = useSystemGovernance();
  const pendingPledges = inKindPledges.filter((pledge) => pledge.status === "pledged");
  const receivedPledges = inKindPledges.filter((pledge) => pledge.status === "received_verified");

  async function verifyReceipt(pledgeId: string) {
    const pledge = inKindPledges.find((item) => item.id === pledgeId);
    if (!pledge) {
      notifyToast("The in-kind pledge could not be found.", "error");
      return;
    }
    const receiver = user?.name ?? "LGU Receiving Officer";
    try {
      await recordAudit({
        actionType: "In-kind goods received & verified",
        targetId: pledge.id,
        before: "Pledged · Awaiting Drop-Off",
        after: `Received & verified for ${pledge.disasterId}; goods logged to in-kind inventory by ${receiver}.`,
        actor: receiver,
        agency: user?.agency ?? "LGU",
      });
      markInKindPledgeReceived(pledge.id, receiver);
      notifyToast(`${pledge.id} marked Received & Verified and added to the goods inventory intake log.`);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The in-kind receipt could not be verified.", "error");
    }
  }

  function SignaturePreview({ signature }: { signature: string }) {
    return signature.startsWith("data:image/")
      ? <img src={signature} alt="Donor's saved digital signature" className="mt-1 max-h-20 max-w-xs rounded border border-slate-300 bg-white p-1" />
      : <p className="mt-1 inline-block rounded border border-slate-300 bg-white px-3 py-2 font-serif text-lg italic text-slate-900">{signature}</p>;
  }

  return (
    <div className="space-y-7">
      <div>
        <h2 className="font-display text-lg font-bold text-ink-950">Incoming In-Kind Relief Pledges</h2>
        <p className="mt-1 text-xs leading-relaxed text-khaki-700">Review donor identity, goods, signature, and delivery destination. Verify only after the physical goods have been inspected and received.</p>
      </div>
      {pendingPledges.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-700">No pledges are currently awaiting physical receipt.</p>}
      {pendingPledges.map((pledge) => (
        <article key={pledge.id} className="rounded-xl border-2 border-amber-700 bg-amber-50 p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="rounded-full border border-amber-800 bg-white px-2.5 py-1 text-[10px] font-bold text-amber-950">Pledged · Awaiting Drop-Off</span>
              <h3 className="mt-2 text-sm font-bold text-slate-950">{pledge.id} · {pledge.disasterId} — {pledge.disasterTitle}</h3>
              <p className="mt-1 text-xs text-slate-700">Pledged {new Date(pledge.timestamp).toLocaleString("en-PH")} · Donor origin: {pledge.donorOriginCity}</p>
            </div>
          </div>
          <div className="mt-3 grid gap-3 text-xs text-slate-800 sm:grid-cols-2">
            <div className="rounded-lg border border-amber-200 bg-white p-3 sm:col-span-2">
              <p className="font-bold text-slate-950">Goods description</p>
              <p className="mt-1 whitespace-pre-wrap">{pledge.itemsDescription}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-white p-3">
              <p className="font-bold text-slate-950">Donor identity &amp; contact</p>
              <p className="mt-1">{pledge.donorIdentityName}</p>
              <p>{pledge.donorMobile} · {pledge.donorEmail}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-white p-3">
              <p className="font-bold text-slate-950">Delivery &amp; destination</p>
              <p className="mt-1">{pledge.deliveryMethod === "drop_off" ? "Drop-Off at Designated LGU / Evacuation Hub" : "Direct Delivery / Courier Dispatch"}</p>
              <p>{pledge.hubName ?? pledge.courierDetails}</p>
              <p>{pledge.hubAddress ?? pledge.destination}</p>
              {pledge.dropOffDate && <p>Drop-Off: {pledge.dropOffDate} · {pledge.dropOffTimeWindow}</p>}
              {pledge.expectedArrival && <p>Expected: {new Date(pledge.expectedArrival).toLocaleString("en-PH")}</p>}
              {pledge.hubOperatingHours && <p>Hours: {pledge.hubOperatingHours}</p>}
              {pledge.hubReceivingContact && <p>Contact: {pledge.hubReceivingContact}</p>}
            </div>
            <div className="rounded-lg border border-amber-200 bg-white p-3 sm:col-span-2">
              <p className="font-bold text-slate-950">Donor signature · signed {new Date(pledge.signatureAt).toLocaleString("en-PH")}</p>
              <SignaturePreview signature={pledge.signature} />
              <p className="mt-2 text-[10px] text-slate-600">Condition and handling confirmations: both accepted.</p>
            </div>
          </div>
          <button type="button" onClick={() => void verifyReceipt(pledge.id)} className="mt-4 min-h-11 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-900">
            Received &amp; Verified — Add to Goods Inventory
          </button>
        </article>
      ))}

      <section>
        <h3 className="font-display text-base font-bold text-ink-950">Received &amp; Verified Goods Inventory Intake</h3>
        <p className="mt-1 text-xs text-khaki-700">Verified donations are recorded here by campaign and tracking ID with the received goods description.</p>
        {receivedPledges.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-700">No in-kind goods have been verified as received yet.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {receivedPledges.map((pledge) => (
              <article key={pledge.id} className="rounded-lg border border-emerald-700 bg-emerald-50 p-4">
                <span className="rounded-full border border-emerald-800 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-950">Received &amp; Verified</span>
                <h4 className="mt-2 text-sm font-bold text-slate-950">{pledge.id} · {pledge.disasterId} — {pledge.disasterTitle}</h4>
                <p className="mt-1 whitespace-pre-wrap text-xs text-slate-800">{pledge.itemsDescription}</p>
                <p className="mt-2 text-[10px] text-slate-700">Received by {pledge.receivedBy} · {pledge.receivedAt ? new Date(pledge.receivedAt).toLocaleString("en-PH") : ""} · {pledge.hubName ?? pledge.destination}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FieldOperationsPanel() {
  const { inventory, adjustStock, updateCenter } = useSystemGovernance();
  const [headcounts, setHeadcounts] = useState<Record<string, string>>({});

  async function saveHeadcount(centerId: string) {
    const center = inventory.centers.find((item) => item.id === centerId);
    if (!center) return;
    const evacuees = Number(headcounts[centerId] ?? center.evacuees);
    try {
      await updateCenter(centerId, { evacuees });
      notifyToast(`${center.name} headcount updated.`);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The evacuation center could not be updated.", "error");
    }
  }

  async function toggleCenter(centerId: string, open: boolean) {
    try {
      await updateCenter(centerId, { open });
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The evacuation center could not be updated.", "error");
    }
  }

  async function changeStock(itemId: string, delta: number) {
    try {
      await adjustStock(itemId, delta);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Warehouse stock could not be adjusted.", "error");
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <h2 className="font-display text-lg font-bold text-ink-950">Evacuation Center &amp; Warehouse Inventory</h2>
        <p className="mt-1 text-xs leading-relaxed text-khaki-700">Update center availability, verified headcounts, and remaining warehouse stock. Changes are saved in this browser and added to the audit log.</p>
      </div>
      <section>
        <h3 className="text-sm font-bold text-slate-900">Evacuation Centers</h3>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {inventory.centers.map((center) => {
            const percent = center.capacity > 0 ? Math.min(100, Math.round(center.evacuees / center.capacity * 100)) : 0;
            return (
              <article key={center.id} className="rounded-xl border border-stone-300/90 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm !text-slate-950 font-bold">{center.name}</h4>
                    <p className="mt-1 text-sm !text-slate-700 font-medium">Brgy. {center.barangay} · {center.cityMunicipality}, {center.province} · {center.evacuees} / {center.capacity} evacuees</p>
                    <p className="mt-0.5 text-xs !text-slate-600">{center.region} · {center.islandGroup} · Illustrative sample</p>
                  </div>
                  <button type="button" onClick={() => void toggleCenter(center.id, !center.open)} className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${center.open ? "border-emerald-300 bg-emerald-50 !text-emerald-900" : "border-slate-300 bg-slate-100 !text-slate-700"}`}>{center.open ? "Open" : "Closed"}</button>
                </div>
                <div className="mt-3 flex items-end gap-2">
                  <label className="flex-1 text-[10px] font-semibold uppercase tracking-wide !text-slate-800">Current evacuees
                    <input type="number" min="0" max={center.capacity} value={headcounts[center.id] ?? center.evacuees} onChange={(event) => setHeadcounts((current) => ({ ...current, [center.id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm !text-slate-950 font-bold" />
                  </label>
                  <span className="pb-2 text-xs !text-slate-800 font-semibold">/ {center.capacity} max</span>
                  <button type="button" onClick={() => void saveHeadcount(center.id)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs !text-white font-semibold hover:bg-slate-800">Save</button>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${center.name} occupancy`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full ${percent >= 90 ? "bg-red-600" : "bg-emerald-600"}`} style={{ width: `${percent}%` }} /></div>
                <p className="mt-1 text-right text-[10px] !text-slate-800 font-semibold">{percent}% capacity</p>
              </article>
            );
          })}
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-slate-900">Remaining Warehouse Stock</h3>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {inventory.stock.map((item) => (
            <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-300/90 bg-white p-3 shadow-sm">
              <div><p className="text-xs font-semibold !text-slate-950">{item.name}</p><p className="mt-0.5 font-mono text-xs !text-slate-600">{item.quantity.toLocaleString()} {item.unit}{item.region ? ` · ${item.region}` : ""}{item.isIllustrative ? " · Illustrative sample" : ""}</p></div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label={`Reduce ${item.name} by 10`} onClick={() => void changeStock(item.id, -10)} className="rounded-lg border border-slate-300 p-2 !text-slate-800 hover:bg-slate-100">−10</button>
                <button type="button" aria-label={`Add 10 to ${item.name}`} onClick={() => void changeStock(item.id, 10)} className="rounded-lg border border-slate-300 p-2 !text-slate-800 hover:bg-slate-100">+10</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
