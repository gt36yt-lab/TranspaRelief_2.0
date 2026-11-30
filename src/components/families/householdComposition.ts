import type { Family } from "../../types";

export type HouseholdComposition = Pick<
  Family,
  "members" | "householdSize" | "infantsToddlers" | "seniors" | "pwds" | "femaleMenstruatingAge"
>;

export const DEFAULT_HOUSEHOLD_COMPOSITION: HouseholdComposition = {
  members: 4,
  householdSize: 4,
  infantsToddlers: 0,
  seniors: 0,
  pwds: 0,
  femaleMenstruatingAge: 0,
};
