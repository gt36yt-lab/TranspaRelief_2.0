import type { Family, UrgencyLevel } from "../types";
import { NEEDS_PRIORITY_LABELS } from "./needsAssessment";
import { normalizeUrgencyValue } from "./urgency";

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  "Very High Priority": 0,
  "High Priority": 1,
  "Moderate Priority": 2,
  "Low Priority": 3,
};

function familyPriority(family: Family): UrgencyLevel {
  return family.latestNeedsAssessment
    ? NEEDS_PRIORITY_LABELS[family.latestNeedsAssessment.priorityLevel]
    : normalizeUrgencyValue(family.urgency);
}

export function sortFamiliesByUrgency(families: Family[]): Family[] {
  return [...families].sort((first, second) => {
    const priorityDifference = URGENCY_RANK[familyPriority(first)] - URGENCY_RANK[familyPriority(second)];
    if (priorityDifference !== 0) return priorityDifference;
    return (second.latestNeedsAssessment?.weightedScore ?? 0)
      - (first.latestNeedsAssessment?.weightedScore ?? 0);
  });
}
