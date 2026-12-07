import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { AlertTriangle, Check, Clock3, FileImage, MapPin, Send, ShieldCheck, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useDisasters } from "../context/DisasterContext";
import { compressEvidenceImage } from "../lib/imageStorage";
import { formatPhp } from "../lib/format";
import { notifyToast } from "../lib/toast";
import { getCityCoordinates } from "../data/psgcLocations";
import { PsgcLocationPicker, type PsgcLocationSelection } from "./PsgcLocationPicker";
import { PhilippinesDisasterMap } from "./PhilippinesDisasterMap";
import { URGENCY_LEVELS } from "../lib/urgency";
import { AGENCY_TYPES, type AgencyType, type DisasterReport, type DisasterStatus, type DisasterType, type IslandGroup, type StoredEvidenceImage, type UrgencyLevel } from "../types";

const DISASTER_TYPES: DisasterType[] = [
  "Typhoon",
  "Flood",
  "Earthquake",
  "Volcanic Activity",
  "Landslide",
  "Fire",
  "Drought",
];

const STATUS_TONE: Record<DisasterStatus, string> = {
  Pending: "border-signal-500/30 bg-signal-500/10 text-signal-700",
  Verified: "border-verified-500/30 bg-verified-500/10 text-verified-700",
  Rejected: "border-alert-500/30 bg-alert-500/10 text-alert-700",
  "Active Response": "border-alert-500/30 bg-alert-500/10 text-alert-700",
  Recovery: "border-khaki-500/30 bg-khaki-500/10 text-khaki-700",
  Closed: "border-paper-400 bg-paper-100 text-khaki-600",
};

const SEVERITY_TONE: Record<UrgencyLevel, string> = {
  "Very High Priority": "border-red-600/30 bg-red-50 text-red-700",
  "High Priority": "border-orange-200 bg-orange-50 text-orange-700",
  "Moderate Priority": "border-amber-300/50 bg-amber-50 text-amber-700",
  "Low Priority": "border-emerald-200 bg-emerald-50 text-emerald-700",
};

function availableTransitions(status: DisasterStatus): DisasterStatus[] {
  if (status === "Pending") return ["Verified", "Rejected"];
  if (status === "Verified") return ["Active Response"];
  if (status === "Active Response") return ["Recovery"];
  if (status === "Recovery") return ["Closed"];
  return [];
}

