import { useState, type FormEvent } from "react";
import { CheckSquare, Send, ShieldCheck, Square } from "lucide-react";
import { KIDAPAWAN_BARANGAYS } from "../../data/mockData";
import { PAYOUT_SIGNERS, PAYOUT_THRESHOLD, usePayoutApprovals } from "../../context/PayoutApprovalContext";

export function PayoutForm() {
  const [vendor, setVendor] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState("");
  const [served, setServed] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const { queueProposal, proposals, approveProposal } = usePayoutApprovals();

  function toggleBarangay(b: string) {
    setServed((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!vendor || !amount) return;
    const proposal = queueProposal({ vendor, purpose, amountPhp: Number(amount), barangays: served });
    setConfirmation(`Proposal ${proposal.id} queued for ${vendor}. It needs ${PAYOUT_THRESHOLD} of ${PAYOUT_SIGNERS.length} approvals before a production contract call can broadcast.`);
    setVendor("");
    setPurpose("");
    setAmount("");
    setServed([]);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-ink-950">
          Vendor Payout Executer
        </h3>
        <p className="mt-1 text-xs text-khaki-700">
          Initiates a multi-signature disbursement from the LGU treasury
          wallet to a local supplier. Nothing broadcasts until the required
          signers approve.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium text-ink-950">
          Vendor / supplier
          <input
            type="text"
            placeholder="e.g. Kidapawan Rice Traders Coop"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
            required
          />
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

      <div>
        <span className="text-xs font-medium text-ink-950">Barangays served</span>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {KIDAPAWAN_BARANGAYS.map((b) => {
            const active = served.includes(b);
            return (
              <button
                type="button"
                key={b}
                onClick={() => toggleBarangay(b)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-ink-950 bg-ink-950 text-paper-50"
                    : "border-paper-300 text-khaki-700 hover:border-ink-800"
                }`}
              >
                {active ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
                {b}
              </button>
            );
          })}
        </div>
      </div>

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
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-verified-700"><ShieldCheck className="h-3.5 w-3.5" /> Multisig approval queue · {PAYOUT_THRESHOLD}-of-{PAYOUT_SIGNERS.length}</div>
        <p className="mt-2 text-xs leading-relaxed text-khaki-700">Large supplier disbursements remain pending until the required independent city signers approve them. This browser demo records approvals locally; a deployed Soroban contract should enforce the same threshold on-chain.</p>
        <div className="mt-3 space-y-2">
          {proposals.slice(0, 4).map((proposal) => <div key={proposal.id} className="rounded-lg border border-paper-300 bg-paper-50 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-mono font-semibold text-ink-950">{proposal.id} · {proposal.vendor}</span><span className={proposal.status === "approved" ? "font-semibold text-verified-700" : "text-alert-700"}>{proposal.approvals.length}/{PAYOUT_THRESHOLD} approvals{proposal.status === "approved" ? " · ready" : ""}</span></div><div className="mt-2 flex flex-wrap gap-1.5">{PAYOUT_SIGNERS.map((signer) => <button key={signer} type="button" disabled={proposal.approvals.includes(signer) || proposal.status === "approved"} onClick={() => approveProposal(proposal.id, signer)} className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${proposal.approvals.includes(signer) ? "border-verified-500 bg-verified-500/10 text-verified-700" : "border-paper-300 text-khaki-700 hover:border-verified-500"}`}>{proposal.approvals.includes(signer) ? "✓ " : "Approve · "}{signer}</button>)}</div></div>)}
          {proposals.length === 0 && <p className="text-xs text-khaki-600">No payout proposals queued.</p>}
        </div>
      </div>

      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-full bg-signal-500 px-5 py-2.5 text-sm font-semibold text-ink-950 hover:bg-signal-400"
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
