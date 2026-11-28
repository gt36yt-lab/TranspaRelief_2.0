import {
  getAddressByBarangayCode,
  getAllBarangays,
  getAllMunicipalities,
  getAllProvinces,
  getAllRegions,
  getBarangaysByMunicipality,
  getMunicipalitiesByProvince,
  getProvincesByRegion as getPsgcProvincesByRegion,
} from "@aivangogh/ph-address";
import type {
  PHBarangay,
  PHMunicipality,
  PHProvince,
  PHRegion,
} from "@aivangogh/ph-address";
import { PHILIPPINE_REGIONS, type PhilippineRegion } from "./philippineLocations";
import type { IslandGroup } from "../types";

export interface PsgcBarangayOption {
  code: string;
  name: string;
  cityCode: string;
  provinceCode?: string;
  cityMunicipality: string;
  province: string;
  region: string;
  islandGroup: IslandGroup;
  label: string;
}

export interface PsgcLocationScope {
  islandGroup?: IslandGroup | "all";
  regionCode?: string;
  provinceCode?: string;
  cityCode?: string;
}

export interface GeographicCoordinates {
  latitude: number;
  longitude: number;
}

const REGION_PREFIX_TO_CODE: Record<string, string> = {
  "01": "Region I",
  "02": "Region II",
  "03": "Region III",
  "04": "Region IV-A",
  "05": "Region V",
  "06": "Region VI",
  "07": "Region VII",
  "08": "Region VIII",
  "09": "Region IX",
  "10": "Region X",
  "11": "Region XI",
  "12": "Region XII",
  "13": "NCR",
  "14": "CAR",
  "16": "Region XIII",
  "17": "MIMAROPA",
  "18": "NIR",
  "19": "BARMM",
};

const PSGC_REGIONS = getAllRegions();
const PSGC_PROVINCES = getAllProvinces();
const PSGC_CITIES = getAllMunicipalities();
const PSGC_REGION_BY_APP_CODE = new Map<string, PHRegion>();

for (const region of PSGC_REGIONS) {
  const appCode = REGION_PREFIX_TO_CODE[region.psgcCode.slice(0, 2)];
  if (appCode) PSGC_REGION_BY_APP_CODE.set(appCode, region);
}

const COORDINATES_BY_CITY: Record<string, GeographicCoordinates> = {
  "kidapawan city|cotabato": { latitude: 7.0083, longitude: 125.0894 },
  "legazpi city|albay": { latitude: 13.1391, longitude: 123.7438 },
  "tacloban city|leyte": { latitude: 11.2447, longitude: 125.0038 },
  "tuguegarao city|cagayan": { latitude: 17.6132, longitude: 121.727 },
  "tagbilaran city|bohol": { latitude: 9.6475, longitude: 123.8533 },
  "davao city|davao del sur": { latitude: 7.1907, longitude: 125.4553 },
  "marikina city|metro manila": { latitude: 14.6507, longitude: 121.1029 },
  "quezon city|metro manila": { latitude: 14.6507, longitude: 121.1029 },
  "san fernando|pampanga": { latitude: 15.0283014, longitude: 120.6938038 },
  "cebu city|cebu": { latitude: 10.2934946, longitude: 123.9018183 },
  "midsayap|cotabato": { latitude: 7.1894644, longitude: 124.5328759 },
};

function getIslandGroup(regionPsgcCode: string): IslandGroup {
  const regionCode = REGION_PREFIX_TO_CODE[regionPsgcCode.slice(0, 2)];
  const region = PHILIPPINE_REGIONS.find((item) => item.code === regionCode);
  if (!region) throw new Error(`Unsupported PSGC region code: ${regionPsgcCode}`);
  return region.islandGroup;
}

function getAppRegion(regionPsgcCode: string): PhilippineRegion {
  const appCode = REGION_PREFIX_TO_CODE[regionPsgcCode.slice(0, 2)];
  const region = PHILIPPINE_REGIONS.find((item) => item.code === appCode);
  if (!region) throw new Error(`Unsupported PSGC region code: ${regionPsgcCode}`);
  return region;
}

function getPsgcRegion(regionCode: string): PHRegion | undefined {
  const appRegion = PHILIPPINE_REGIONS.find((region) =>
    region.code === regionCode || region.label === regionCode,
  );
  if (appRegion) return PSGC_REGION_BY_APP_CODE.get(appRegion.code);
  return PSGC_REGIONS.find((region) => region.psgcCode === regionCode);
}

export function getPsgcRegionCode(regionCodeOrLabel: string): string | undefined {
  return getPsgcRegion(regionCodeOrLabel)?.psgcCode;
}

