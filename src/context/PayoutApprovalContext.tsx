import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { useSystemGovernance } from "./SystemGovernanceContext";

export const PAYOUT_SIGNERS = ["City Mayor", "City Treasurer", "MDRRMO Officer"] as const;

export interface PayoutProposal {
  id: string;
  vendor: string;
  purpose: string;
  amountPhp: number;
  barangays: string[];
  approvals: string[];
  createdAt: string;
  status: "pending" | "approved";
}

interface PayoutApprovalContextValue {
  proposals: PayoutProposal[];
  queueProposal: (proposal: Omit<PayoutProposal, "id" | "approvals" | "createdAt" | "status">) => Promise<PayoutProposal>;
  approveProposal: (id: string, signer: string) => Promise<void>;
  requiredApprovalsForAmount: (amountPhp: number) => number;
}

const STORAGE_KEY = "transparelief.payout-proposals";
const PayoutApprovalContext = createContext<PayoutApprovalContextValue | null>(null);

function readProposals(): PayoutProposal[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? (value as PayoutProposal[]) : [];
  } catch {
    return [];
  }
}

export function PayoutApprovalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { suppliers, treasurySettings, hasPermission, recordAudit } = useSystemGovernance();
  const [proposals, setProposals] = useState<PayoutProposal[]>(readProposals);
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(proposals));
  }, [proposals]);

  function requiredApprovalsForAmount(amountPhp: number) {
    return amountPhp >= treasurySettings.highValueThresholdPhp
      ? treasurySettings.requiredSigners
      : 1;
  }

  async function queueProposal(input: Omit<PayoutProposal, "id" | "approvals" | "createdAt" | "status">) {
    const supplier = suppliers.find((item) => item.name === input.vendor && item.verified && item.active);
    if (!supplier) throw new Error("Only verified, active whitelisted suppliers can receive a payout proposal.");
    if (!Number.isFinite(input.amountPhp) || input.amountPhp <= 0) throw new Error("Enter a valid positive payout amount.");
    const proposal: PayoutProposal = {
      ...input,
      id: `PAYOUT-${Date.now().toString(36).toUpperCase()}`,
      approvals: [],
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    await recordAudit({
      actionType: "Vendor payout proposal queued",
      targetId: proposal.id,
      before: "Not queued",
      after: `${proposal.vendor} · ₱${proposal.amountPhp.toLocaleString()} · ${requiredApprovalsForAmount(proposal.amountPhp)} required approvals`,
    });
    setProposals((current) => [proposal, ...current]);
    return proposal;
  }

  async function approveProposal(id: string, signer: string) {
    if (!hasPermission(user, "Authorize Treasury Payouts")) {
      throw new Error("Your RBAC role is not permitted to authorize treasury payouts.");
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || proposal.approvals.includes(signer)) return;
    if (!PAYOUT_SIGNERS.some((allowedSigner) => allowedSigner === signer)) throw new Error("Unknown treasury signer.");
    const supplier = suppliers.find((item) => item.name === proposal.vendor && item.verified && item.active);
    if (!supplier) throw new Error("This supplier is no longer active on the verified payout whitelist.");
    const required = requiredApprovalsForAmount(proposal.amountPhp);
    if (proposal.approvals.length >= required) return;
    const approvals = [...proposal.approvals, signer];
    const status = approvals.length >= required ? "approved" as const : "pending" as const;
    await recordAudit({
      actionType: "Treasury payout approval recorded",
      targetId: proposal.id,
      before: `${proposal.approvals.length}/${required} approvals`,
      after: `${approvals.length}/${required} approvals · ${signer}${status === "approved" ? " · ready" : ""}`,
    });
    setProposals((current) => current.map((item) => item.id === id ? { ...item, approvals, status } : item));
  }

  return <PayoutApprovalContext.Provider value={{ proposals, queueProposal, approveProposal, requiredApprovalsForAmount }}>{children}</PayoutApprovalContext.Provider>;
}

export function usePayoutApprovals(): PayoutApprovalContextValue {
  const context = useContext(PayoutApprovalContext);
  if (!context) throw new Error("usePayoutApprovals must be used within PayoutApprovalProvider");
  return context;
}
