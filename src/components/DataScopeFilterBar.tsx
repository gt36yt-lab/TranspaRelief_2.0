import type { DisasterReport } from "../types";

export type DataScope = "general" | "specific";
export type ScopeLocation = "all" | "city" | `barangay:${string}`;

interface DataScopeFilterBarProps {
  disasters: DisasterReport[];
  scope: DataScope;
  selectedDisasterId: string;
  selectedLocation: ScopeLocation;
  onScopeChange: (scope: DataScope) => void;
  onDisasterChange: (disasterId: string) => void;
  onLocationChange: (location: ScopeLocation) => void;
}

export function DataScopeFilterBar({
  disasters,
  scope,
  selectedDisasterId,
  selectedLocation,
  onScopeChange,
  onDisasterChange,
  onLocationChange,
}: DataScopeFilterBarProps) {
  const selectedDisaster = disasters.find((disaster) => disaster.id === selectedDisasterId);
  const locationName = selectedLocation === "city"
    ? `${selectedDisaster?.cityMunicipality}, ${selectedDisaster?.province}`
    : selectedLocation.startsWith("barangay:")
      ? `${selectedLocation.slice("barangay:".length)}, ${selectedDisaster?.cityMunicipality}`
      : "";

  return (
    <section aria-label="Data scope and domain filters" className="rounded-2xl border border-slate-600/60 bg-[#1E293B] p-4 text-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={scope === "general"}
          onClick={() => onScopeChange("general")}
          className={`min-h-10 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            scope === "general"
              ? "border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-300 !text-slate-950 font-bold shadow-sm"
              : "border-slate-500/60 bg-slate-700/80 !text-slate-100 hover:bg-slate-600/90 hover:!text-white font-semibold transition"
          }`}
        >
          General · Nationwide Overview
        </button>
        <button
          type="button"
          aria-pressed={scope === "specific"}
          onClick={() => onScopeChange("specific")}
          className={`min-h-10 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            scope === "specific"
              ? "border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-300 !text-slate-950 font-bold shadow-sm"
              : "border-slate-500/60 bg-slate-700/80 !text-slate-100 hover:bg-slate-600/90 hover:!text-white font-semibold transition"
          }`}
        >
          Specific · Disaster / Town View
        </button>
      </div>

      {scope === "specific" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block !text-white font-semibold text-sm">
            Select Disaster / Calamity
            <select
              value={selectedDisasterId}
              onChange={(event) => onDisasterChange(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold !text-slate-950 disabled:!text-slate-900 disabled:opacity-90"
            >
              <option className="bg-white !text-slate-950" value="">Select a disaster / calamity</option>
              {[...disasters].sort((first, second) => first.title.localeCompare(second.title)).map((disaster) => (
                <option className="bg-white !text-slate-950" key={disaster.id} value={disaster.id}>{disaster.title} · {disaster.cityMunicipality}, {disaster.province}</option>
              ))}
            </select>
          </label>
          <label className="block !text-white font-semibold text-sm">
            Select Town / City / Barangay
            <select
              value={selectedLocation}
              disabled={!selectedDisaster}
              onChange={(event) => onLocationChange(event.target.value as ScopeLocation)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold !text-slate-950 disabled:!text-slate-900 disabled:opacity-90"
            >
              <option className="bg-white !text-slate-950" value="all">All locations in selected calamity</option>
              {selectedDisaster && (
                <>
                  <option className="bg-white !text-slate-950" value="city">{selectedDisaster.cityMunicipality}, {selectedDisaster.province}</option>
                  {[...new Set(selectedDisaster.barangaysAffected)].sort((first, second) => first.localeCompare(second)).map((barangay) => (
                    <option className="bg-white !text-slate-950" key={barangay} value={`barangay:${barangay}`}>Brgy. {barangay}</option>
                  ))}
                </>
              )}
            </select>
          </label>
        </div>
      )}

      <p className="mt-3 inline-flex rounded-full border border-emerald-400/50 bg-emerald-950/70 px-3 py-1.5 text-xs font-semibold !text-emerald-200" role="status">
        {scope === "general"
          ? "Showing: Nationwide General Overview"
          : selectedDisaster
            ? `Showing: ${selectedDisaster.title} · ${locationName || `${selectedDisaster.cityMunicipality}, ${selectedDisaster.province}`}`
            : "Showing: Specific View · Select a calamity"}
      </p>
    </section>
  );
}