function getRegionCodesForScope(scope: PsgcLocationScope): string[] {
  if (scope.regionCode) {
    const region = getPsgcRegion(scope.regionCode);
    return region ? [region.psgcCode] : [];
  }
  return getRegionsByIslandGroup(scope.islandGroup ?? "all")
    .map((region) => PSGC_REGION_BY_APP_CODE.get(region.code)?.psgcCode)
    .filter((code): code is string => Boolean(code));
}

export function getRegionsByIslandGroup(islandGroup: IslandGroup | "all"): PhilippineRegion[] {
  return islandGroup === "all"
    ? [...PHILIPPINE_REGIONS]
    : PHILIPPINE_REGIONS.filter((region) => region.islandGroup === islandGroup);
}

export function getProvincesByRegion(regionCode: string): readonly PHProvince[] {
  const region = getPsgcRegion(regionCode);
  return region ? getPsgcProvincesByRegion(region.psgcCode) : [];
}

export function getCitiesByProvince(provinceCode: string): readonly PHMunicipality[] {
  return getMunicipalitiesByProvince(provinceCode);
}

export function getProvincesForScope(scope: PsgcLocationScope = {}): readonly PHProvince[] {
  if (scope.provinceCode) return PSGC_PROVINCES.filter((province) => province.psgcCode === scope.provinceCode);
  const regionCodes = new Set(getRegionCodesForScope(scope));
  return PSGC_PROVINCES.filter((province) => regionCodes.has(province.regionCode));
}

export function getCitiesForScope(scope: PsgcLocationScope = {}): readonly PHMunicipality[] {
  if (scope.cityCode) return PSGC_CITIES.filter((city) => city.psgcCode === scope.cityCode);
  const provinceCodes = scope.provinceCode
    ? new Set([scope.provinceCode])
    : new Set(getProvincesForScope(scope).map((province) => province.psgcCode));
  return PSGC_CITIES.filter((city) => provinceCodes.has(city.provinceCode));
}

export function getBarangaysByCity(cityCode: string): readonly PHBarangay[] {
  return getBarangaysByMunicipality(cityCode);
}

function cityCodesForScope(scope: PsgcLocationScope): Set<string> | undefined {
  if (scope.cityCode) return new Set([scope.cityCode]);
  return new Set(getCitiesForScope(scope).map((city) => city.psgcCode));
}

export function getAllBarangaysForScope(scope: PsgcLocationScope = {}, searchTerm = ""): PsgcBarangayOption[] {
  const cityCodes = cityCodesForScope(scope);
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("en");
  return getAllBarangays()
    .filter((barangay) =>
      (!cityCodes || cityCodes.has(barangay.municipalCityCode))
      && (!normalizedSearch || barangay.name.toLocaleLowerCase("en").includes(normalizedSearch)),
    )
    .flatMap((barangay) => {
      const address = getAddressByBarangayCode(barangay.psgcCode);
      if (!address) return [];
      const region = getAppRegion(address.region.psgcCode);
      const province = address.province?.name
        ?? (region.code === "NCR" ? "Metro Manila" : "Unassigned province");
      return [{
        code: barangay.psgcCode,
        name: barangay.name,
        cityCode: address.municipality.psgcCode,
        ...(address.province ? { provinceCode: address.province.psgcCode } : {}),
        cityMunicipality: address.municipality.name,
        province,
        region: region.label,
        islandGroup: getIslandGroup(address.region.psgcCode),
        label: `${barangay.name} — ${address.municipality.name}, ${region.label}`,
      }];
    });
}

export function getCityCoordinates(cityMunicipality: string, province?: string): GeographicCoordinates | undefined {
  const cityKey = cityMunicipality.trim().toLocaleLowerCase("en");
  const provinceKey = (province ?? "").trim().toLocaleLowerCase("en");
  return COORDINATES_BY_CITY[`${cityKey}|${provinceKey}`];
}

export function projectLatLngToSvg(
  latitude: number,
  longitude: number,
  width = 800,
  height = 1360,
): { x: number; y: number } {
  const minLatitude = 4.5;
  const maxLatitude = 21.2;
  const minLongitude = 116.8;
  const maxLongitude = 126.6;
  return {
    x: ((longitude - minLongitude) / (maxLongitude - minLongitude)) * width,
    y: ((maxLatitude - latitude) / (maxLatitude - minLatitude)) * height,
  };
}

export function getPsgcRegionForCity(cityCode: string): PHRegion | undefined {
  const city = PSGC_CITIES.find((item) => item.psgcCode === cityCode);
  const province = city && PSGC_PROVINCES.find((item) => item.psgcCode === city.provinceCode);
  return province && PSGC_REGIONS.find((region) => region.psgcCode === province.regionCode);
}
