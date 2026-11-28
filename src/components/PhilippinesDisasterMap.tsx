import { AlertTriangle, MapPin, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { useDonations } from "../context/DonationContext";
import { formatNumber, formatPhp } from "../lib/format";
import { formatPhilippineLocation } from "../data/philippineLocations";
import { getCityCoordinates, projectLatLngToSvg } from "../data/psgcLocations";
import type { DisasterReport, IslandGroup, UrgencyLevel } from "../types";

interface PhilippinesDisasterMapProps {
  disasters: DisasterReport[];
  selectedDisaster: DisasterReport | null;
  selectedIslandGroup: "all" | IslandGroup;
  onSelectDisaster: (disaster: DisasterReport) => void;
  onSelectIslandGroup: (group: "all" | IslandGroup) => void;
  pickedCoordinates?: { latitude: number; longitude: number } | null;
  onPickCoordinates?: (coordinates: { latitude: number; longitude: number }) => void;
  pickMode?: boolean;
}

const GROUPS: Array<"all" | IslandGroup> = ["all", "Luzon", "Visayas", "Mindanao"];
const MIN_LATITUDE = 4.5;
const MAX_LATITUDE = 21.2;
const MIN_LONGITUDE = 116.8;
const MAX_LONGITUDE = 126.6;
const MAP_WIDTH = 800;
const MAP_HEIGHT = 1360;

const SEVERITY_PIN: Record<UrgencyLevel, string> = {
  "Very High Priority": "bg-[#EF4444] ring-red-200",
  "High Priority": "bg-[#F97316] ring-orange-200",
  "Moderate Priority": "bg-[#EAB308] ring-amber-200",
  "Low Priority": "bg-[#22C55E] ring-green-200",
};

function formatTimestamp(value: string): string {
  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getCoordinates(report: DisasterReport) {
  if (typeof report.latitude === "number" && typeof report.longitude === "number") {
    return { latitude: report.latitude, longitude: report.longitude };
  }
  return getCityCoordinates(report.cityMunicipality, report.province);
}

function isMappable(disaster: DisasterReport): boolean {
  return disaster.status === "Verified"
    || disaster.status === "Active Response"
    || disaster.status === "Recovery";
}

export function PhilippinesDisasterMap({
  disasters,
  selectedDisaster,
  selectedIslandGroup,
  onSelectDisaster,
  onSelectIslandGroup,
  pickedCoordinates,
  onPickCoordinates,
  pickMode = false,
}: PhilippinesDisasterMapProps) {
  const { families } = useFamilyRegistry();
  const { donations } = useDonations();
  const mapReports = disasters.filter(isMappable);
  const relatedFamilies = selectedDisaster
    ? families.filter((family) => {
      const familyDisaster = family.disasterName.trim().toLowerCase();
      const disasterTitle = selectedDisaster.title.trim().toLowerCase();
      return family.verificationStatus === "verified"
        && (familyDisaster === disasterTitle
          || familyDisaster.includes(disasterTitle)
          || disasterTitle.includes(familyDisaster));
    })
    : [];
  const latestSituationUpdate = selectedDisaster
    ? [...selectedDisaster.updatesLog].reverse().find((entry) => entry.changedFields.includes("situation update"))
    : undefined;
  const householdFunding = relatedFamilies.reduce((total, family) => total + family.amountFundedPhp, 0);
  const campaignDonations = selectedDisaster
    ? donations.filter((donation) => donation.disasterId === selectedDisaster.id)
      .reduce((total, donation) => total + donation.phpEquivalent, 0)
    : 0;
  const fundedPhp = householdFunding + campaignDonations;
  const progress = selectedDisaster && selectedDisaster.estimatedImpactPhp > 0
    ? Math.min(100, (fundedPhp / selectedDisaster.estimatedImpactPhp) * 100)
    : 0;
  const calamityDeclarationLabel = selectedDisaster?.status === "Pending"
    ? "Declaration pending verification"
    : selectedDisaster?.status === "Rejected"
      ? "Declaration rejected"
      : selectedDisaster?.isSeedData
        ? "Illustrative calamity scenario"
        : "State of Calamity";

  function pickMapCoordinates(event: React.MouseEvent<HTMLButtonElement>) {
    if (!onPickCoordinates) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    onPickCoordinates({
      latitude: MAX_LATITUDE - y * (MAX_LATITUDE - MIN_LATITUDE),
      longitude: MIN_LONGITUDE + x * (MAX_LONGITUDE - MIN_LONGITUDE),
    });
  }

  return (
    <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]" aria-label="Interactive disaster map">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B121E] text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Philippine Disaster Map</h2>
            <p className="mt-1 text-[10px] text-slate-300">
              Geographic locations projected from recorded coordinates · Natural Earth boundary
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[9px] text-slate-200">
            {(["Very High Priority", "High Priority", "Moderate Priority", "Low Priority"] as UrgencyLevel[]).map((level) => (
              <span key={level} className="inline-flex items-center gap-1">
                <i className={`h-2 w-2 rounded-full ${SEVERITY_PIN[level].split(" ")[0]}`} />
                {level}
              </span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto aspect-[10/17] min-h-[420px] w-full max-w-[423px] overflow-hidden bg-[#0B121E]">
          <img
            src="/philippines-silhouette.svg"
            alt="Silhouette map of the Philippine archipelago"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
          {pickMode && onPickCoordinates && (
            <button
              type="button"
              onClick={pickMapCoordinates}
              aria-label="Choose disaster coordinates on the Philippine map"
              className="absolute inset-0 z-10 cursor-crosshair bg-transparent"
            />
          )}
          {!pickMode && mapReports.map((disaster) => {
            const coordinates = getCoordinates(disaster);
            if (!coordinates) return null;
            const point = projectLatLngToSvg(coordinates.latitude, coordinates.longitude, MAP_WIDTH, MAP_HEIGHT);
            const selected = selectedDisaster?.id === disaster.id;
            const title = `${disaster.title} · ${disaster.cityMunicipality}, ${disaster.province} · ${formatNumber(disaster.affectedFamiliesCount)} families · Last updated ${formatTimestamp(disaster.lastUpdatedAt)}`;
            return (
              <Link
                key={disaster.id}
                to={`/disaster/${encodeURIComponent(disaster.id)}`}
                onClick={() => onSelectDisaster(disaster)}
                aria-label={`Open ${disaster.title}, ${disaster.severity}, ${disaster.cityMunicipality}`}
                title={title}
                className={`absolute z-20 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white shadow-lg transition-transform hover:scale-125 focus-visible:outline-white ${SEVERITY_PIN[disaster.severity]} ${disaster.stateOfCalamity ? "ring-4 ring-red-300/70 animate-pulse" : "ring-2"} ${selected ? "scale-125" : ""}`}
                style={{ left: `${(point.x / MAP_WIDTH) * 100}%`, top: `${(point.y / MAP_HEIGHT) * 100}%` }}
              >
                <MapPin className="h-4 w-4 text-white" />
              </Link>
            );
          })}
          {pickMode && pickedCoordinates && (() => {
            const point = projectLatLngToSvg(pickedCoordinates.latitude, pickedCoordinates.longitude, MAP_WIDTH, MAP_HEIGHT);
            return (
              <span
                aria-label={`Selected coordinates ${pickedCoordinates.latitude.toFixed(5)}, ${pickedCoordinates.longitude.toFixed(5)}`}
                className="pointer-events-none absolute z-20 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#EF4444] ring-4 ring-red-300/60"
                style={{ left: `${(point.x / MAP_WIDTH) * 100}%`, top: `${(point.y / MAP_HEIGHT) * 100}%` }}
              />
            );
          })()}
        </div>

        {pickMode && (
          <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-200">
            Select a point on the map to set the report coordinates. Confirm the location before saving.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3 sm:grid-cols-4 sm:p-4">
          {GROUPS.map((group) => {
            const count = group === "all" ? disasters.length : disasters.filter((disaster) => disaster.islandGroup === group).length;
            const label = group === "all" ? "All Philippines" : group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => onSelectIslandGroup(group)}
                aria-pressed={selectedIslandGroup === group}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${selectedIslandGroup === group ? "border-white bg-white text-[#0B121E]" : "border-white/20 bg-white/5 text-white hover:bg-white/10"}`}
              >
                <span className="block text-xs font-semibold">{label}</span>
                <span className={`mt-0.5 block text-[9px] ${selectedIslandGroup === group ? "text-slate-600" : "text-slate-300"}`}>
                  {count} report{count === 1 ? "" : "s"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="rounded-2xl border border-white/10 bg-[#111B2B] p-5 text-white shadow-xl">
        {selectedDisaster ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[9px] uppercase tracking-widest text-slate-400">
                  {selectedDisaster.id} · {selectedDisaster.disasterType}
                </span>
                <h3 className="mt-1 font-display text-xl font-bold text-white">{selectedDisaster.title}</h3>
              </div>
              {selectedDisaster.stateOfCalamity && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-300/30 bg-red-300/10 px-2.5 py-1 text-[9px] font-bold text-red-200">
                  <AlertTriangle className="h-3 w-3" />{calamityDeclarationLabel}
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-slate-200">{selectedDisaster.status}</span>
              <span className="rounded-full border border-orange-300/30 bg-orange-300/10 px-2.5 py-1 text-[10px] font-semibold text-orange-200">{selectedDisaster.severity}</span>
              {selectedDisaster.isSeedData && <span className="rounded-full border border-amber-200/20 bg-amber-200/10 px-2.5 py-1 text-[10px] text-amber-100">Illustrative scenario · not an official alert</span>}
            </div>

            <div className="mt-4 space-y-3 border-t border-white/10 pt-4 text-xs">
              <p className="flex items-start gap-2 text-slate-200">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-300" />
                <span><strong className="text-white">{formatPhilippineLocation(selectedDisaster)}</strong></span>
              </p>
              {selectedDisaster.alertLevel && <p className="font-mono text-[10px] uppercase tracking-wide text-orange-200">{selectedDisaster.alertLevel}</p>}
              <div>
                <p className="font-semibold text-white">Affected barangays · {selectedDisaster.barangaysAffected.length}</p>
                <p className="mt-1 leading-relaxed text-slate-300">{selectedDisaster.barangaysAffected.join(", ")}</p>
              </div>
              <p className="leading-relaxed text-slate-300">{latestSituationUpdate?.summary ?? selectedDisaster.impactSummary}</p>
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-white/5 p-3">
                <div><p className="text-[9px] uppercase tracking-wide text-slate-400">Affected families</p><p className="mt-1 font-mono text-sm font-bold text-white">{formatNumber(selectedDisaster.affectedFamiliesCount)}</p></div>
                <div><p className="text-[9px] uppercase tracking-wide text-slate-400">Estimated impact</p><p className="mt-1 font-mono text-sm font-bold text-white">{formatPhp(selectedDisaster.estimatedImpactPhp, { compact: true })}</p></div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-white">Tracked campaign progress</p>
                  <span className="font-mono text-[10px] text-slate-400">{relatedFamilies.length} linked households</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 flex justify-between text-[10px] text-slate-300">
                  <span>{formatPhp(fundedPhp)} tracked locally</span>
                  <span>{progress.toFixed(1)}% of estimated impact</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {relatedFamilies.length > 0 && <Link to="/families" className="text-[10px] font-semibold text-orange-200 underline underline-offset-2">View family registry</Link>}
                  {selectedDisaster.status !== "Pending" && selectedDisaster.status !== "Rejected" && selectedDisaster.status !== "Closed" && (
                    <Link to={`/donate?disaster=${encodeURIComponent(selectedDisaster.id)}`} className="text-[10px] font-semibold text-emerald-300 underline underline-offset-2">Support this disaster campaign</Link>
                  )}
                  <Link to={`/disaster/${encodeURIComponent(selectedDisaster.id)}`} className="text-[10px] font-semibold text-white underline underline-offset-2">Open local command view</Link>
                </div>
              </div>
              {selectedDisaster.stateOfCalamity && (
                <div className="rounded-lg border border-red-200/20 bg-red-200/5 p-3">
                  <p className="flex items-center gap-1 font-semibold text-red-100"><ShieldCheck className="h-3.5 w-3.5" />{calamityDeclarationLabel}</p>
                  <p className="mt-1 text-[10px] text-slate-300">{selectedDisaster.calamityDeclarationRef || "Declaration reference not supplied"}{selectedDisaster.calamityDeclaredDate ? ` · ${selectedDisaster.calamityDeclaredDate}` : ""}</p>
                </div>
              )}
              <p className="border-t border-white/10 pt-3 text-[10px] text-slate-400">
                Submitted by {selectedDisaster.submittedByLgu}{selectedDisaster.verifiedBy ? ` · Verified by ${selectedDisaster.verifiedBy}` : ""}
              </p>
              <p className="text-[10px] font-semibold text-slate-300">Last updated: {formatTimestamp(selectedDisaster.lastUpdatedAt)}</p>
            </div>
          </>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
            <MapPin className="h-7 w-7 text-slate-400" />
            <h3 className="mt-3 font-display text-lg font-bold text-white">{pickMode ? "Choose a map location" : "Select a disaster pin"}</h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-300">
              {pickMode ? "Click the map to set exact coordinates for the report." : "Pins open the corresponding disaster command view. Reports without coordinates remain in the updates feed."}
            </p>
          </div>
        )}
      </aside>
    </section>
  );
}
