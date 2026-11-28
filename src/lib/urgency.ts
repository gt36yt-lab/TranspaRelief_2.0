import type { UrgencyLevel } from "../types";

export const URGENCY_LEVELS: UrgencyLevel[] = [
  "Very High Priority",
  "High Priority",
  "Moderate Priority",
  "Low Priority",
];

export function normalizeUrgencyValue(value: unknown): UrgencyLevel {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

  if (normalized === "critical" || normalized === "very high" || normalized === "very high priority") {
    return "Very High Priority";
  }
  if (normalized === "high" || normalized === "high priority") return "High Priority";
  if (normalized === "low" || normalized === "low priority") return "Low Priority";
  return "Moderate Priority";
}

export function formatUrgencyLabel(value: unknown): string {
  return normalizeUrgencyValue(value);
}
