import type { NeedsAssessmentRatings, NeedsPriorityLevel, UrgencyLevel } from "../types";

export const NEEDS_PRIORITY_LABELS: Record<NeedsPriorityLevel, UrgencyLevel> = {
  very_high: "Very High Priority",
  high: "High Priority",
  moderate: "Moderate Priority",
  low: "Low Priority",
};

export function calculateWeightedNeedsScore(ratings: NeedsAssessmentRatings): number {
  return Number((
    ratings.propertyDamage * 0.4
    + ratings.basicNeedsUrgency * 0.3
    + ratings.householdVulnerability * 0.2
    + ratings.livelihoodLoss * 0.1
  ).toFixed(2));
}

export function getNeedsPriorityLevel(score: number): NeedsPriorityLevel {
  if (score >= 4) return "very_high";
  if (score >= 3) return "high";
  if (score >= 2) return "moderate";
  return "low";
}
