import type { IslandGroup } from "../types";

export interface PhilippineRegion {
  code: string;
  label: string;
  islandGroup: IslandGroup;
}

export const PHILIPPINE_REGIONS: PhilippineRegion[] = [
  { code: "NCR", label: "NCR (National Capital Region)", islandGroup: "Luzon" },
  { code: "CAR", label: "CAR (Cordillera Administrative Region)", islandGroup: "Luzon" },
  { code: "Region I", label: "Region I (Ilocos Region)", islandGroup: "Luzon" },
  { code: "Region II", label: "Region II (Cagayan Valley)", islandGroup: "Luzon" },
  { code: "Region III", label: "Region III (Central Luzon)", islandGroup: "Luzon" },
  { code: "Region IV-A", label: "Region IV-A (CALABARZON)", islandGroup: "Luzon" },
  { code: "MIMAROPA", label: "MIMAROPA Region", islandGroup: "Luzon" },
  { code: "Region V", label: "Region V (Bicol Region)", islandGroup: "Luzon" },
  { code: "Region VI", label: "Region VI (Western Visayas)", islandGroup: "Visayas" },
  { code: "Region VII", label: "Region VII (Central Visayas)", islandGroup: "Visayas" },
  { code: "Region VIII", label: "Region VIII (Eastern Visayas)", islandGroup: "Visayas" },
  { code: "NIR", label: "Negros Island Region (NIR)", islandGroup: "Visayas" },
  { code: "Region IX", label: "Region IX (Zamboanga Peninsula)", islandGroup: "Mindanao" },
  { code: "Region X", label: "Region X (Northern Mindanao)", islandGroup: "Mindanao" },
  { code: "Region XI", label: "Region XI (Davao Region)", islandGroup: "Mindanao" },
  { code: "Region XII", label: "Region XII (SOCCSKSARGEN)", islandGroup: "Mindanao" },
  { code: "Region XIII", label: "Region XIII (Caraga)", islandGroup: "Mindanao" },
  { code: "BARMM", label: "BARMM", islandGroup: "Mindanao" },
];

export const LEGACY_FAMILY_LOCATION = {
  islandGroup: "Mindanao",
  region: "Region XII (SOCCSKSARGEN)",
  province: "Cotabato",
  cityMunicipality: "Kidapawan City",
} as const;

export interface PhilippineAddress {
  islandGroup?: IslandGroup;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  barangay?: string;
}

export function getRegionsForIslandGroup(islandGroup: IslandGroup): PhilippineRegion[] {
  return PHILIPPINE_REGIONS.filter((region) => region.islandGroup === islandGroup);
}

export function getIslandGroupForRegion(region?: string): IslandGroup | undefined {
  const normalized = region ? normalizeRegionLabel(region) : undefined;
  return PHILIPPINE_REGIONS.find((item) => item.label === normalized || item.code === normalized)?.islandGroup;
}

export function normalizeRegionLabel(region?: string): string | undefined {
  const value = region?.trim();
  if (!value) return undefined;
  const exact = PHILIPPINE_REGIONS.find((item) => item.label.toLowerCase() === value.toLowerCase()
    || item.code.toLowerCase() === value.toLowerCase());
  if (exact) return exact.label;
  if (value.toLowerCase().includes("national capital region")) {
    return PHILIPPINE_REGIONS.find((item) => item.code === "NCR")?.label;
  }
  if (value.toLowerCase() === "nir" || value.toLowerCase().includes("negros island region")) {
    return PHILIPPINE_REGIONS.find((item) => item.code === "NIR")?.label;
  }
  const code = value.split(/[·(,]/, 1)[0].trim().toLowerCase();
  return PHILIPPINE_REGIONS.find((item) => item.code.toLowerCase() === code)?.label ?? value;
}

export function formatPhilippineLocation(address: PhilippineAddress): string {
  const parts = [
    address.barangay,
    address.cityMunicipality,
    address.province,
    address.region,
    address.islandGroup,
  ];
  return parts.filter((part): part is string => Boolean(part?.trim())).join(", ");
}
