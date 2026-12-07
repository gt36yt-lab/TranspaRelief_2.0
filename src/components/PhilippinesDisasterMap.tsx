import { MapPin, Minus, Plus, Search, ShieldCheck, Siren } from "lucide-react";
import { Link } from "react-router-dom";
import { useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from "react";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { useDonations } from "../context/DonationContext";
import { getDisasterDonationFunding } from "../utils/wholeSystemAllocation";
import { formatNumber, formatPhp } from "../lib/format";
import { formatPhilippineLocation, getIslandGroupForRegion } from "../data/philippineLocations";
import { getCityCoordinates, projectLatLngToSvg } from "../data/psgcLocations";
import type { DisasterReport, IslandGroup, UrgencyLevel } from "../types";

interface PhilippinesDisasterMapProps {
  disasters: DisasterReport[];
  islandGroupCounts?: DisasterReport[];
  selectedDisaster: DisasterReport | null;
  selectedIslandGroup: "all" | IslandGroup;
  onSelectDisaster: (disaster: DisasterReport) => void;
  onOpenDisaster: (disaster: DisasterReport, destination: "disaster" | "families" | "ledger") => void;
  onSelectIslandGroup: (group: "all" | IslandGroup) => void;
  pickedCoordinates?: { latitude: number; longitude: number } | null;
  onPickCoordinates?: (coordinates: { latitude: number; longitude: number }) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  selectionDestination?: "disaster" | "families" | "ledger" | null;
  pickMode?: boolean;
}

const GROUPS: Array<"all" | IslandGroup> = ["all", "Luzon", "Visayas", "Mindanao"];
const MIN_LATITUDE = 4.5;
const MAX_LATITUDE = 21.2;
const MIN_LONGITUDE = 116.8;
const MAX_LONGITUDE = 126.6;
const MAP_WIDTH = 800;
const MAP_HEIGHT = 1360;
const MAP_IMAGE_URL = `${import.meta.env.BASE_URL}philippines-silhouette.svg`;

const SEVERITY_PIN: Record<UrgencyLevel, string> = {
  "Very High Priority": "bg-[#DC2626] ring-red-200",
  "High Priority": "bg-[#EA580C] ring-orange-200",
  "Moderate Priority": "bg-[#D97706] ring-amber-200",
  "Low Priority": "bg-[#059669] ring-emerald-200",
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
  islandGroupCounts,
  selectedDisaster,
  selectedIslandGroup,
  onSelectDisaster,
  onOpenDisaster,
  onSelectIslandGroup,
  pickedCoordinates,
  onPickCoordinates,
  searchValue = "",
  onSearchChange,
  selectionDestination = null,
  pickMode = false,
}: PhilippinesDisasterMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [mapAssetFailed, setMapAssetFailed] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    initialPan: { x: number; y: number };
    moved: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);
  const lastPinClickRef = useRef<{ disasterId: string; timestamp: number } | null>(null);
  const { families } = useFamilyRegistry();
  const { donations } = useDonations();
  const mapReports = disasters.filter(isMappable);
  const countReports = islandGroupCounts ?? disasters;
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
    ? getDisasterDonationFunding(selectedDisaster, donations)
    : 0;
  const fundedPhp = householdFunding + campaignDonations;
  const campaignTarget = selectedDisaster?.totalVerifiedNeedPhp ?? selectedDisaster?.estimatedImpactPhp ?? 0;
  const progress = campaignTarget > 0
    ? Math.min(100, (fundedPhp / campaignTarget) * 100)
    : 0;
  const householdShare = campaignTarget > 0
    ? Math.min(100, (householdFunding / campaignTarget) * 100)
    : 0;
  const publicShare = campaignTarget > 0
    ? Math.min(100 - householdShare, (campaignDonations / campaignTarget) * 100)
    : 0;
  const shortfallShare = Math.max(0, 100 - householdShare - publicShare);
  const calamityDeclarationLabel = selectedDisaster?.status === "Pending"
    ? "Declaration pending verification"
    : selectedDisaster?.status === "Rejected"
      ? "Declaration rejected"
      : selectedDisaster?.isSeedData
        ? "Illustrative calamity scenario"
        : "State of Calamity";

  function selectIslandGroup(group: "all" | IslandGroup) {
    setZoom(group === "all" ? 1 : 1.35);
    setPan({ x: 0, y: 0 });
    onSelectIslandGroup(group);
  }

  function beginDrag(clientX: number, clientY: number, target: EventTarget | null) {
    if (target instanceof Element && target.closest("[data-map-control]")) return;
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      initialPan: pan,
      moved: false,
    };
  }

  function moveDrag(clientX: number, clientY: number) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = clientX - drag.startX;
    const dy = clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) <= 5) return;
    drag.moved = true;
    setIsDragging(true);
    setPan({ x: drag.initialPan.x + dx, y: drag.initialPan.y + dy });
  }

  function finishDrag() {
    if (!dragRef.current) return;
    if (dragRef.current.moved) suppressClickUntilRef.current = Date.now() + 150;
    dragRef.current = null;
    setIsDragging(false);
  }

  function handleMapClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (Date.now() > suppressClickUntilRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickUntilRef.current = 0;
  }

  function handleMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    beginDrag(event.clientX, event.clientY, event.target);
  }

  function handleMouseMove(event: ReactMouseEvent<HTMLDivElement>) {
    moveDrag(event.clientX, event.clientY);
  }

  function handleTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (touch) beginDrag(touch.clientX, touch.clientY, event.target);
  }

  function handleTouchMove(event: ReactTouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (!touch) return;
    moveDrag(touch.clientX, touch.clientY);
    if (dragRef.current?.moved) event.preventDefault();
  }

  function handleTouchEnd() {
    finishDrag();
  }

  function zoomOrigin() {
    if (selectedIslandGroup === "Luzon") return "50% 25%";
    if (selectedIslandGroup === "Visayas") return "50% 52%";
    if (selectedIslandGroup === "Mindanao") return "50% 76%";
    return "50% 50%";
  }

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
      <div className={`overflow-hidden rounded-2xl border shadow-xl ${pickMode ? "border-[#E5DEC9] bg-[#FAF6EE] text-[#0F172A]" : "border-white/10 bg-[#0B121E] text-white"}`}>
        <div className={`border-b px-4 py-4 sm:px-5 ${pickMode ? "border-[#E5DEC9]" : "border-white/10"}`}>
          <div>
            <h2 className={`font-display text-lg font-bold ${pickMode ? "text-[#0F172A]" : "text-white"}`}>Philippine Disaster Map</h2>
            <p className={`mt-1 text-[10px] ${pickMode ? "text-[#475569]" : "text-slate-300"}`}>
              Geographic locations projected from recorded coordinates · Natural Earth boundary
            </p>
          </div>
          {!pickMode && onSearchChange && (
            <label className="relative mt-3 block w-full max-w-72">
              <span className="sr-only">Search disasters and locations</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchValue}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Search title, province, barangay..."
                className="w-full rounded-lg border border-white/20 bg-[#0B121E] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-orange-300 focus:outline-none"
              />
            </label>
          )}
          <div className={`mt-2 flex flex-wrap justify-start gap-2 text-[9px] ${pickMode ? "font-medium text-[#334155]" : "text-slate-200"}`}>
            {(["Very High Priority", "High Priority", "Moderate Priority", "Low Priority"] as UrgencyLevel[]).map((level) => (
              <span key={level} className="inline-flex items-center gap-1">
                <i className={`h-2 w-2 rounded-full ${SEVERITY_PIN[level].split(" ")[0]}`} />
                {level}
              </span>
            ))}
          </div>
          {!pickMode && (
            <p className="mt-2 text-xs text-slate-300">
              Press once on a disaster pin to preview its summary on the right · Press twice to open its full Disaster Watch.
            </p>
          )}
        </div>

        <div
          className={`relative mx-auto aspect-[10/17] min-h-[420px] w-full max-w-[423px] overflow-hidden select-none ${isDragging ? "cursor-grabbing" : "cursor-grab"} ${pickMode ? "bg-[#EFECE4]" : "bg-[#0B121E]"}`}
          style={{ touchAction: "none" }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={finishDrag}
          onMouseLeave={finishDrag}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onClickCapture={handleMapClickCapture}
        >
          {!pickMode && (
            <div data-map-control className="absolute right-3 top-3 z-30 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#131C2E]/90 p-1 shadow-xl backdrop-blur">
              <button type="button" onClick={() => setZoom((current) => Math.max(1, Number((current - 0.15).toFixed(2))))} aria-label="Zoom out on disaster map" className="grid h-9 w-9 place-items-center rounded-lg text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40" disabled={zoom <= 1}>
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-10 text-center font-mono text-[10px] tabular-nums text-slate-300">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((current) => Math.min(1.75, Number((current + 0.15).toFixed(2))))} aria-label="Zoom in on disaster map" className="grid h-9 w-9 place-items-center rounded-lg text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40" disabled={zoom >= 1.75}>
                <Plus className="h-4 w-4" />
              </button>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="rounded-lg px-2.5 py-2 text-[10px] font-semibold text-slate-200 transition-colors hover:bg-white/10"
                >
                  Reset
                </button>
              )}
            </div>
          )}
          <div
            className={`absolute inset-0 ${isDragging ? "" : "transition-transform duration-500 ease-out"}`}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${pickMode ? 1 : zoom})`, transformOrigin: zoomOrigin() }}
          >
            {mapAssetFailed ? (
              <svg
                viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
                role="img"
                aria-label="Silhouette map of the Philippine archipelago"
                className="pointer-events-none absolute inset-0 h-full w-full"
                style={pickMode ? { filter: "brightness(1.3)" } : undefined}
              >
                <g fill="#526271" stroke="#788896" strokeWidth="2" strokeLinejoin="round">
                  <path d="M414 42 430 64 425 95 442 122 436 151 454 184 448 211 468 241 463 272 480 303 476 335 493 367 489 399 505 431 496 464 503 492 486 520 478 551 458 574 438 602 415 625 391 630 368 620 348 605 332 582 317 565 311 537 297 514 289 485 280 455 286 424 281 394 289 365 286 335 299 306 303 276 319 251 326 222 344 200 347 173 362 151 364 124 382 103 388 76 404 59Z" />
                  <path d="M215 802 228 810 230 830 221 848 215 873 202 898 195 927 184 954 171 980 158 1005 147 1024 132 1020 131 997 144 973 151 947 164 920 174 893 184 865 195 838Z" />
                  <path d="M332 725 354 714 377 719 390 734 379 751 357 758 338 750Z" />
                  <path d="M392 754 414 744 432 756 430 778 414 794 397 785Z" />
                  <path d="M454 766 467 772 474 793 471 823 463 846 453 827 451 800Z" />
                  <path d="M480 813 501 809 520 819 521 834 501 842 485 834Z" />
                  <path d="M535 741 554 729 571 741 578 763 568 786 549 795 537 779Z" />
                  <path d="M421 1000 449 984 476 990 500 1007 523 1001 549 1014 572 1006 597 1017 619 1009 647 1024 674 1018 700 1037 727 1044 745 1064 738 1091 750 1115 739 1142 720 1160 701 1184 675 1197 652 1225 626 1238 597 1224 571 1230 547 1214 523 1221 496 1206 475 1186 451 1181 434 1158 416 1138 408 1112 414 1083 404 1059Z" />
                  <path d="M365 1164 381 1158 396 1171 391 1190 373 1198 359 1185Z" />
                </g>
              </svg>
            ) : (
              <img
                src={MAP_IMAGE_URL}
                alt="Silhouette map of the Philippine archipelago"
                onError={() => setMapAssetFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                style={pickMode ? { filter: "brightness(1.3)" } : undefined}
              />
            )}
          {pickMode && onPickCoordinates && (
            <button
              type="button"
              onClick={pickMapCoordinates}
              aria-label="Choose disaster coordinates on the Philippine map"
              className={`absolute inset-0 z-10 bg-transparent ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
            />
          )}
          {!pickMode && mapReports.map((disaster) => {
            const coordinates = getCoordinates(disaster);
            if (!coordinates) return null;
            const point = projectLatLngToSvg(coordinates.latitude, coordinates.longitude, MAP_WIDTH, MAP_HEIGHT);
            const selected = selectedDisaster?.id === disaster.id;
            return (
              <button
                key={disaster.id}
                onClick={(event) => {
                  const now = Date.now();
                  const previousClick = lastPinClickRef.current;
                  if (event.detail >= 2 || (previousClick?.disasterId === disaster.id && now - previousClick.timestamp <= 500)) {
                    lastPinClickRef.current = null;
                    onOpenDisaster(disaster, "disaster");
                    return;
                  }
                  lastPinClickRef.current = { disasterId: disaster.id, timestamp: now };
                  onSelectDisaster(disaster);
                }}
                onDoubleClick={() => {
                  if (lastPinClickRef.current?.disasterId !== disaster.id) return;
                  lastPinClickRef.current = null;
                  onOpenDisaster(disaster, "disaster");
                }}
                aria-label={`Select ${disaster.title}, ${disaster.severity}, ${disaster.cityMunicipality}; double-click to open Disaster Watch`}
                className={`group absolute z-20 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white shadow-lg transition-transform hover:z-30 hover:scale-125 focus-visible:z-30 focus-visible:outline-white ${isDragging ? "cursor-grabbing" : "cursor-pointer"} ${SEVERITY_PIN[disaster.severity]} ${disaster.stateOfCalamity ? "calamity-pin ring-2 ring-red-300/70" : "ring-2"} ${selected ? "ring-4 ring-amber-300" : ""}`}
                style={{ left: `${(point.x / MAP_WIDTH) * 100}%`, top: `${(point.y / MAP_HEIGHT) * 100}%` }}
              >
                <MapPin className="h-4 w-4 text-white" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg border border-amber-400/60 bg-slate-950/95 px-2.5 py-1 text-xs font-semibold !text-white opacity-0 shadow-lg transition-all duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  {disaster.title}
                </span>
              </button>
            );
          })}
            {pickMode && pickedCoordinates && (() => {
              const point = projectLatLngToSvg(pickedCoordinates.latitude, pickedCoordinates.longitude, MAP_WIDTH, MAP_HEIGHT);
              return (
                <span
                  aria-label={`Selected coordinates ${pickedCoordinates.latitude.toFixed(5)}, ${pickedCoordinates.longitude.toFixed(5)}`}
                  className="pointer-events-none absolute z-20 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#DC2626] ring-4 ring-red-300/60"
                  style={{ left: `${(point.x / MAP_WIDTH) * 100}%`, top: `${(point.y / MAP_HEIGHT) * 100}%` }}
                />
              );
            })()}
          </div>
        </div>

        {pickMode && (
            <p className="border-t border-[#E5DEC9] px-4 py-3 text-xs text-[#475569]">
            Select a point on the map to set the report coordinates. Confirm the location before saving.
          </p>
        )}

        <div className={`grid grid-cols-2 gap-2 border-t p-3 sm:grid-cols-4 sm:p-4 ${pickMode ? "border-[#E5DEC9]" : "border-white/10"}`}>
          {GROUPS.map((group) => {
            const count = group === "all"
              ? countReports.length
              : countReports.filter((disaster) =>
                disaster.islandGroup === group || getIslandGroupForRegion(disaster.region) === group,
              ).length;
            const label = group === "all" ? "All Philippines" : group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => selectIslandGroup(group)}
                aria-pressed={selectedIslandGroup === group}
                className={`min-h-11 rounded-lg border px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 ${pickMode
                  ? selectedIslandGroup === group
                    ? "border-[#B83A14]/50 bg-[#B83A14]/10 text-[#7C2D12]"
                    : "border-[#CBD5E1] bg-white/70 text-[#334155] hover:border-[#B83A14]/40 hover:bg-white"
                  : selectedIslandGroup === group
                    ? "border-orange-300 bg-orange-500/15 text-orange-100 shadow-[0_0_20px_rgba(249,115,22,0.12)]"
                    : "border-white/20 bg-white/5 text-white hover:border-orange-200/30 hover:bg-white/10"}`}
              >
                <span className="block text-xs font-semibold">{label}</span>
                <span className={`mt-0.5 block text-[9px] ${selectedIslandGroup === group ? "text-orange-100/80" : "text-slate-300"}`}>
                  {count} report{count === 1 ? "" : "s"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className={`rounded-2xl border p-5 shadow-xl ${pickMode ? "border-[#E5DEC9] bg-[#FAF6EE] text-[#0F172A]" : "border-white/10 bg-[#111B2B] text-white"}`}>
        {selectedDisaster ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[9px] uppercase tracking-widest text-slate-400">
                  {selectedDisaster.id} · {selectedDisaster.disasterType}
                </span>
                <h3 className="mt-1 font-display text-xl font-bold text-white">At-a-Glance · {selectedDisaster.title}</h3>
              </div>
              {selectedDisaster.stateOfCalamity && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-300/30 bg-red-300/10 px-2.5 py-1 text-[9px] font-bold text-red-200">
                  <Siren className="h-3 w-3 animate-pulse-dot" />{calamityDeclarationLabel}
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
                <div><p className="text-[9px] uppercase tracking-wide text-slate-400">Funds needed / gap</p><p className="mt-1 font-mono text-sm font-bold text-white">{formatPhp(Math.max(0, campaignTarget - fundedPhp), { compact: true })}</p></div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-white">Tracked campaign progress</p>
                  <span className="font-mono text-[10px] text-slate-400">{relatedFamilies.length} linked households</span>
                </div>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Tracked progress ${progress.toFixed(1)} percent: household allocations, public and donor contributions, remaining shortfall`}>
                  <span className="h-full bg-sky-400 transition-[width] duration-700" style={{ width: `${householdShare}%` }} title={`Household allocations: ${formatPhp(householdFunding)}`} />
                  <span className="h-full bg-emerald-400 transition-[width] duration-700" style={{ width: `${publicShare}%` }} title={`Public and donor contributions: ${formatPhp(campaignDonations)}`} />
                  <span className="h-full bg-orange-300/30 transition-[width] duration-700" style={{ width: `${shortfallShare}%` }} title={`Remaining shortfall: ${formatPhp(Math.max(0, campaignTarget - fundedPhp))}`} />
                </div>
                <p className="mt-1 flex justify-between text-[10px] text-slate-300">
                  <span>{formatPhp(fundedPhp)} tracked locally</span>
                  <span>{progress.toFixed(1)}% of verified target need</span>
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[9px] leading-snug text-slate-300">
                  <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />Household allocations<br /><strong className="font-mono tabular-nums text-white">{formatPhp(householdFunding, { compact: true })}</strong></span>
                  <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />Public &amp; donor<br /><strong className="font-mono tabular-nums text-white">{formatPhp(campaignDonations, { compact: true })}</strong></span>
                  <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-orange-300/50" />Remaining shortfall<br /><strong className="font-mono tabular-nums text-white">{formatPhp(Math.max(0, campaignTarget - fundedPhp), { compact: true })}</strong></span>
                </div>
                <div className="mt-2 flex flex-wrap gap-3">
                  {relatedFamilies.length > 0 && selectionDestination !== "families" && (
                    <button
                      type="button"
                      onClick={() => onOpenDisaster(selectedDisaster, "families")}
                      className="text-[10px] font-semibold text-orange-200 underline underline-offset-2"
                    >
                      View family registry
                    </button>
                  )}
                  {selectionDestination === "families" && (
                    <button
                      type="button"
                      onClick={() => onOpenDisaster(selectedDisaster, "families")}
                      className="rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-300/20"
                    >
                      Open Affected Families →
                    </button>
                  )}
                  {selectionDestination === "ledger" && (
                    <button
                      type="button"
                      onClick={() => onOpenDisaster(selectedDisaster, "ledger")}
                      className="rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-300/20"
                    >
                      Open Public Ledger →
                    </button>
                  )}
                  {selectedDisaster.status !== "Pending" && selectedDisaster.status !== "Rejected" && selectedDisaster.status !== "Closed" && (
                    <Link to={`/donate?disaster=${encodeURIComponent(selectedDisaster.id)}`} className="text-[10px] font-semibold text-emerald-300 underline underline-offset-2">Support this disaster campaign</Link>
                  )}
                  <button type="button" onClick={() => onOpenDisaster(selectedDisaster, "disaster")} className="text-[10px] font-semibold text-white underline underline-offset-2">Open Disaster Watch →</button>
                </div>
              </div>
              {selectedDisaster.stateOfCalamity && (
                <div className="rounded-lg border border-red-200/20 bg-red-200/5 p-3">
                  <p className="flex items-center gap-1 font-semibold text-red-100"><ShieldCheck className="h-3.5 w-3.5" />{calamityDeclarationLabel}</p>
                  <p className="mt-1 text-[10px] text-slate-300">{selectedDisaster.calamityDeclarationRef || "Declaration reference not supplied"}{selectedDisaster.calamityDeclaredDate ? ` · ${selectedDisaster.calamityDeclaredDate}` : ""}</p>
                </div>
              )}
              <p className="border-t border-white/10 pt-3 text-[10px] text-slate-400">
                Submitted by {selectedDisaster.submittedByLgu.replace(/LGU/gi, "Government")}{selectedDisaster.verifiedBy ? ` · Verified by ${selectedDisaster.verifiedBy}` : ""}
              </p>
              <p className="text-[10px] font-semibold text-slate-300">Last updated: {formatTimestamp(selectedDisaster.lastUpdatedAt)}</p>
            </div>
          </>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
            <MapPin className={`h-7 w-7 ${pickMode ? "text-[#B83A14]" : "text-slate-400"}`} />
            <h3 className={`mt-3 font-display text-lg font-bold ${pickMode ? "text-[#0F172A]" : "text-white"}`}>{pickMode ? "Choose a map location" : "Select a disaster pin"}</h3>
            <p className={`mt-1 max-w-xs text-xs leading-relaxed ${pickMode ? "text-[#475569]" : "text-slate-300"}`}>
              {pickMode ? "Click the map to set exact coordinates for the report." : "Select a pin for an at-a-glance summary. Double-click a pin to open its Disaster Watch."}
            </p>
          </div>
        )}
      </aside>
    </section>
  );
}
