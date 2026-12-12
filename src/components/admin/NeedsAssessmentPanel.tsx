import { useMemo, useState, type FormEvent } from "react";
import { Activity, ClipboardCheck, Save } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { NeedsPriorityBadge } from "../NeedsPriorityBadge";
import type { NeedsAssessment, NeedsAssessmentRatings } from "../../types";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel, NEEDS_PRIORITY_LABELS } from "../../lib/needsAssessment";
import { formatPhilippineLocation } from "../../data/philippineLocations";
import { notifyToast } from "../../lib/toast";
import { HouseholdCompositionFields } from "../families/HouseholdCompositionFields";
import { DEFAULT_HOUSEHOLD_COMPOSITION, type HouseholdComposition } from "../families/householdComposition";
import { ReliefPlanSummary } from "../families/ReliefPlanSummary";
import { calculateReliefAllocation } from "../../utils/reliefAllocation";
import { normalizeUrgencyValue } from "../../lib/urgency";
import { useSystemGovernance } from "../../context/SystemGovernanceContext";

type RatingInputs = { [Key in keyof NeedsAssessmentRatings]: number | null };

const RATING_SCALE = [
  { value: 1, label: "1" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
] as const;

const RATING_TONES = [
  { selected: "border-emerald-600 bg-emerald-50 text-emerald-950 shadow-lg", idle: "border-slate-300 bg-white text-[#0F172A] hover:bg-emerald-50", accent: "bg-emerald-50 border-2 border-emerald-600 text-emerald-950", caret: "border-emerald-600 bg-emerald-50" },
  { selected: "border-sky-600 bg-sky-50 text-sky-950 shadow-lg", idle: "border-slate-300 bg-white text-[#0F172A] hover:bg-sky-50", accent: "bg-sky-50 border-2 border-sky-600 text-sky-950", caret: "border-sky-600 bg-sky-50" },
  { selected: "border-amber-600 bg-amber-50 text-amber-950 shadow-lg", idle: "border-slate-300 bg-white text-[#0F172A] hover:bg-amber-50", accent: "bg-amber-50 border-2 border-amber-600 text-amber-950", caret: "border-amber-600 bg-amber-50" },
  { selected: "border-orange-600 bg-orange-50 text-orange-950 shadow-lg", idle: "border-slate-300 bg-white text-[#0F172A] hover:bg-orange-50", accent: "bg-orange-50 border-2 border-orange-600 text-orange-950", caret: "border-orange-600 bg-orange-50" },
  { selected: "border-red-600 bg-red-50 text-red-950 shadow-lg", idle: "border-slate-300 bg-white text-[#0F172A] hover:bg-red-50", accent: "bg-red-50 border-2 border-red-600 text-red-950", caret: "border-red-600 bg-red-50" },
] as const;

const FACTORS: {
  key: keyof NeedsAssessmentRatings;
  letter: string;
  title: string;
  weight: string;
  description: string;
  rubric: { classification: string; criteria: string }[];
}[] = [
  {
    key: "propertyDamage",
    letter: "A",
    title: "Property Damage",
    weight: "40%",
    description: "Assess the extent of physical damage to the household's property and structural components.",
    rubric: [
      { classification: "No Visible Damage", criteria: "No observable damage to the roof, walls, windows, doors, or other property components." },
      { classification: "Minor Damage", criteria: "Minor cracks, dents, broken windows, or slight roof damage. Property remains generally usable." },
      { classification: "Moderate Damage", criteria: "Noticeable wall cracks, partially damaged roofing, or several damaged components. Some areas may require repairs before use." },
      { classification: "Major Damage", criteria: "Extensive damage to roofing, walls, or structural components. Property may be partially or entirely uninhabitable." },
      { classification: "Severe Destruction", criteria: "Extensive structural destruction or collapse. Property is uninhabitable and may require reconstruction." },
    ],
  },
  {
    key: "basicNeedsUrgency",
    letter: "B",
    title: "Urgency of Basic Needs",
    weight: "30%",
    description: "Assess access to safe shelter, food, drinking water, and essential supplies.",
    rubric: [
      { classification: "No Urgent Need", criteria: "All basic needs, including food, clean drinking water, safe shelter, and essential supplies, are adequately met." },
      { classification: "Minor Shortage", criteria: "Minor shortages of certain basic necessities exist, but the household maintains sufficient access to essential resources." },
      { classification: "Moderate Need", criteria: "Some essential needs, such as food, drinking water, or supplies, remain unmet and require assistance." },
      { classification: "High Urgency", criteria: "Several basic needs are urgently unmet, significantly affecting the household's daily living conditions." },
      { classification: "Critical Need", criteria: "The household lacks access to essential necessities and safe shelter, requiring immediate assistance." },
    ],
  },
  {
    key: "householdVulnerability",
    letter: "C",
    title: "Household Vulnerability",
    weight: "20%",
    description: "Consider dependents and additional support needs, such as young children, older adults, pregnant women, or persons with disabilities.",
    rubric: [
      { classification: "No Additional Vulnerability", criteria: "No household members require additional support due to age, disability, or other special needs." },
      { classification: "Low Vulnerability", criteria: "One household member requires minor additional support or assistance." },
      { classification: "Moderate Vulnerability", criteria: "The household includes a dependent, such as a young child or older adult, who requires regular assistance or medication." },
      { classification: "High Vulnerability", criteria: "Multiple dependents require assistance, or one household member has significant support needs." },
      { classification: "Critical Vulnerability", criteria: "Multiple highly vulnerable members or individuals with urgent care needs are present, such as infants, high-risk pregnant women, or persons with severe disabilities." },
    ],
  },
  {
    key: "livelihoodLoss",
    letter: "D",
    title: "Livelihood Loss",
    weight: "10%",
    description: "Assess the loss of income, employment, tools, or livelihood sources.",
    rubric: [
      { classification: "No Livelihood Loss", criteria: "No loss of income or livelihood is experienced. Regular sources of income remain unaffected." },
      { classification: "Minor Livelihood Loss", criteria: "Minor income reduction occurs, but the household's primary livelihood remains operational." },
      { classification: "Moderate Livelihood Loss", criteria: "Noticeable income loss or temporary interruption of employment or livelihood activities occurs." },
      { classification: "Major Livelihood Loss", criteria: "The primary livelihood is severely affected or temporarily unavailable, resulting in significant income disruption." },
      { classification: "Severe Livelihood Loss", criteria: "Complete loss of livelihood or income sources occurs, leaving the household without a reliable means of earning." },
    ],
  },
];

const EMPTY_RATINGS: RatingInputs = {
  propertyDamage: null,
  basicNeedsUrgency: null,
  householdVulnerability: null,
  livelihoodLoss: null,
};

function makeAssessmentId(): string {
  return `assessment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isComplete(ratings: RatingInputs): ratings is NeedsAssessmentRatings {
  return FACTORS.every(({ key }) => ratings[key] !== null);
}

export function NeedsAssessmentPanel() {
  const { user } = useAuth();
  const { simulatedOffline, isOnline } = useSystemGovernance();
  const { families, assessments, recordNeedsAssessment, updateFamily } = useFamilyRegistry();
  const [familySearch, setFamilySearch] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [barangay, setBarangay] = useState("");
  const [ratings, setRatings] = useState<RatingInputs>(EMPTY_RATINGS);
  const [observations, setObservations] = useState("");
  const [composition, setComposition] = useState<HouseholdComposition>(DEFAULT_HOUSEHOLD_COMPOSITION);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const assessorRole = user?.role === "super_admin"
    ? "super_admin"
    : user?.role === "lgu" && user.verificationStatus === "verified"
      ? "lgu"
      : null;
  const filteredFamilies = useMemo(() => {
    const query = familySearch.trim().toLowerCase();
    return families.filter((family) =>
      !query
      || family.id.toLowerCase().includes(query)
      || `${family.barangay} ${family.cityMunicipality ?? ""} ${family.province ?? ""} ${family.region ?? ""}`.toLowerCase().includes(query),
    );
  }, [families, familySearch]);
  const registeredSelection = families.find((family) => family.id.toUpperCase() === familyId.toUpperCase());
  const completeRatings = isComplete(ratings)
    ? {
        propertyDamage: ratings.propertyDamage,
        basicNeedsUrgency: ratings.basicNeedsUrgency,
        householdVulnerability: ratings.householdVulnerability,
        livelihoodLoss: ratings.livelihoodLoss,
      }
    : null;
  const weightedScore = completeRatings ? calculateWeightedNeedsScore(completeRatings) : null;
  const selectedWeight = FACTORS.reduce((total, factor) => total + (ratings[factor.key] === null ? 0 : Number.parseInt(factor.weight, 10) / 100), 0);
  const previewScore = weightedScore ?? (selectedWeight > 0
    ? Number((FACTORS.reduce((total, factor) => total + (ratings[factor.key] ?? 0) * (Number.parseInt(factor.weight, 10) / 100), 0) / selectedWeight).toFixed(2))
    : null);
  const previewPriority = previewScore === null ? null : getNeedsPriorityLevel(previewScore);
  const previewPlan = weightedScore !== null && registeredSelection
    ? calculateReliefAllocation({ score: weightedScore, ...composition })
    : null;
  const orderedAssessments = [...assessments].sort(
    (first, second) => new Date(second.assessedAt).getTime() - new Date(first.assessedAt).getTime(),
  );

  function chooseFamily(nextFamilyId: string) {
    setFamilyId(nextFamilyId);
    const selected = families.find((family) => family.id === nextFamilyId);
    setBarangay(selected?.barangay ?? "");
    setComposition(selected ? {
      members: selected.members,
      householdSize: selected.householdSize,
      infantsToddlers: selected.infantsToddlers,
      seniors: selected.seniors,
      pwds: selected.pwds,
      femaleCount: selected.femaleCount,
      pregnantCount: selected.pregnantCount,
    } : DEFAULT_HOUSEHOLD_COMPOSITION);
    setError(null);
    setConfirmation(null);
  }

  function enterFamilyId(value: string) {
    const nextFamilyId = value.trim().toUpperCase();
    setFamilyId(nextFamilyId);
    const selected = families.find((family) => family.id.toUpperCase() === nextFamilyId);
    setBarangay(selected?.barangay ?? "");
    setComposition(selected ? {
      members: selected.members,
      householdSize: selected.householdSize,
      infantsToddlers: selected.infantsToddlers,
      seniors: selected.seniors,
      pwds: selected.pwds,
      femaleCount: selected.femaleCount,
      pregnantCount: selected.pregnantCount,
    } : DEFAULT_HOUSEHOLD_COMPOSITION);
    setError(null);
    setConfirmation(null);
  }

  async function submitAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConfirmation(null);
    if (!assessorRole || !user) {
      setError("Only verified coordinating agency personnel or the System Administrator can submit assessments.");
      return;
    }
    if (!completeRatings) {
      setError("Rate all four household needs factors before saving.");
      return;
    }

    const weightedScoreForAssessment = calculateWeightedNeedsScore(completeRatings);
    const assessment: NeedsAssessment = {
      id: makeAssessmentId(),
      familyId: familyId.trim().toUpperCase(),
      barangay: barangay.trim(),
      assessorName: user.name,
      assessorRole,
      assessedAt: new Date().toISOString(),
      ratings: completeRatings,
      weightedScore: weightedScoreForAssessment,
      priorityLevel: getNeedsPriorityLevel(weightedScoreForAssessment),
      ...composition,
      observations: observations.trim() || "N/A",
      assessedByAgency: user.agency ?? (user.role === "super_admin" ? "NDRRMC / OCD" : "LGU"),
    };

    try {
      await recordNeedsAssessment(assessment);
      const message = simulatedOffline || !isOnline
        ? `Assessment for ${assessment.familyId} added to the Pending Offline Queue.`
        : `Assessment saved for ${assessment.familyId}.`;
      setConfirmation(message);
      notifyToast(message);
      setRatings(EMPTY_RATINGS);
      setObservations("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The assessment could not be saved.");
    }
  }

  if (!assessorRole || !user) {
    return (
      <div className="rounded-lg border border-alert-500/30 bg-alert-500/5 p-4 text-sm text-alert-700" role="alert">
        Needs assessments are restricted to verified coordinating agency personnel and the System Administrator.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-ink-950">Digital Weighted Needs Assessment</h2>
        <p className="mt-1 text-sm text-khaki-700">Rate household needs using the weighted criteria. Scores and assessment history are saved to this browser’s family registry.</p>
      </div>

      <form onSubmit={submitAssessment} className="space-y-6">
        <section className="space-y-4 rounded-xl border border-paper-300 bg-white/70 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:p-5">
          <div>
            <h3 className="font-semibold text-ink-950">Part I: Household Information</h3>
            <p className="mt-1 text-xs text-khaki-600">Select a registered family or enter a Family ID manually.</p>
          </div>
          <label className="block text-xs font-medium text-ink-950">
            Search registered families
            <input
              type="search"
              value={familySearch}
              onChange={(event) => setFamilySearch(event.target.value)}
              placeholder="Search by Family ID or Philippine location"
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-ink-950">
            Registered family
            <select
              value={registeredSelection?.id ?? ""}
              onChange={(event) => chooseFamily(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            >
              <option value="">Choose a family (or enter an ID below)</option>
              {filteredFamilies.map((family) => (
                <option key={family.id} value={family.id}>{family.id} · {formatPhilippineLocation({ ...family, barangay: family.barangay })}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink-950">
              Family ID
              <input
                required
                value={familyId}
                onChange={(event) => enterFamilyId(event.target.value)}
                placeholder="e.g. FAM-0422"
                className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink-950">
              Barangay / Location
              <input
                required
                value={barangay}
                onChange={(event) => setBarangay(event.target.value)}
                placeholder="Barangay or location"
                className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <HouseholdCompositionFields value={composition} onChange={setComposition} />
          <div className="rounded-lg border border-verified-500/20 bg-verified-500/5 px-3 py-2 text-xs text-khaki-700">
            <span className="font-semibold text-ink-950">Assessing Authorized Agencies:</span> {user.name}
            <span className="ml-1">({assessorRole === "lgu" ? "Verified Authorized Agencies" : "System Administrator"})</span>
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <h3 className="font-semibold text-ink-950">Part II: Household Needs Rating</h3>
            <p className="mt-1 text-xs text-khaki-600">Select one rating from 1–5 for each factor. The official classification and criteria appear below the selected rating.</p>
          </div>
          {FACTORS.map((factor) => (
            <fieldset key={factor.key} className="rounded-xl border border-paper-300 bg-white/70 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:p-5">
              <legend className="px-1 text-sm font-semibold text-ink-950">
                {factor.letter}. {factor.title} ({factor.weight})
              </legend>
              <p className="mb-4 text-xs leading-relaxed text-khaki-700">{factor.description}</p>
              <div className="grid grid-cols-5 gap-2">
                {RATING_SCALE.map((scale) => (
                  <button
                    key={scale.value}
                    type="button"
                    aria-label={`${factor.title}: rating ${scale.value}`}
                    aria-pressed={ratings[factor.key] === scale.value}
                    onClick={() => {
                      setRatings((current) => ({ ...current, [factor.key]: scale.value }));
                      setError(null);
                    }}
                    className={`min-h-12 rounded-lg border px-1 py-2 text-center transition-all duration-200 hover:-translate-y-0.5 sm:min-h-14 ${
                      ratings[factor.key] === scale.value
                        ? RATING_TONES[scale.value - 1].selected
                        : `bg-paper-50 ${RATING_TONES[scale.value - 1].idle}`
                    }`}
                  >
                    <span className="block text-base font-bold">{scale.value}</span>
                    <span className={`mt-0.5 block text-[9px] font-semibold leading-tight ${ratings[factor.key] === scale.value ? "" : "text-[#334155]"}`}>{scale.value === 1 ? "Minimal" : scale.value === 5 ? "Critical" : scale.value === 4 ? "High" : scale.value === 3 ? "Moderate" : "Low"}</span>
                  </button>
                ))}
              </div>
              {ratings[factor.key] === null ? (
                <p className="mt-3 rounded-lg border border-dashed border-paper-300 px-3 py-3 text-xs text-khaki-600">
                  Select a rating (1–5) above to view its official assessment criteria
                </p>
              ) : (
                <div key={`${factor.key}-${ratings[factor.key]}`} className={`relative mt-3 animate-rise-in rounded-xl border px-4 py-3 ${RATING_TONES[ratings[factor.key]! - 1].accent}`}>
                  <span
                    aria-hidden="true"
                    className={`absolute -top-2 h-3.5 w-3.5 rotate-45 border-l border-t ${RATING_TONES[ratings[factor.key]! - 1].caret}`}
                    style={{ left: `${(ratings[factor.key]! - 0.5) * 20}%` }}
                  />
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold">
                      {ratings[factor.key]}
                    </span>
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-wider ${ratings[factor.key] === 1 ? "text-emerald-800" : ratings[factor.key] === 2 ? "text-sky-800" : ratings[factor.key] === 3 ? "text-amber-800" : ratings[factor.key] === 4 ? "text-orange-800" : "text-red-800"}`}>Classification</p>
                      <h4 className="mt-0.5 text-sm font-bold font-medium">{factor.rubric[ratings[factor.key]! - 1].classification}</h4>
                      <p className="mt-1 text-xs font-medium leading-relaxed">{factor.rubric[ratings[factor.key]! - 1].criteria}</p>
                    </div>
                  </div>
                </div>
              )}
            </fieldset>
          ))}
        </section>

        <section className="space-y-4 rounded-xl border border-paper-300 bg-white/70 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:p-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-signal-600" />
            <h3 className="font-semibold text-ink-950">Part III: Live Weighted Score Preview</h3>
          </div>
          <div data-contrast-surface="dark" className="rounded-xl border border-ink-800/10 bg-gradient-to-br from-ink-950 to-ink-800 p-4 text-paper-50 shadow-inner sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-paper-300">Weighted formula</p>
            <p className="mt-1 font-mono text-xs font-semibold tracking-wide text-signal-400 sm:text-sm">0.40A + 0.30B + 0.20C + 0.10D</p>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-paper-300">Weighted score {weightedScore === null && previewScore !== null ? "· provisional" : ""}</p>
                <p className="mt-1 font-mono-num text-3xl font-bold tabular-nums" aria-live="polite">
                  {previewScore === null ? "—" : previewScore.toFixed(2)}
                  <span className="ml-1 text-sm font-medium text-paper-300">/ 5.00</span>
                </p>
              </div>
              {previewScore !== null && previewPriority && <NeedsPriorityBadge score={previewScore} level={previewPriority} />}
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-[width] duration-500 ease-out"
                style={{ width: `${previewScore === null ? 0 : ((previewScore - 1) / 4) * 100}%` }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-paper-200 sm:grid-cols-4">
              {FACTORS.map((factor) => (
                <span key={factor.key} className="rounded-lg border border-white/25 bg-slate-800/80 px-2 py-1.5 font-mono !text-white font-semibold">
                  {factor.weight} {factor.letter}: {ratings[factor.key] ?? "—"}
                </span>
              ))}
            </div>
            {previewScore !== null && weightedScore === null && (
              <p className="mt-2 text-[10px] text-paper-300">Provisional average of selected factors; complete A–D for the final weighted score.</p>
            )}
          </div>
          <div className="grid gap-1 text-xs text-khaki-600 sm:grid-cols-2">
            {(["very_high", "high", "moderate", "low"] as const).map((level, index) => {
              const ranges = ["4.00–5.00", "3.00–3.99", "2.00–2.99", "1.00–1.99"];
              return <span key={level}>{ranges[index]} · {NEEDS_PRIORITY_LABELS[level]}</span>;
            })}
          </div>
          {previewPlan && registeredSelection && (
            <section className="space-y-3 rounded-xl border border-verified-500/30 bg-white p-4">
              <ReliefPlanSummary plan={previewPlan} />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateFamily({
                    ...registeredSelection,
                    ...composition,
                    urgency: normalizeUrgencyValue(previewPlan.priorityLabel),
                    needs: previewPlan.items,
                    });
                    setConfirmation(`Standard ${previewPlan.waveLabel} allocation saved for ${registeredSelection.id}.`);
                    notifyToast(`Standard tier allocation saved for ${registeredSelection.id}.`);
                  } catch (saveError) {
                    const message = saveError instanceof Error ? saveError.message : "The allocation could not be saved.";
                    setError(message);
                    notifyToast(message, "error");
                  }
                }}
                className="rounded-full border border-verified-500/40 px-3 py-1.5 text-xs font-semibold text-verified-700 hover:bg-verified-500/10"
              >
                Auto-Fill Standard Tier Allocation
              </button>
            </section>
          )}
          <label className="block text-xs font-medium text-ink-950">
            Observations / Concerns / Supporting Evidence
            <textarea
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              rows={4}
              placeholder="Add field observations, concerns, or supporting evidence"
              className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={!familyId.trim() || !barangay.trim() || !completeRatings}
            className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Save assessment
          </button>
          {error && <p role="alert" className="text-sm text-alert-600">{error}</p>}
          {confirmation && <p role="status" className="text-sm text-verified-700">{confirmation}</p>}
        </section>
      </form>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-signal-600" />
          <h3 className="font-semibold text-ink-950">Assessment History</h3>
          <span className="font-mono text-xs text-khaki-600">{orderedAssessments.length}</span>
        </div>
        {orderedAssessments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-paper-300 p-4 text-sm text-khaki-600">No assessments have been saved yet.</p>
        ) : (
          <div className="space-y-3">
            {orderedAssessments.map((assessment) => {
              const family = families.find((record) => record.id.toUpperCase() === assessment.familyId.toUpperCase());
              const location = family
                ? formatPhilippineLocation({ ...family, barangay: family.barangay })
                : assessment.barangay;
              return (
              <article key={assessment.id} className="rounded-lg border border-paper-300 bg-white/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-ink-950">{assessment.familyId} · {location}</h4>
                    <p className="mt-1 text-[11px] text-khaki-600">
                      Assessed by {assessment.assessorName} ({assessment.assessorRole === "lgu" ? "Authorized Agencies" : "System Administrator"}) · {new Date(assessment.assessedAt).toLocaleString()}
                    </p>
                  </div>
                  <NeedsPriorityBadge score={assessment.weightedScore} level={assessment.priorityLevel} />
                </div>
                <p className="mt-2 text-[11px] text-khaki-700">
                  A {assessment.ratings.propertyDamage} · B {assessment.ratings.basicNeedsUrgency} · C {assessment.ratings.householdVulnerability} · D {assessment.ratings.livelihoodLoss}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-xs text-ink-950">{assessment.observations}</p>
              </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
