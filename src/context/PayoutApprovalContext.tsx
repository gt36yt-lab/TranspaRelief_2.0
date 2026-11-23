import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export const PAYOUT_SIGNERS = ["City Mayor", "City Treasurer", "MDRRMO Officer"] as const;
export const PAYOUT_THRESHOLD = 2;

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
  queueProposal: (proposal: Omit<PayoutProposal, "id" | "approvals" | "createdAt" | "status">) => PayoutProposal;
  approveProposal: (id: string, signer: string) => void;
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
  const [proposals, setProposals] = useState<PayoutProposal[]>(readProposals);
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(proposals));
  }, [proposals]);

  function queueProposal(input: Omit<PayoutProposal, "id" | "approvals" | "createdAt" | "status">) {
    const proposal: PayoutProposal = {
      ...input,
      id: `PAYOUT-${Date.now().toString(36).toUpperCase()}`,
      approvals: [],
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    setProposals((current) => [proposal, ...current]);
    return proposal;
  }

  function approveProposal(id: string, signer: string) {
    setProposals((current) => current.map((proposal) => {
      if (proposal.id !== id || proposal.approvals.includes(signer)) return proposal;
      const approvals = [...proposal.approvals, signer];
      return { ...proposal, approvals, status: approvals.length >= PAYOUT_THRESHOLD ? "approved" : "pending" };
    }));
  }

  return <PayoutApprovalContext.Provider value={{ proposals, queueProposal, approveProposal }}>{children}</PayoutApprovalContext.Provider>;
}

export function usePayoutApprovals(): PayoutApprovalContextValue {
  const context = useContext(PayoutApprovalContext);
  if (!context) throw new Error("usePayoutApprovals must be used within PayoutApprovalProvider");
  return context;
}
