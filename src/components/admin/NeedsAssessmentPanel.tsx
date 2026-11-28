import { useMemo, useState, type FormEvent } from "react";
import { ClipboardCheck, Save } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { NeedsPriorityBadge } from "../NeedsPriorityBadge";
import type { NeedsAssessment, NeedsAssessmentRatings } from "../../types";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel, NEEDS_PRIORITY_LABELS } from "../../lib/needsAssessment";
import { formatPhilippineLocation } from "../../data/philippineLocations";

type RatingInputs = { [Key in keyof NeedsAssessmentRatings]: number | null };

const RATING_SCALE = [
  { value: 1, label: "Minimal Need" },
  { value: 2, label: "Low Need" },
  { value: 3, label: "Moderate Need" },
  { value: 4, label: "High Need" },
  { value: 5, label: "Critical Need" },
] as const;

const FACTORS: {
  key: keyof NeedsAssessmentRatings;
  letter: string;
  title: string;
  weight: string;
  description: string;
}[] = [
  {
    key: "propertyDamage",
    letter: "D",
    title: "Property Damage",
    weight: "40%",
    description: "Assess structural damage to the home and essential property.",
  },
  {
    key: "basicNeedsUrgency",
    letter: "U",
    title: "Urgency of Basic Needs",
    weight: "30%",
    description: "Assess immediate access to safe shelter, food, drinking water, and essential supplies.",
  },
  {
    key: "householdVulnerability",
    letter: "V",
    title: "Household Vulnerability",
    weight: "20%",
    description: "Account for dependents requiring extra support (young children, senior citizens, pregnant women, or PWDs).",
  },
  {
    key: "livelihoodLoss",
    letter: "L",
    title: "Livelihood Loss",
    weight: "10%",
    description: "Assess loss of income, employment, tools, or primary livelihood sources.",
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
  const { families, assessments, recordNeedsAssessment } = useFamilyRegistry();
  const [familySearch, setFamilySearch] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [barangay, setBarangay] = useState("");
  const [ratings, setRatings] = useState<RatingInputs>(EMPTY_RATINGS);
  const [observations, setObservations] = useState("");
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
  const priorityLevel = weightedScore === null ? null : getNeedsPriorityLevel(weightedScore);
  const orderedAssessments = [...assessments].sort(
    (first, second) => new Date(second.assessedAt).getTime() - new Date(first.assessedAt).getTime(),
  );

  function chooseFamily(nextFamilyId: string) {
    setFamilyId(nextFamilyId);
    const selected = families.find((family) => family.id === nextFamilyId);
    setBarangay(selected?.barangay ?? "");
    setError(null);
    setConfirmation(null);
  }

  function enterFamilyId(value: string) {
    const nextFamilyId = value.trim().toUpperCase();
    setFamilyId(nextFamilyId);
    const selected = families.find((family) => family.id.toUpperCase() === nextFamilyId);
    setBarangay(selected?.barangay ?? "");
    setError(null);
    setConfirmation(null);
  }

  function submitAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConfirmation(null);
    if (!assessorRole || !user) {
      setError("Only verified LGU Personnel or the Super Admin can submit assessments.");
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
      observations: observations.trim() || "N/A",
    };

    try {
      recordNeedsAssessment(assessment);
      setConfirmation(`Assessment saved for ${assessment.familyId}.`);
      setRatings(EMPTY_RATINGS);
      setObservations("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The assessment could not be saved.");
    }
  }

  if (!assessorRole || !user) {
    return (
      <div className="rounded-lg border border-alert-500/30 bg-alert-500/5 p-4 text-sm text-alert-700" role="alert">
        Needs assessments are restricted to verified LGU Personnel and the Super Admin.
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
        <section className="space-y-4 rounded-lg border border-paper-300 bg-white/60 p-4">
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
          <div className="rounded-lg border border-verified-500/20 bg-verified-500/5 px-3 py-2 text-xs text-khaki-700">
            <span className="font-semibold text-ink-950">Assessing LGU Personnel:</span> {user.name}
            <span className="ml-1">({assessorRole === "lgu" ? "Verified LGU Personnel" : "Super Admin"})</span>
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <h3 className="font-semibold text-ink-950">Part II: Household Needs Rating</h3>
            <p className="mt-1 text-xs text-khaki-600">Choose one score for each factor: 1 Minimal Need · 2 Low Need · 3 Moderate Need · 4 High Need · 5 Critical Need.</p>
          </div>
          {FACTORS.map((factor) => (
            <fieldset key={factor.key} className="rounded-lg border border-paper-300 bg-white/60 p-4">
              <legend className="px-1 text-sm font-semibold text-ink-950">
                {factor.title} ({factor.letter} — {factor.weight} Weight)
              </legend>
              <p className="mb-3 text-xs leading-relaxed text-khaki-700">{factor.description}</p>
              <div className="grid grid-cols-5 gap-2">
                {RATING_SCALE.map((scale) => (
                  <button
                    key={scale.value}
                    type="button"
                    aria-label={`${factor.title}: ${scale.value}, ${scale.label}`}
                    aria-pressed={ratings[factor.key] === scale.value}
                    onClick={() => {
                      setRatings((current) => ({ ...current, [factor.key]: scale.value }));
                      setError(null);
                    }}
                    className={`min-h-16 rounded-lg border px-1 py-2 text-center transition-colors ${
                      ratings[factor.key] === scale.value
                        ? "border-ink-950 bg-ink-950 text-paper-50"
                        : "border-paper-300 bg-paper-50 text-ink-950 hover:border-signal-500"
                    }`}
                  >
                    <span className="block text-sm font-bold">{scale.value}</span>
                    <span className="mt-0.5 block text-[9px] leading-tight">{scale.label}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </section>

        <section className="space-y-4 rounded-lg border border-paper-300 bg-white/60 p-4">
          <h3 className="font-semibold text-ink-950">Part III: Automated Score & Priority</h3>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-khaki-700">Weighted Score:</span>
            <span className="font-mono text-lg font-bold text-ink-950">{weightedScore === null ? "Rate all factors" : weightedScore.toFixed(2)}</span>
            {weightedScore !== null && priorityLevel && (
              <NeedsPriorityBadge score={weightedScore} level={priorityLevel} />
            )}
          </div>
          <div className="grid gap-1 text-xs text-khaki-600 sm:grid-cols-2">
            {(["very_high", "high", "moderate", "low"] as const).map((level, index) => {
              const ranges = ["4.00–5.00", "3.00–3.99", "2.00–2.99", "1.00–1.99"];
              return <span key={level}>{ranges[index]} · {NEEDS_PRIORITY_LABELS[level]}</span>;
            })}
          </div>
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
                      Assessed by {assessment.assessorName} ({assessment.assessorRole === "lgu" ? "LGU Personnel" : "Super Admin"}) · {new Date(assessment.assessedAt).toLocaleString()}
                    </p>
                  </div>
                  <NeedsPriorityBadge score={assessment.weightedScore} level={assessment.priorityLevel} />
                </div>
                <p className="mt-2 text-[11px] text-khaki-700">
                  D {assessment.ratings.propertyDamage} · U {assessment.ratings.basicNeedsUrgency} · V {assessment.ratings.householdVulnerability} · L {assessment.ratings.livelihoodLoss}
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
