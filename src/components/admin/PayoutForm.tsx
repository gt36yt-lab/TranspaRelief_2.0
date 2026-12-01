import { useState, type FormEvent } from "react";
import { Send, ShieldCheck } from "lucide-react";
import { PAYOUT_SIGNERS, usePayoutApprovals } from "../../context/PayoutApprovalContext";
import { useSystemGovernance } from "../../context/SystemGovernanceContext";
import { useAuth } from "../../context/AuthContext";
import { notifyToast } from "../../lib/toast";

export function PayoutForm() {
  const [vendor, setVendor] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState("");
  const [served, setServed] = useState("");
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const { queueProposal, proposals, approveProposal, requiredApprovalsForAmount } = usePayoutApprovals();
  const { suppliers, hasPermission, treasurySettings } = useSystemGovernance();
  const { user } = useAuth();
  const approvedSuppliers = suppliers.filter((supplier) => supplier.verified && supplier.active);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!vendor || !amount) return;
    try {
      const proposal = await queueProposal({ vendor, purpose, amountPhp: Number(amount), barangays: served.split(",").map((name) => name.trim()).filter(Boolean) });
      setConfirmation(`Proposal ${proposal.id} queued for ${vendor}. It needs ${requiredApprovalsForAmount(proposal.amountPhp)} of ${PAYOUT_SIGNERS.length} approvals before a production contract call can broadcast.`);
      setVendor("");
      setPurpose("");
      setAmount("");
      setServed("");
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The payout proposal could not be queued.", "error");
    }
  }

  async function handleApproval(proposalId: string, signer: string) {
    try {
      await approveProposal(proposalId, signer);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Payout approval could not be recorded.", "error");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-ink-950">
          Vendor Payout Executer
        </h3>
        <p className="mt-1 text-xs text-khaki-700">
          Initiates a multi-signature disbursement from the configured relief
          treasury wallet to a supplier serving the reported response area. Nothing broadcasts until the required
          signers approve.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium text-ink-950">
          Vendor / supplier
          <select
            value={vendor}
            onChange={(event) => setVendor(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
            required
          >
            <option value="">Select an active whitelisted supplier</option>
            {approvedSuppliers.map((supplier) => <option key={supplier.id} value={supplier.name}>{supplier.name} · {supplier.category}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-950">
          Payout amount (₱)
          <input
            type="text"
            inputMode="decimal"
            placeholder="e.g. 720000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm font-mono focus:border-signal-500"
            required
          />
        </label>
      </div>
      {approvedSuppliers.length === 0 && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">No active suppliers are whitelisted yet. A System Administrator must verify and activate a supplier before payout can be proposed.</p>}

      <label className="block text-xs font-medium text-ink-950">
        Purpose
        <input
          type="text"
          placeholder="e.g. 1,500 CGI roofing sheets for shelter repair"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
        />
      </label>

      <label className="block text-xs font-medium text-ink-950">
        Barangays / response locations served <span className="font-normal text-khaki-600">(comma-separated)</span>
        <input value={served} onChange={(event) => setServed(event.target.value)} placeholder="Barangays, city or municipality, province, region" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
      </label>

      <div className="rounded-xl border border-paper-300 bg-paper-100 p-4">
        <span className="font-mono text-[10px] uppercase tracking-widest text-khaki-600">
          Required treasury signers
        </span>
        <ul className="mt-2 space-y-1 text-xs text-ink-950">
          {PAYOUT_SIGNERS.map((s) => (
            <li key={s}>· {s}</li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-verified-500/30 bg-verified-500/5 p-4">
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-verified-700"><ShieldCheck className="h-3.5 w-3.5" /> Multisig approval queue · {requiredApprovalsForAmount(Number(amount) || 0)}-of-{PAYOUT_SIGNERS.length} for this amount</div>
        <p className="mt-2 text-xs leading-relaxed text-khaki-700">Payouts at or above ₱{treasurySettings.highValueThresholdPhp.toLocaleString()} require {treasurySettings.requiredSigners}-of-{treasurySettings.totalSigners} signers. This browser prototype records approvals locally; a deployed Soroban contract should enforce the same threshold on-chain.</p>
        <div className="mt-3 space-y-2">
          {proposals.slice(0, 4).map((proposal) => {
            const required = requiredApprovalsForAmount(proposal.amountPhp);
            const isApproved = proposal.approvals.length >= required;
            return <div key={proposal.id} className="rounded-lg border border-paper-300 bg-paper-50 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-mono font-semibold text-ink-950">{proposal.id} · {proposal.vendor}</span><span className={isApproved ? "font-semibold text-verified-700" : "text-alert-700"}>{proposal.approvals.length}/{required} approvals{isApproved ? " · ready" : ""}</span></div><div className="mt-2 flex flex-wrap gap-1.5">{PAYOUT_SIGNERS.map((signer) => <button key={signer} type="button" disabled={proposal.approvals.includes(signer) || isApproved || !hasPermission(user, "Authorize Treasury Payouts")} onClick={() => void handleApproval(proposal.id, signer)} className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${proposal.approvals.includes(signer) ? "border-verified-500 bg-verified-500/10 text-verified-700" : "border-paper-300 text-khaki-700 hover:border-verified-500"}`}>{proposal.approvals.includes(signer) ? "✓ " : "Approve · "}{signer}</button>)}</div></div>;
          })}
          {proposals.length === 0 && <p className="text-xs text-khaki-600">No payout proposals queued.</p>}
        </div>
      </div>

      <button
        type="submit"
        disabled={!vendor || approvedSuppliers.length === 0}
        className="inline-flex items-center gap-2 rounded-full bg-signal-500 px-5 py-2.5 text-sm font-semibold text-ink-1000 hover:bg-signal-400"
      >
        <Send className="h-4 w-4" /> Queue payout for signing
      </button>

      {confirmation && (
        <div className="rounded-lg border border-signal-500/30 bg-signal-500/8 px-4 py-3 text-xs text-signal-700">
          {confirmation}
        </div>
      )}
    </form>
  );
}
