import { useMemo } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, CircleDollarSign, PackageCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useDonations } from "../../context/DonationContext";
import { useDisasters } from "../../context/DisasterContext";
import { formatDate, formatPhp } from "../../lib/format";
import { formatPhilippineLocation } from "../../data/philippineLocations";
import type { DonorContributionStatus, DonorContributionUpdate } from "../../types";

const STATUS_COPY: Record<DonorContributionStatus, { label: string; description: string; icon: typeof CircleDollarSign }> = {
  donation_received: {
    label: "1. Donation Confirmed on Ledger",
    description: "The transaction is confirmed; this prototype records its status in this browser.",
    icon: CircleDollarSign,
  },
  allocated_to_verified_household: {
    label: "2. Allocated by a Coordinating Agency",
    description: "LGU, CDRRMO, or DSWD has linked relief support to a verified household.",
    icon: PackageCheck,
  },
  claimed_verified: {
    label: "3. Delivered & Verified by a Household",
    description: "The household confirmed receipt; available proof can be inspected on the public ledger.",
    icon: CheckCircle2,
  },
};

function matchesCurrentDonor(
  update: DonorContributionUpdate,
  user: ReturnType<typeof useAuth>["user"],
  connectedAddress: string | null,
  enteredDonorName: string,
): boolean {
  const names = [user?.name, enteredDonorName].filter(Boolean).map((value) => value?.trim().toLowerCase());
  const emails = [user?.email].filter(Boolean).map((value) => value?.trim().toLowerCase());
  const wallets = [user?.walletAddress, connectedAddress].filter(Boolean).map((value) => value?.toLowerCase());
  if (update.donorUserId && update.donorUserId === user?.id) return true;
  if (update.donorEmail && emails.includes(update.donorEmail.toLowerCase())) return true;
  if (update.donorIdentityName && names.includes(update.donorIdentityName.trim().toLowerCase())) return true;
  if (update.donorName !== "Anonymous Donor" && names.includes(update.donorName.trim().toLowerCase())) return true;
  if (update.donorWalletAddress && wallets.includes(update.donorWalletAddress.toLowerCase())) return true;
  return false;
}

export function DonorContributionUpdates({
  connectedAddress,
  enteredDonorName,
}: {
  connectedAddress: string | null;
  enteredDonorName: string;
}) {
  const { user } = useAuth();
  const { donorUpdates } = useDonations();
  const { disasters } = useDisasters();
  const myUpdates = useMemo(
    () => donorUpdates
      .filter((update) => matchesCurrentDonor(update, user, connectedAddress, enteredDonorName))
      .sort((first, second) => new Date(first.statusAt).getTime() - new Date(second.statusAt).getTime()),
    [connectedAddress, donorUpdates, enteredDonorName, user],
  );
  const contributionGroups = useMemo(() => {
    const groups = new Map<string, DonorContributionUpdate[]>();
    for (const update of myUpdates) {
      const current = groups.get(update.donationId) ?? [];
      current.push(update);
      groups.set(update.donationId, current);
    }
    return Array.from(groups.entries())
      .map(([donationId, updates]) => ({ donationId, updates }))
      .sort((first, second) =>
        new Date(second.updates[second.updates.length - 1].statusAt).getTime()
        - new Date(first.updates[first.updates.length - 1].statusAt).getTime(),
      );
  }, [myUpdates]);

  if (user?.role !== "donor" && !connectedAddress && myUpdates.length === 0) return null;

  return (
    <section className="mt-8 rounded-xl border border-signal-500/30 bg-signal-500/5 p-5">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-signal-700">Donor activity</span>
        <h2 className="mt-1 font-display text-xl font-bold text-ink-950">Your Contribution Updates</h2>
        <p className="mt-1 text-xs text-khaki-700">Milestones for donations matched to your account, name, or connected Stellar wallet.</p>
      </div>
      {contributionGroups.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-paper-300 bg-paper-50 p-4 text-xs text-khaki-600">No matching contributions yet. Your donation and relief milestones will appear here.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {contributionGroups.map(({ donationId, updates }) => (
            <article key={donationId} className="rounded-lg border border-paper-300 bg-paper-50 p-4">
              <div className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="font-semibold text-ink-950">Contribution · {updates[0].txHash.slice(0, 10)}…</span>
                <span className="font-mono font-semibold text-ink-950">{formatPhp(updates[0].amountPhp)}</span>
              </div>
              <ol className="mt-3 space-y-3 border-l border-paper-300 pl-4">
                {updates.map((update) => {
                  const step = STATUS_COPY[update.status];
                  const Icon = step.icon;
                  const campaign = update.disasterId
                    ? disasters.find((disaster) => disaster.id === update.disasterId)
                    : undefined;
                  return (
                    <li key={update.id} className="relative">
                      <Icon className="absolute -left-[23px] top-0.5 h-3.5 w-3.5 rounded-full bg-paper-50 text-verified-600" />
                      <p className="text-xs font-semibold text-ink-950">{step.label}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-khaki-700">
                        {update.reliefPool ? `Needs category: ${update.reliefPool}. ` : ""}
                        {update.familyId ? `Prioritized household ${update.familyId}. ` : ""}
                        {campaign ? `Campaign: ${campaign.title} · ${formatPhilippineLocation(campaign)}. ` : update.disasterId ? `Campaign ${update.disasterId}. ` : ""}
                        {step.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <time className="text-[10px] text-khaki-500">{formatDate(update.statusAt)}</time>
                        {update.status === "claimed_verified" && update.allocationId && (
                          <Link to={`/ledger#claim-${update.allocationId}`} className="text-[10px] font-semibold text-signal-700 underline underline-offset-2">
                            Inspect proof on public ledger
                          </Link>
                        )}
                        {update.disasterId && (
                          <Link to="/ledger" className="text-[10px] font-semibold text-signal-700 underline underline-offset-2">
                            View campaign entry on ledger
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
