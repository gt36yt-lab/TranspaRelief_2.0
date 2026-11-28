import { useState } from "react";
import { Search } from "lucide-react";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { FamilyCard } from "../components/families/FamilyCard";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";
import { getIslandGroupForRegion, normalizeRegionLabel } from "../data/philippineLocations";
import { formatUrgencyLabel, normalizeUrgencyValue, URGENCY_LEVELS } from "../lib/urgency";

export default function FamiliesPage() {
  const { families } = useFamilyRegistry();
  const disasters = Array.from(new Set(families.map((family) => family.disasterName))).sort();
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<PsgcLocationSelection>({
    islandGroup: "all",
    region: "",
    province: "",
    cityMunicipality: "",
    barangay: "",
  });
  const [urgency, setUrgency] = useState<string>("all");
  const [disaster, setDisaster] = useState<string>("all");

  const filtered = families.filter((f) => {
      if (location.islandGroup !== "all"
        && (f.islandGroup ?? getIslandGroupForRegion(f.region)) !== location.islandGroup) return false;
      if (location.regionPsgcCode && f.regionPsgcCode
        ? f.regionPsgcCode !== location.regionPsgcCode
        : location.region && normalizeRegionLabel(f.region) !== normalizeRegionLabel(location.region)) return false;
      if (location.provincePsgcCode && f.provincePsgcCode
        ? f.provincePsgcCode !== location.provincePsgcCode
        : location.province && f.province?.toLocaleLowerCase("en") !== location.province.toLocaleLowerCase("en")) return false;
      if (location.cityPsgcCode && f.cityPsgcCode
        ? f.cityPsgcCode !== location.cityPsgcCode
        : location.cityMunicipality && f.cityMunicipality?.toLocaleLowerCase("en") !== location.cityMunicipality.toLocaleLowerCase("en")) return false;
      if (location.barangay && f.barangay.toLocaleLowerCase("en") !== location.barangay.toLocaleLowerCase("en")) return false;
      if (urgency !== "all" && normalizeUrgencyValue(f.urgency) !== urgency) return false;
      if (disaster !== "all" && f.disasterName !== disaster) return false;
      const searchQuery = query.trim().toLowerCase();
      if (searchQuery && !`${f.alias} ${f.id} ${f.barangay} ${f.cityMunicipality} ${f.province} ${f.region}`.toLowerCase().includes(searchQuery)) {
        return false;
      }
      return true;
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="max-w-2xl">
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
          Family Registry
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-ink-950">
          Micro-level breakdown, by household
        </h1>
        <p className="mt-2 text-sm text-khaki-700">
          Every family is shown by a privacy-friendly alias, never a name.
          Contributions are directed to verified disaster campaigns, not individual households.
        </p>
      </div>

      <div className="mt-8 space-y-3 rounded-xl border border-paper-300 bg-paper-50 p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-khaki-500" />
          <input
            type="text"
            placeholder="Search household or location…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm text-ink-950 placeholder:text-khaki-500 focus:border-signal-500"
          />
        </div>
        <PsgcLocationPicker value={location} onChange={setLocation} allowAll />
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={disaster}
            onChange={(event) => setDisaster(event.target.value)}
            aria-label="Filter by disaster campaign"
            className="rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-950 focus:border-signal-500"
          >
            <option value="all">All disasters</option>
            {disasters.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select
            value={urgency}
            onChange={(event) => setUrgency(event.target.value)}
            aria-label="Filter by urgency"
            className="rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-950 focus:border-signal-500"
          >
            <option value="all">All urgency levels</option>
            {URGENCY_LEVELS.map((level) => <option key={level} value={level}>{formatUrgencyLabel(level)}</option>)}
          </select>
          <span className="ml-auto font-mono text-xs text-khaki-600">{filtered.length} of {families.length} families</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-16 text-center text-sm text-khaki-600">
          No families match those filters. Try widening your search.
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((f) => (
            <FamilyCard key={f.id} family={f} />
          ))}
        </div>
      )}
    </div>
  );
}
