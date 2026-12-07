import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ClipboardList, LifeBuoy, MapPin, MessageCircle, Phone, ShieldAlert } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useHelpRequests } from "../context/HelpRequestContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { getFamilyTotalCostPhp } from "../data/mockData";
import { formatPhilippineLocation } from "../data/philippineLocations";
import { formatPhp } from "../lib/format";
import { getHelpRequestReasonLabel, HELP_REQUEST_REASONS, type HelpRequestReason } from "../types";
import { Badge } from "../components/ui/Badge";
import { StampBadge } from "../components/ui/StampBadge";
import { BeneficiaryClaimPanel } from "../components/relief/BeneficiaryClaimPanel";
import { FamilyMessageThread } from "../components/messages/FamilyMessageThread";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";
import { notifyToast } from "../lib/toast";
import { getFamilyReliefAllocation } from "../utils/reliefAllocation";
import { ReliefPlanSummary } from "../components/families/ReliefPlanSummary";

const REQUEST_REASONS = Object.keys(HELP_REQUEST_REASONS) as HelpRequestReason[];

export default function HelpPage() {
  const { user } = useAuth();
  const { requests, addRequest } = useHelpRequests();
  const { families, assessments, reliefAllocations } = useFamilyRegistry();
  const [familyId, setFamilyId] = useState(user?.role === "family" ? user.familyId ?? "" : "");
  const [requestType, setRequestType] = useState<HelpRequestReason>(REQUEST_REASONS[0]);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [location, setLocation] = useState<PsgcLocationSelection>({
    islandGroup: user?.islandGroup ?? "all",
    region: user?.region ?? "",
    province: user?.province ?? "",
    cityMunicipality: user?.cityMunicipality ?? "",
    barangay: user?.barangay ?? "",
    regionPsgcCode: user?.regionPsgcCode,
    provincePsgcCode: user?.provincePsgcCode,
    cityPsgcCode: user?.cityPsgcCode,
    barangayPsgcCode: user?.barangayPsgcCode,
  });
  const [locationError, setLocationError] = useState<string | null>(null);
  const signedInAsFamily = user?.role === "family";
  if (!signedInAsFamily) {
    return <Navigate to="/login" state={{ from: "/help", prompt: "registered_household" }} replace />;
  }
  const familyRecord = families.find((family) => family.id === familyId.trim().toUpperCase());
  const messageFamilyId = signedInAsFamily
    ? user.familyId
    : !user
      ? familyRecord?.id
      : undefined;
  const messageFamilyRecord = messageFamilyId
    ? families.find((family) => family.id.toUpperCase() === messageFamilyId.toUpperCase())
    : undefined;
  const normalizedFamilyId = familyRecord?.id.toUpperCase();
  const latestFamilyAssessment = normalizedFamilyId
    ? assessments
      .filter((assessment) => assessment.familyId.toUpperCase() === normalizedFamilyId)
      .sort((first, second) => new Date(second.assessedAt).getTime() - new Date(first.assessedAt).getTime())[0]
    : undefined;
  const latestFamilyAllocation = normalizedFamilyId
    ? reliefAllocations
      .filter((allocation) => allocation.familyId.toUpperCase() === normalizedFamilyId)
      .sort((first, second) => new Date(second.allocatedAt).getTime() - new Date(first.allocatedAt).getTime())[0]
    : undefined;
  const familyProgressSteps = familyRecord ? [
    {
      label: "Request Submitted",
      complete: requests.some((request) => request.familyId.trim().toUpperCase() === familyRecord.id.toUpperCase()),
    },
    { label: "Verified by LGU / DSWD", complete: familyRecord.verificationStatus === "verified" },
    { label: "Priority Assessed", complete: Boolean(latestFamilyAssessment ?? familyRecord.latestNeedsAssessment) },
    {
      label: "Relief Dispatched",
      complete: Boolean(latestFamilyAllocation)
        || familyRecord.deliveryStatus === "in_transit"
        || familyRecord.deliveryStatus === "delivered"
        || familyRecord.deliveryStatus === "claimed_verified",
    },
    {
      label: "Delivered",
      complete: familyRecord.deliveryStatus === "delivered"
        || familyRecord.deliveryStatus === "claimed_verified"
        || latestFamilyAllocation?.status === "claimed_verified",
    },
  ] : [];
  const completedFamilySteps = familyProgressSteps.filter((step) => step.complete).length;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    const requestLocation = familyRecord
      ? {
        islandGroup: familyRecord.islandGroup,
        region: familyRecord.region,
        province: familyRecord.province,
        cityMunicipality: familyRecord.cityMunicipality,
        barangay: familyRecord.barangay,
        regionPsgcCode: familyRecord.regionPsgcCode,
        provincePsgcCode: familyRecord.provincePsgcCode,
        cityPsgcCode: familyRecord.cityPsgcCode,
        barangayPsgcCode: familyRecord.barangayPsgcCode,
      }
      : location;
    if (!requestLocation.region || !requestLocation.province || !requestLocation.cityMunicipality || !requestLocation.barangay) {
      setLocationError("Select your island group, region, province, city/municipality, and barangay so the request can be routed.");
      return;
    }
    setLocationError(null);
    const request = addRequest({
      familyId: familyId.trim().toUpperCase() || "Unassigned",
      requesterName: user?.name || "Unidentified household",
      requestType,
      message: message.trim(),
      ...requestLocation,
      islandGroup: requestLocation.islandGroup === "all" ? undefined : requestLocation.islandGroup,
    });
    setSubmitted(request.id);
    notifyToast(`Help request submitted. Tracking ID: ${request.id}.`);
    setMessage("");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <section>
          <span className="font-mono text-[11px] uppercase tracking-widest text-amber-300">Family support desk</span>
          <h1 className="mt-2 max-w-2xl font-display text-4xl font-bold text-ink-950">Help should be easy to ask for.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200">
            Families anywhere in the Philippines can check their assistance record or contact their respective local LGU / DRRMO. Include your region, city or municipality, and barangay so your request can be routed. You do not need a wallet to ask for help.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
              <LifeBuoy className="h-5 w-5 text-alert-500" />
              <h2 className="mt-3 text-sm font-semibold text-ink-950">Need assistance?</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">Send a request and include your barangay so the team can route it.</p>
            </div>
            <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
              <ClipboardList className="h-5 w-5 text-signal-600" />
              <h2 className="mt-3 text-sm font-semibold text-ink-950">Track your record</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">Sign in as an affected family to see registered needs and delivery status.</p>
            </div>
            <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
              <ShieldAlert className="h-5 w-5 text-verified-600" />
              <h2 className="mt-3 text-sm font-semibold text-ink-950">Urgent danger</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">For immediate safety risks, contact your barangay emergency desk first.</p>
            </div>
          </div>

          {signedInAsFamily && (
            <section className="mt-8 rounded-xl border border-verified-500/40 bg-verified-500/5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300">Family access active</span>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink-950">Welcome, {user.name}</h2>
                  <p className="mt-1 text-xs text-slate-200">Enter your privacy-friendly family ID to view the record shared with the response team.</p>
                </div>
                <Badge tone="verified">Signed in</Badge>
              </div>
              <label className="mt-4 block text-xs font-medium text-ink-950">
                Family ID
                <input value={familyId} onChange={(event) => setFamilyId(event.target.value)} placeholder="e.g. FAM-0422" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 font-mono text-sm uppercase focus:border-verified-500 sm:max-w-xs" />
              </label>
              {familyId && !familyRecord && <p className="mt-2 text-xs text-rose-300">We could not find that family record. Check the ID on your registration slip or send a request below.</p>}
              {familyRecord && <div className="mt-4 border-t border-verified-500/20 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="font-mono text-sm font-semibold text-white">{familyRecord.alias}</span><span className="ml-2 inline-flex items-start gap-1 text-xs text-slate-300"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{formatPhilippineLocation({ ...familyRecord, barangay: familyRecord.barangay })}</span></div>
                  <StampBadge label={familyRecord.deliveryStatus === "claimed_verified" ? "Claimed & Verified" : familyRecord.deliveryStatus === "in_transit" ? "In transit" : familyRecord.deliveryStatus === "delivered" ? "Delivered" : "Pending"} tone={familyRecord.deliveryStatus === "delivered" || familyRecord.deliveryStatus === "claimed_verified" ? "verified" : familyRecord.deliveryStatus === "in_transit" ? "transit" : "pending"} />
                </div>
                <p className={`mt-2 text-xs font-semibold ${familyRecord.verificationStatus === "verified" ? "text-emerald-300" : "text-rose-300"}`}>
                  {familyRecord.verificationStatus === "verified"
                    ? "Verified — eligible for relief allocation."
                    : familyRecord.verificationStatus === "rejected"
                      ? "Verification rejected — contact the response team for follow-up."
                      : "Pending on-site inspection — not yet eligible for relief allocation."}
                </p>
                <section className="mt-4 rounded-lg border border-paper-300 bg-paper-100 p-4" aria-label="Assistance progress">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink-950">Assistance progress</h3>
                    <span className="font-mono text-xs tabular-nums text-slate-300">{completedFamilySteps} of 5 steps complete</span>
                  </div>
                  <div
                    className="mt-3 h-2 overflow-hidden rounded-full bg-paper-200"
                    role="progressbar"
                    aria-label="Assistance progress"
                    aria-valuemin={0}
                    aria-valuemax={5}
                    aria-valuenow={completedFamilySteps}
                  >
                    <div className="h-full rounded-full bg-verified-500 transition-all duration-500" style={{ width: `${completedFamilySteps * 20}%` }} />
                  </div>
                  <ol className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                    {familyProgressSteps.map((step, index) => (
                      <li key={step.label} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${step.complete ? "border-verified-500/30 bg-verified-500/5 text-emerald-300" : "border-paper-300 bg-paper-50 text-slate-200"}`}>
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-current font-mono text-xs tabular-nums">
                          {step.complete ? <CheckCircle2 className="h-4 w-4 spring-pop" /> : index + 1}
                        </span>
                        {step.label}
                      </li>
                    ))}
                  </ol>
                  {!familyProgressSteps[0]?.complete && <p className="mt-3 text-xs leading-relaxed text-slate-300">Submit a help request below to start tracking this assistance journey.</p>}
                </section>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-paper-50 p-3"><span className="block text-[10px] uppercase tracking-widest text-slate-300">Registered needs</span><span className="mt-1 block text-sm font-semibold text-white">{familyRecord.needs.length} items</span></div>
                  <div className="rounded-lg bg-paper-50 p-3"><span className="block text-[10px] uppercase tracking-widest text-slate-300">Assistance value</span><span className="mt-1 block font-mono text-sm font-semibold text-white">{getFamilyTotalCostPhp(familyRecord) > 0 ? formatPhp(getFamilyTotalCostPhp(familyRecord)) : "TBD"}</span></div>
                </div>
                <div className="mt-4 rounded-lg border border-paper-300 bg-white p-3">
                  <ReliefPlanSummary plan={getFamilyReliefAllocation(familyRecord)} contentsLabel="View Kit Contents" darkSurface />
                </div>
              </div>}
            </section>
          )}
          {!user && (
            <section className="mt-8 rounded-xl border border-paper-300 bg-paper-50 p-5 shadow-sm transition-all duration-200 hover:shadow-lg">
              <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300">Family access</span>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-950">Open a family support thread</h2>
              <p className="mt-1 text-xs text-slate-200">Enter your registered Family ID to message the response team. Sign in as that family for private account access.</p>
              <label className="mt-3 block text-xs font-medium text-ink-950">
                Family ID
                <input value={familyId} onChange={(event) => setFamilyId(event.target.value)} placeholder="e.g. FAM-0422" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-mono text-sm uppercase sm:max-w-xs" />
              </label>
              {familyId && !familyRecord && <p className="mt-2 text-xs text-rose-300">No registered household matches that Family ID.</p>}
              {familyRecord && <p className="mt-2 text-xs font-semibold text-emerald-300">{familyRecord.id} · {formatPhilippineLocation({ ...familyRecord, barangay: familyRecord.barangay })} thread available.</p>}
            </section>
          )}
          {signedInAsFamily && <BeneficiaryClaimPanel />}
          {messageFamilyRecord && <div className="dark-surface-card"><FamilyMessageThread familyId={messageFamilyRecord.id} /></div>}
        </section>

        <aside className="dark-surface-card w-full max-w-full min-w-0 box-border rounded-xl border border-slate-700 bg-[#0F172A] p-6 shadow-sm transition-all duration-200 hover:shadow-lg">
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><MessageCircle className="h-4 w-4 text-alert-500" /> Send a help request</div>
          <p className="mt-2 text-xs leading-relaxed text-slate-200">Your request receives a tracking ID and is saved in this browser for coordination with the relevant local LGU / DRRMO response team.</p>
          {submitted ? (
            <div className="mt-6 rounded-lg border border-verified-500/40 bg-verified-500/8 p-4">
              <CheckCircle2 className="h-5 w-5 text-verified-600" />
              <h2 className="mt-2 text-sm font-semibold text-white">Request submitted</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">Tracking ID: <span className="font-mono font-semibold text-white">{submitted}</span>. Keep this ID for follow-up with your local barangay or LGU desk.</p>
              <p className="mt-2 text-xs text-slate-200">Reason: <span className="font-semibold text-white">{getHelpRequestReasonLabel(requestType)}</span></p>
              <p className="mt-3 text-xs font-semibold text-emerald-300">{requests.filter((request) => request.status !== "resolved").length} open request(s) in this browser</p>
              <button type="button" onClick={() => setSubmitted(null)} className="mt-4 text-xs font-semibold text-emerald-300 underline underline-offset-2">Send another request</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {!signedInAsFamily && <label className="block text-xs font-medium text-slate-100">Family ID or name used at registration<span className="relative mt-1.5 block"><ClipboardList className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-khaki-500" /><input value={familyId} onChange={(event) => setFamilyId(event.target.value)} placeholder="e.g. FAM-0422" className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm focus:border-signal-500" /></span></label>}
              {familyRecord ? (
                <p className="rounded-lg border border-paper-300 bg-white px-3 py-2 text-xs text-slate-200">
                  Request location: <strong className="text-white">{formatPhilippineLocation({ ...familyRecord, barangay: familyRecord.barangay })}</strong>
                </p>
              ) : (
                <div>
                  <p className="mb-2 text-xs font-medium text-slate-100">Your location for local LGU / DRRMO routing</p>
                  <PsgcLocationPicker value={location} onChange={setLocation} allowAll />
                </div>
              )}
              {locationError && <p role="alert" className="text-xs text-rose-300">{locationError}</p>}
              <label className="block text-xs font-medium text-slate-100">What is the reason for your request?
                <select value={requestType} onChange={(event) => setRequestType(event.target.value as HelpRequestReason)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-white focus:border-signal-500">
                  {REQUEST_REASONS.map((reason) => (
                    <option key={reason} value={reason} className="text-white">{HELP_REQUEST_REASONS[reason].label} — {HELP_REQUEST_REASONS[reason].description}</option>
                  ))}
                </select>
                <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-300">{HELP_REQUEST_REASONS[requestType].description}</span>
              </label>
              <label className="block text-xs font-medium text-slate-100">Message<span className="mt-1.5 block"><textarea required value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell us what happened and where you are staying..." rows={5} className="w-full resize-none rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:border-signal-500" style={{ backgroundColor: "#0f172a", color: "#ffffff", WebkitTextFillColor: "#ffffff", caretColor: "#fbbf24" }} /></span></label>
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#C2410C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C]">Submit request <ArrowRight className="h-4 w-4" /></button>
            </form>
          )}
          <div className="mt-6 border-t border-paper-200 pt-4">
            <span className="font-mono text-[10px] uppercase tracking-widest text-white">Other ways to reach the desk</span>
            <div className="mt-3 space-y-2 text-xs text-slate-200"><a href="tel:911" className="flex items-center gap-2 hover:text-rose-300"><Phone className="h-4 w-4 text-alert-500" /> Call 911 for immediate danger</a><span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-signal-600" /> Visit your barangay help desk</span></div>
          </div>
          {!signedInAsFamily && <Link to="/login" state={{ from: "/help" }} className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200">Sign in as an affected family <ArrowRight className="h-3.5 w-3.5" /></Link>}
        </aside>
      </div>
    </div>
  );
}
