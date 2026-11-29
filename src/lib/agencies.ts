import type { AgencyType } from "../types";

const RELIEF_SOURCE_LABELS: Record<AgencyType, string> = {
  LGU: "LGU Calamity Fund",
  CDRRMO: "CDRRMO Emergency Response",
  DSWD: "DSWD Relief Stockpile",
  "PDRRMO / MDRRMO": "Provincial / Municipal DRRMO",
  "NDRRMC / OCD": "National Coordination Allocation",
};

export function getReliefSourceLabel(agency?: AgencyType): string {
  return agency ? RELIEF_SOURCE_LABELS[agency] : "Public Donor Pool";
}
