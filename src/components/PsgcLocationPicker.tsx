import { useEffect, useMemo, useState } from "react";
import {
  getAllBarangaysForScope,
  getBarangaysByCity,
  getCitiesForScope,
  getProvincesForScope,
  getPsgcRegionCode,
  getRegionsByIslandGroup,
  type PsgcBarangayOption,
} from "../data/psgcLocations";
import { PHILIPPINE_REGIONS } from "../data/philippineLocations";
import type { IslandGroup } from "../types";

export interface PsgcLocationSelection {
  islandGroup: IslandGroup | "all";
  region: string;
  province: string;
  cityMunicipality: string;
  barangay: string;
  regionPsgcCode?: string;
  provincePsgcCode?: string;
  cityPsgcCode?: string;
  barangayPsgcCode?: string;
}

interface PsgcLocationPickerProps {
  value: PsgcLocationSelection;
  onChange: (value: PsgcLocationSelection) => void;
  allowAll?: boolean;
  required?: boolean;
  includeBarangay?: boolean;
  className?: string;
}

const ISLAND_GROUPS: IslandGroup[] = ["Luzon", "Visayas", "Mindanao"];

function sameName(first: string, second: string): boolean {
  return first.trim().toLocaleLowerCase("en") === second.trim().toLocaleLowerCase("en");
}

function emptyLocation(islandGroup: IslandGroup | "all"): PsgcLocationSelection {
  return {
    islandGroup,
    region: "",
    province: "",
    cityMunicipality: "",
    barangay: "",
  };
}

function barangaySelection(option: PsgcBarangayOption): PsgcLocationSelection {
  const region = PHILIPPINE_REGIONS.find((item) => item.label === option.region);
  return {
    islandGroup: option.islandGroup,
    region: option.region,
    province: option.province,
    cityMunicipality: option.cityMunicipality,
    barangay: option.name,
    regionPsgcCode: region ? getPsgcRegionCode(region.code) : undefined,
    provincePsgcCode: option.provinceCode,
    cityPsgcCode: option.cityCode,
    barangayPsgcCode: option.code,
  };
}

