import type {
  DisasterReport,
  Family,
  LedgerInflow,
  LedgerSystemAutoAllocationEntry,
  UrgencyLevel,
  WholeSystemAllocation,
} from "../types";

const PRIORITY_WEIGHT: Record<UrgencyLevel, number> = {
  "Very High Priority": 4,
  "High Priority": 3,
  "Moderate Priority": 2,
  "Low Priority": 1,
};

export function getDisasterTrackedFunding(
  disaster: DisasterReport,
  donations: LedgerInflow[],
  families: Family[],
): number {
  const familyFunding = families
    .filter((family) => family.disasterName.trim().toLowerCase() === disaster.title.trim().toLowerCase())
    .reduce((sum, family) => sum + family.amountFundedPhp, 0);
  return familyFunding + getDisasterDonationFunding(disaster, donations);
}

export function getDisasterDonationFunding(disaster: DisasterReport, donations: LedgerInflow[]): number {
  return donations.reduce((sum, donation) => {
    if (donation.disasterId === disaster.id) return sum + donation.phpEquivalent;
    return sum + (donation.wholeSystemAllocation?.allocations
      .filter((allocation) => allocation.disasterId === disaster.id)
      .reduce((allocationSum, allocation) => allocationSum + allocation.amountPhp, 0) ?? 0);
  }, 0);
}

export function getWholeSystemAllocationEntries(donations: LedgerInflow[]): LedgerSystemAutoAllocationEntry[] {
  return donations.flatMap((donation) =>
    donation.wholeSystemAllocation
      ? [{
          id: `${donation.id}:system-auto-allocation`,
          type: "system_auto_allocation" as const,
          txHash: donation.txHash,
          timestamp: donation.timestamp,
          allocation: donation.wholeSystemAllocation,
        }]
      : [],
  );
}

export function calculateWholeSystemAllocation(
  amountPhp: number,
  campaigns: DisasterReport[],
  donations: LedgerInflow[],
  families: Family[],
): WholeSystemAllocation {
  if (!Number.isFinite(amountPhp) || amountPhp <= 0) {
    throw new Error("Whole-system allocation requires a positive PHP contribution.");
  }

  const contributionCents = Math.round(amountPhp * 100);
  let remainingCents = contributionCents;
  const allCandidates = campaigns.map((campaign) => {
    const gap = Math.max(0, campaign.estimatedImpactPhp - getDisasterTrackedFunding(campaign, donations, families));
    return {
      campaign,
      remainingGapCents: Math.floor(gap * 100 + 1e-8),
      priorityWeight: PRIORITY_WEIGHT[campaign.severity],
      allocatedCents: 0,
    };
  }).filter((candidate) => candidate.remainingGapCents > 0);
  const candidates = [...allCandidates];

  while (remainingCents > 0 && candidates.length > 0) {
    const totalWeight = candidates.reduce(
      (sum, candidate) => sum + candidate.remainingGapCents * candidate.priorityWeight,
      0,
    );
    if (totalWeight <= 0) break;

    const proposals = candidates.map((candidate) => ({
      candidate,
      exactCents: remainingCents * candidate.remainingGapCents * candidate.priorityWeight / totalWeight,
    }));
    const saturated = proposals.filter(({ candidate, exactCents }) => exactCents >= candidate.remainingGapCents);
    if (saturated.length > 0) {
      const saturatedSet = new Set(saturated.map(({ candidate }) => candidate));
      for (const { candidate } of saturated) {
        candidate.allocatedCents += candidate.remainingGapCents;
        remainingCents -= candidate.remainingGapCents;
        candidate.remainingGapCents = 0;
      }
      for (let index = candidates.length - 1; index >= 0; index -= 1) {
        if (saturatedSet.has(candidates[index])) candidates.splice(index, 1);
      }
      continue;
    }

    const roundedShares = proposals.map(({ candidate, exactCents }) => {
      const wholeCents = Math.floor(exactCents);
      return { candidate, wholeCents, remainder: exactCents - wholeCents };
    });
    const assignedCents = roundedShares.reduce((sum, share) => sum + share.wholeCents, 0);
    for (const share of roundedShares) {
      share.candidate.allocatedCents += share.wholeCents;
      share.candidate.remainingGapCents -= share.wholeCents;
    }
    remainingCents -= assignedCents;
    roundedShares.sort((first, second) =>
      second.remainder - first.remainder
      || second.candidate.priorityWeight - first.candidate.priorityWeight
      || first.candidate.campaign.id.localeCompare(second.candidate.campaign.id),
    );
    for (const share of roundedShares) {
      if (remainingCents <= 0) break;
      if (share.candidate.remainingGapCents <= 0) continue;
      share.candidate.allocatedCents += 1;
      share.candidate.remainingGapCents -= 1;
      remainingCents -= 1;
    }
    for (let index = candidates.length - 1; index >= 0; index -= 1) {
      if (candidates[index].remainingGapCents <= 0) candidates.splice(index, 1);
    }
  }

  return {
    contributionPhp: contributionCents / 100,
    allocations: campaigns.flatMap((campaign) => {
      const allocatedCents = allCandidates.find((item) => item.campaign.id === campaign.id)?.allocatedCents ?? 0;
      return allocatedCents > 0
        ? [{
            disasterId: campaign.id,
            campaignTitle: campaign.title,
            priority: campaign.severity,
            amountPhp: allocatedCents / 100,
          }]
        : [];
    }).sort((first, second) =>
      PRIORITY_WEIGHT[second.priority] - PRIORITY_WEIGHT[first.priority]
      || second.amountPhp - first.amountPhp
      || first.disasterId.localeCompare(second.disasterId),
    ),
    unallocatedPhp: remainingCents / 100,
  };
}