function formatTimestamp(value: string): string {
  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function DisasterManagementPanel() {
  const { user } = useAuth();
  const { disasters, submitDisasterReport, transitionDisaster, appendSituationUpdate } = useDisasters();
  const [title, setTitle] = useState("");
  const [disasterType, setDisasterType] = useState<DisasterType>("Typhoon");
  const [reportedByAgency, setReportedByAgency] = useState<AgencyType>("LGU");
  const [location, setLocation] = useState<PsgcLocationSelection>({
    islandGroup: "Luzon",
    region: "",
    province: "",
    cityMunicipality: "",
    barangay: "",
  });
  const [barangays, setBarangays] = useState("");
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [severity, setSeverity] = useState<UrgencyLevel>("Moderate Priority");
  const [stateOfCalamity, setStateOfCalamity] = useState(false);
  const [calamityDeclarationRef, setCalamityDeclarationRef] = useState("");
  const [calamityDeclaredDate, setCalamityDeclaredDate] = useState("");
  const [estimatedImpactPhp, setEstimatedImpactPhp] = useState(0);
  const [lguCalamityFundPhp, setLguCalamityFundPhp] = useState(0);
  const [totalVerifiedNeedPhp, setTotalVerifiedNeedPhp] = useState(0);
  const [affectedFamiliesCount, setAffectedFamiliesCount] = useState(0);
  const [impactSummary, setImpactSummary] = useState("");
  const [supportingDocuments, setSupportingDocuments] = useState<StoredEvidenceImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [updates, setUpdates] = useState<Record<string, string>>({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isSuperAdmin = user?.role === "super_admin";

  const sortedDisasters = useMemo(
    () => [...disasters].sort((first, second) =>
      new Date(second.lastUpdatedAt).getTime() - new Date(first.lastUpdatedAt).getTime(),
    ),
    [disasters],
  );

  async function handleDocumentUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const compressed = await Promise.all(files.map(compressEvidenceImage));
      setSupportingDocuments((current) => [...current, ...compressed]);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The supporting image could not be compressed.");
    } finally {
      setUploading(false);
    }
  }

  function removeDocument(index: number) {
    setSupportingDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function updateLocation(nextLocation: PsgcLocationSelection) {
    setLocation(nextLocation);
    setCoordinates(getCityCoordinates(nextLocation.cityMunicipality, nextLocation.province) ?? null);
  }

  function resetForm() {
    setTitle("");
    setDisasterType("Typhoon");
    setReportedByAgency("LGU");
    setLocation({ islandGroup: "Luzon", region: "", province: "", cityMunicipality: "", barangay: "" });
    setBarangays("");
    setCoordinates(null);
    setSeverity("Moderate Priority");
    setStateOfCalamity(false);
    setCalamityDeclarationRef("");
    setCalamityDeclaredDate("");
    setEstimatedImpactPhp(0);
    setLguCalamityFundPhp(0);
    setTotalVerifiedNeedPhp(0);
    setAffectedFamiliesCount(0);
    setImpactSummary("");
    setSupportingDocuments([]);
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      if (!coordinates) throw new Error("Choose the exact incident location on the map before submitting.");
      const affectedBarangays = [location.barangay, ...barangays.split(",")]
        .map((barangay) => barangay.trim())
        .filter((barangay, index, list) => Boolean(barangay) && list.indexOf(barangay) === index);
      await submitDisasterReport({
        title,
        disasterType,
        reportedByAgency,
        islandGroup: location.islandGroup as IslandGroup,
        region: location.region,
        province: location.province,
        cityMunicipality: location.cityMunicipality,
        barangaysAffected: affectedBarangays,
        regionPsgcCode: location.regionPsgcCode,
        provincePsgcCode: location.provincePsgcCode,
        cityPsgcCode: location.cityPsgcCode,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        severity,
        stateOfCalamity,
        calamityDeclarationRef: stateOfCalamity ? calamityDeclarationRef : "",
        calamityDeclaredDate: stateOfCalamity ? calamityDeclaredDate : "",
        estimatedImpactPhp,
        lguCalamityFundPhp,
        totalVerifiedNeedPhp,
        impactSummary,
        affectedFamiliesCount,
        supportingDocuments,
      });
      setFeedback("Disaster report submitted to the verification queue.");
      notifyToast("Disaster report submitted to the verification queue.");
      resetForm();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The disaster report could not be saved.");
    }
  }

  async function changeStatus(disaster: DisasterReport, status: DisasterStatus) {
    setError(null);
    setFeedback(null);
    setBusyReportId(disaster.id);
    try {
      await transitionDisaster(disaster.id, status);
      setFeedback(`${disaster.id} moved to ${status}.`);
      notifyToast(`${disaster.id} status updated to ${status}.`);
    } catch (transitionError) {
      setError(transitionError instanceof Error ? transitionError.message : "The status could not be changed.");
    } finally {
      setBusyReportId(null);
    }
  }

  async function addSituationUpdate(disasterId: string) {
    setError(null);
    setFeedback(null);
    setBusyReportId(disasterId);
    try {
      await appendSituationUpdate(disasterId, updates[disasterId] ?? "");
      setUpdates((current) => ({ ...current, [disasterId]: "" }));
      setFeedback(`${disasterId} situation update added.`);
      notifyToast(`${disasterId} situation update added.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "The situation update could not be saved.");
    } finally {
      setBusyReportId(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <span className="font-mono text-[10px] uppercase tracking-widest text-signal-700">Nationwide coordination</span>
        <h2 className="mt-1 font-display text-xl font-bold text-ink-950">Disaster Management</h2>
        <p className="mt-1 text-xs leading-relaxed text-khaki-700">
          The System Administrator creates and pins reports; verified agency officers review the queue and append operational updates through recovery.
          Seed records are illustrative and are not official emergency alerts.
        </p>
        <p className="mt-2 text-[11px] text-khaki-600">Submitting as {user?.agency ?? "NDRRMC / OCD"} · {user?.officeName ?? user?.name ?? "authorized reviewer"}.</p>
      </header>

      {(feedback || error) && (
        <p role={error ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-xs ${error ? "border-alert-500/30 bg-alert-500/5 text-alert-700" : "border-verified-500/30 bg-verified-500/5 text-verified-700"}`}>
          {error ?? feedback}
        </p>
      )}

      {isSuperAdmin ? <form onSubmit={submitReport} className="space-y-4 rounded-xl border border-paper-300 bg-paper-100/70 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-alert-500/10 p-2 text-alert-700"><AlertTriangle className="h-4 w-4" /></div>
          <div>
            <h3 className="text-sm font-bold text-ink-950">Submit Disaster Report</h3>
            <p className="mt-1 text-[11px] text-khaki-600">New reports enter the Pending queue and are not presented as verified alerts.</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-ink-950 sm:col-span-2">Report title
            <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. River flooding in the northern barangays" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-medium text-ink-950">Disaster type
            <select value={disasterType} onChange={(event) => setDisasterType(event.target.value as DisasterType)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">
              {DISASTER_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-950">Severity
            <select value={severity} onChange={(event) => setSeverity(event.target.value as UrgencyLevel)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">
              {URGENCY_LEVELS.map((level) => <option key={level}>{level}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-950">Reporting agency
            <select value={reportedByAgency} onChange={(event) => setReportedByAgency(event.target.value as AgencyType)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">
              {AGENCY_TYPES.map((agency) => <option key={agency} value={agency}>{agency}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2">
            <PsgcLocationPicker value={location} onChange={updateLocation} required />
            <label className="mt-3 block text-xs font-medium text-ink-950">Additional affected barangays <span className="font-normal text-khaki-600">(comma-separated)</span>
              <input value={barangays} onChange={(event) => setBarangays(event.target.value)} placeholder="Add other barangays if applicable" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
            </label>
            <p className="mt-1 text-[10px] text-khaki-600">The selected barangay and any additional names are saved with the report.</p>
          </div>
          <label className="text-xs font-medium text-ink-950">Estimated impact (PHP)
            <input type="number" min={0} required value={estimatedImpactPhp} onChange={(event) => setEstimatedImpactPhp(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-medium text-ink-950">LGU calamity fund (PHP)
            <input type="number" min={0} value={lguCalamityFundPhp} onChange={(event) => setLguCalamityFundPhp(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-medium text-ink-950">Total verified needs (PHP)
            <input type="number" min={0} value={totalVerifiedNeedPhp} onChange={(event) => setTotalVerifiedNeedPhp(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-medium text-ink-950">Affected families
            <input type="number" min={0} step={1} required value={affectedFamiliesCount} onChange={(event) => setAffectedFamiliesCount(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-medium text-ink-950 sm:col-span-2">Impact summary
            <textarea required rows={3} value={impactSummary} onChange={(event) => setImpactSummary(event.target.value)} className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm" />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink-950">Exact incident coordinates</p>
            <p className={`font-mono text-[10px] ${coordinates ? "text-[#0F172A]" : "text-[#475569]"}`}>
              {coordinates ? `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}` : "Choose a map location"}
            </p>
          </div>
          <PhilippinesDisasterMap
            disasters={[]}
            selectedDisaster={null}
            selectedIslandGroup={location.islandGroup}
            onSelectDisaster={() => undefined}
            onOpenDisaster={() => undefined}
            onSelectIslandGroup={() => undefined}
            pickedCoordinates={coordinates}
            onPickCoordinates={setCoordinates}
            pickMode
          />
        </div>

        <div className="rounded-lg border border-paper-300 bg-paper-50 p-3">
          <label className="flex items-start gap-2 text-xs font-medium text-ink-950">
            <input type="checkbox" checked={stateOfCalamity} onChange={(event) => setStateOfCalamity(event.target.checked)} className="mt-0.5 accent-alert-600" />
            <span>Area is under a declared State of Calamity</span>
          </label>
          {stateOfCalamity && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-ink-950">Proclamation / resolution reference
                <input value={calamityDeclarationRef} onChange={(event) => setCalamityDeclarationRef(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-ink-950">Declaration date
                <input type="date" value={calamityDeclaredDate} onChange={(event) => setCalamityDeclaredDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm" />
              </label>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-950">Supporting document images <span className="font-normal text-khaki-600">(photos or scans)</span>
            <input type="file" accept="image/*" multiple disabled={uploading} onChange={handleDocumentUpload} className="mt-1.5 block w-full text-xs text-khaki-700 file:mr-3 file:rounded-full file:border-0 file:bg-ink-950 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-paper-50 disabled:opacity-50" />
          </label>
          <p className="mt-1 text-[10px] text-khaki-600">Images are compressed in-browser before storage. Upload scans as JPEG, PNG, or WebP images.</p>
          {uploading && <p className="mt-2 text-xs text-signal-700">Compressing selected images…</p>}
          {supportingDocuments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {supportingDocuments.map((document, index) => (
                <span key={`${document.fileName}-${index}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-paper-300 bg-white px-2.5 py-1 text-[10px] text-khaki-700">
                  <FileImage className="h-3 w-3 shrink-0" />
                  <span className="max-w-40 truncate">{document.fileName}</span>
                  <button type="button" onClick={() => removeDocument(index)} aria-label={`Remove ${document.fileName}`} className="text-alert-600"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
        <button type="submit" disabled={uploading} className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-xs font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50">
          <Send className="h-3.5 w-3.5" /> Submit for verification
        </button>
      </form> : (
        <div data-contrast-surface="dark" className="rounded-xl border border-white/10 bg-[#111B2B] p-4 text-sm !text-slate-100 font-medium">
          Disaster creation and incident-coordinate pinning are restricted to the System Administrator. Verified coordinating agency officers can review reports and post situation updates.
        </div>
      )}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-ink-950">Verification &amp; Lifecycle Queue</h3>
            <p className="mt-1 text-[11px] text-khaki-600">Review submissions and append timestamped situation reports.</p>
          </div>
          <span className="rounded-full bg-paper-200 px-2.5 py-1 font-mono text-[10px] text-khaki-700">{disasters.length} reports</span>
        </div>
        {sortedDisasters.map((disaster) => {
          const transitions = availableTransitions(disaster.status);
          const isBusy = busyReportId === disaster.id;
          return (
            <article key={disaster.id} className="rounded-xl border border-paper-300 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-khaki-500">{disaster.id}</span>
                    {disaster.isSeedData && <span className="rounded-full bg-paper-200 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-khaki-600">Illustrative scenario</span>}
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_TONE[disaster.status]}`}>{disaster.status}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_TONE[disaster.severity]}`}>{disaster.severity}</span>
                    {disaster.stateOfCalamity && <span className="rounded-full border border-alert-500/30 bg-alert-500/10 px-2 py-0.5 text-[10px] font-semibold text-alert-700">State of Calamity</span>}
                  </div>
                  <h4 className="mt-2 font-display text-base font-bold text-ink-950">{disaster.title}</h4>
                  <p className="mt-1 flex items-center gap-1 text-xs text-khaki-700"><MapPin className="h-3 w-3" />{disaster.cityMunicipality}, {disaster.province} · {disaster.region} · {disaster.islandGroup}</p>
                </div>
                <div className="text-right text-[10px] text-khaki-600">
                  <p>Reported by {disaster.reportedByAgency ?? "LGU"} · {disaster.submittedByLgu}</p>
                  {disaster.verifiedBy && <p className="mt-1 inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Verified by {disaster.verifiedByAgencies?.join(", ") || "reviewing agency"} · {disaster.verifiedBy}</p>}
                  <p className="mt-1 inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> Updated {formatTimestamp(disaster.lastUpdatedAt)}</p>
                </div>
              </div>

              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                <p><span className="font-semibold text-ink-950">Affected barangays:</span> <span className="text-khaki-700">{disaster.barangaysAffected.join(", ")}</span></p>
                <p><span className="font-semibold text-ink-950">Impact:</span> <span className="text-khaki-700">{formatPhp(disaster.estimatedImpactPhp)} · {disaster.affectedFamiliesCount.toLocaleString("en-PH")} families</span></p>
                <p className="sm:col-span-2 text-khaki-700">{disaster.impactSummary}</p>
                {disaster.stateOfCalamity && (
                  <p className="sm:col-span-2 text-khaki-700">
                    Declaration: {disaster.calamityDeclarationRef || "Reference not supplied"}
                    {disaster.calamityDeclaredDate ? ` · ${disaster.calamityDeclaredDate}` : ""}
                  </p>
                )}
              </div>

              {disaster.supportingDocuments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {disaster.supportingDocuments.map((document, index) => (
                    <a key={`${document.fileName}-${index}`} href={document.dataUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-paper-300 px-2.5 py-1 text-[10px] font-medium text-signal-700 hover:bg-paper-100">
                      <FileImage className="h-3 w-3" /> {document.fileName}
                    </a>
                  ))}
                </div>
              )}

              {transitions.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-paper-200 pt-3">
                  {transitions.map((status) => (
                    <button key={status} type="button" disabled={isBusy} onClick={() => void changeStatus(disaster, status)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-semibold disabled:opacity-50 ${status === "Rejected" ? "border border-alert-500/30 text-alert-700 hover:bg-alert-500/5" : "bg-verified-600 text-white hover:bg-verified-700"}`}>
                      {status === "Rejected" ? <X className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                      {status === "Verified" ? "Verify report" : status === "Rejected" ? "Reject report" : status === "Active Response" ? "Begin active response" : status === "Recovery" ? "Move to recovery" : "Close report"}
                    </button>
                  ))}
                </div>
              )}

              {disaster.status !== "Rejected" && disaster.status !== "Closed" && (
                <div className="mt-4 border-t border-paper-200 pt-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-khaki-600">Append situation update
                    <textarea rows={2} value={updates[disaster.id] ?? ""} onChange={(event) => setUpdates((current) => ({ ...current, [disaster.id]: event.target.value }))} placeholder="New verified information, response activity, or recovery progress…" className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-xs font-normal normal-case tracking-normal text-ink-950" />
                  </label>
                  <button type="button" disabled={isBusy || !(updates[disaster.id] ?? "").trim()} onClick={() => void addSituationUpdate(disaster.id)} className="mt-2 inline-flex items-center gap-1 rounded-full border border-ink-900 px-3 py-1.5 text-[10px] font-semibold text-ink-950 hover:bg-paper-100 disabled:opacity-40">
                    <Send className="h-3 w-3" /> Add update
                  </button>
                </div>
              )}

              {disaster.updatesLog.length > 0 && (
                <details className="mt-3 border-t border-paper-200 pt-3">
                  <summary className="cursor-pointer text-[10px] font-semibold text-khaki-700">Situation log · {disaster.updatesLog.length} updates</summary>
                  <ol className="mt-2 space-y-2">
                    {[...disaster.updatesLog].reverse().slice(0, 5).map((entry) => (
                      <li key={entry.id} className="border-l-2 border-signal-500/40 pl-2.5">
                        <p className="text-[11px] text-ink-950">{entry.summary}</p>
                        <p className="mt-0.5 text-[9px] text-khaki-500">{entry.updatedBy} · {formatTimestamp(entry.timestamp)} · {entry.changedFields.join(", ")}</p>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