export function PsgcLocationPicker({
  value,
  onChange,
  allowAll = false,
  required = false,
  includeBarangay = true,
  className = "",
}: PsgcLocationPickerProps) {
  const [barangayQuery, setBarangayQuery] = useState("");
  const regions = getRegionsByIslandGroup(value.islandGroup);
  const regionCode = value.regionPsgcCode || (value.region ? getPsgcRegionCode(value.region) : "");
  const selectedRegion = regions.find((region) =>
    region.code === value.region || region.label === value.region || getPsgcRegionCode(region.code) === regionCode,
  );
  const effectiveRegionCode = selectedRegion ? getPsgcRegionCode(selectedRegion.code) : "";

  const provinces = useMemo(() => getProvincesForScope({
    islandGroup: value.islandGroup,
    ...(effectiveRegionCode ? { regionCode: effectiveRegionCode } : {}),
  }), [effectiveRegionCode, value.islandGroup]);
  const selectedProvince = provinces.find((province) =>
    province.psgcCode === value.provincePsgcCode || sameName(province.name, value.province),
  );
  const provinceCode = selectedProvince?.psgcCode ?? "";
  const cities = useMemo(() => provinceCode ? getCitiesForScope({
    islandGroup: value.islandGroup,
    ...(effectiveRegionCode ? { regionCode: effectiveRegionCode } : {}),
    provinceCode,
  }) : [], [effectiveRegionCode, provinceCode, value.islandGroup]);
  const selectedCity = cities.find((city) =>
    city.psgcCode === value.cityPsgcCode || sameName(city.name, value.cityMunicipality),
  );
  const cityCode = selectedCity?.psgcCode ?? "";
  const barangaysForCity = useMemo(
    () => cityCode ? getBarangaysByCity(cityCode) : [],
    [cityCode],
  );
  const selectedBarangay = barangaysForCity.find((barangay) =>
    barangay.psgcCode === value.barangayPsgcCode || sameName(barangay.name, value.barangay),
  );
  const results = useMemo(() => {
    const query = barangayQuery.trim().toLocaleLowerCase("en");
    if (query.length < 2 || cityCode) return [];
    return getAllBarangaysForScope({
      islandGroup: value.islandGroup,
      ...(effectiveRegionCode ? { regionCode: effectiveRegionCode } : {}),
      ...(value.provincePsgcCode ? { provinceCode: value.provincePsgcCode } : {}),
    }, query).slice(0, 60);
  }, [barangayQuery, cityCode, effectiveRegionCode, value.islandGroup, value.provincePsgcCode]);

  useEffect(() => {
    if (!selectedRegion || !selectedProvince || !selectedCity) return;
    if (
      value.regionPsgcCode === effectiveRegionCode
      && value.provincePsgcCode === selectedProvince.psgcCode
      && value.cityPsgcCode === selectedCity.psgcCode
      && (!selectedBarangay || value.barangayPsgcCode === selectedBarangay.psgcCode)
    ) return;
    onChange({
      ...value,
      regionPsgcCode: effectiveRegionCode,
      provincePsgcCode: selectedProvince.psgcCode,
      cityPsgcCode: selectedCity.psgcCode,
      ...(selectedBarangay ? { barangayPsgcCode: selectedBarangay.psgcCode } : {}),
    });
  }, [
    effectiveRegionCode,
    onChange,
    selectedBarangay,
    selectedCity,
    selectedProvince,
    selectedRegion,
    value,
  ]);

  function chooseRegion(regionValue: string) {
    if (regionValue === "all") {
      onChange(emptyLocation(value.islandGroup));
      return;
    }
    const selected = PHILIPPINE_REGIONS.find((item) => item.code === regionValue);
    if (!selected) return;
    onChange({
      ...emptyLocation(selected.islandGroup),
      region: selected.label,
      regionPsgcCode: getPsgcRegionCode(selected.code),
    });
    setBarangayQuery("");
  }

  return (
    <div className={`grid gap-3 sm:grid-cols-2 ${className}`}>
      <label className="block text-xs font-medium text-ink-950">
        Island Group / Area
        <select
          required={required}
          value={value.islandGroup}
          onChange={(event) => {
            const next = event.target.value as IslandGroup | "all";
            onChange(emptyLocation(next));
            setBarangayQuery("");
          }}
          className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
        >
          {allowAll && <option value="all">All Philippines</option>}
          {ISLAND_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
        </select>
      </label>

      <label className="block text-xs font-medium text-ink-950">
        Region
        <select
          required={required}
          value={selectedRegion?.code ?? (allowAll ? "all" : "")}
          onChange={(event) => chooseRegion(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
        >
          {!allowAll && <option value="">Select a region</option>}
          {allowAll && <option value="all">All regions</option>}
          {regions.map((region) => <option key={region.code} value={region.code}>{region.label}</option>)}
        </select>
      </label>

      <label className="block text-xs font-medium text-ink-950">
        Province / HUC
        <select
          required={required}
          value={selectedProvince?.psgcCode ?? (allowAll ? "all" : "")}
          onChange={(event) => {
            const selected = provinces.find((province) => province.psgcCode === event.target.value);
            onChange({
              ...value,
              province: selected?.name ?? "",
              provincePsgcCode: selected?.psgcCode,
              cityMunicipality: "",
              cityPsgcCode: undefined,
              barangay: "",
              barangayPsgcCode: undefined,
            });
            setBarangayQuery("");
          }}
          disabled={!effectiveRegionCode && !allowAll}
          className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500 disabled:opacity-50"
        >
          {!allowAll && <option value="">Select a province</option>}
          {allowAll && <option value="all">All provinces</option>}
          {provinces.map((province) => (
            <option key={province.psgcCode} value={province.psgcCode}>{province.name}</option>
          ))}
        </select>
      </label>

      <label className="block text-xs font-medium text-ink-950">
        City / Municipality
        <select
          required={required}
          value={selectedCity?.psgcCode ?? (allowAll ? "all" : "")}
          onChange={(event) => {
            const selected = cities.find((city) => city.psgcCode === event.target.value);
            onChange({
              ...value,
              cityMunicipality: selected?.name ?? "",
              cityPsgcCode: selected?.psgcCode,
              barangay: "",
              barangayPsgcCode: undefined,
            });
            setBarangayQuery("");
          }}
          disabled={!provinceCode}
          className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500 disabled:opacity-50"
        >
          {!allowAll && <option value="">Select a city / municipality</option>}
          {allowAll && <option value="all">All cities / municipalities</option>}
          {cities.map((city) => <option key={city.psgcCode} value={city.psgcCode}>{city.name}</option>)}
        </select>
      </label>

      {!includeBarangay ? null : cityCode ? (
        <label className="block text-xs font-medium text-ink-950 sm:col-span-2">
          Barangay
          <select
            required={required}
            value={selectedBarangay?.psgcCode ?? ""}
            onChange={(event) => {
              const selected = barangaysForCity.find((barangay) => barangay.psgcCode === event.target.value);
              onChange({
                ...value,
                barangay: selected?.name ?? "",
                barangayPsgcCode: selected?.psgcCode,
              });
            }}
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
          >
            <option value="">Select a barangay</option>
            {barangaysForCity.map((barangay) => (
              <option key={barangay.psgcCode} value={barangay.psgcCode}>{barangay.name}</option>
            ))}
          </select>
        </label>
      ) : (
        <div className="relative sm:col-span-2">
          <label className="block text-xs font-medium text-ink-950" htmlFor="psgc-barangay-search">
            Search official barangay name in the selected area
          </label>
          <input
            id="psgc-barangay-search"
            required={required && !value.barangayPsgcCode}
            value={value.barangay && !barangayQuery ? value.barangay : barangayQuery}
            onChange={(event) => {
              setBarangayQuery(event.target.value);
              if (value.barangay) {
                onChange({ ...value, barangay: "", barangayPsgcCode: undefined });
              }
            }}
            autoComplete="off"
            placeholder="Type at least two characters to search"
            className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
          />
          {barangayQuery.trim().length >= 2 && (
            <ul role="listbox" aria-label="Barangay search results" className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-paper-300 bg-white p-1 shadow-lg">
              {results.length > 0 ? results.map((item) => (
                <li key={item.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={value.barangayPsgcCode === item.code}
                    onClick={() => {
                      onChange(barangaySelection(item));
                      setBarangayQuery("");
                    }}
                    className="w-full rounded-md px-2.5 py-2 text-left text-xs text-ink-950 hover:bg-paper-100"
                  >
                    {item.label}
                  </button>
                </li>
              )) : <li className="px-2.5 py-2 text-xs text-khaki-600">No matching barangays in this area.</li>}
              {results.length === 60 && <li className="px-2.5 py-2 text-[10px] text-khaki-600">Showing the first 60 matches. Add more characters to narrow the results.</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
