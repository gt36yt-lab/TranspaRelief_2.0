import {
  AGENCY_TYPES,
  type AgencyType,
  type Family,
  type NeedsAssessment,
  type NeedsAssessmentRatings,
} from "../types";
import { calculateWeightedNeedsScore, getNeedsPriorityLevel } from "./needsAssessment";
import { normalizeUrgencyValue } from "./urgency";

function isValidRatings(ratings: NeedsAssessmentRatings | undefined): ratings is NeedsAssessmentRatings {
  if (!ratings) return false;
  return [
    ratings.propertyDamage,
    ratings.basicNeedsUrgency,
    ratings.householdVulnerability,
    ratings.livelihoodLoss,
  ].every((score) => Number.isInteger(score) && score >= 1 && score <= 5);
}

function getDefaultRatings(family: Family): NeedsAssessmentRatings {
  const urgency = normalizeUrgencyValue(family.urgency);
  const vulnerableMembers = family.infantsToddlers + family.seniors + family.pwds
    + family.pregnantCount;

  if (urgency === "Very High Priority") {
    return {
      propertyDamage: 5,
      basicNeedsUrgency: 5,
      householdVulnerability: vulnerableMembers > 1 ? 5 : vulnerableMembers === 1 ? 4 : 3,
      livelihoodLoss: 4,
    };
  }
  if (urgency === "High Priority") {
    return {
      propertyDamage: 4,
      basicNeedsUrgency: 4,
      householdVulnerability: vulnerableMembers > 0 ? 3 : 2,
      livelihoodLoss: 3,
    };
  }
  if (urgency === "Moderate Priority") {
    return {
      propertyDamage: 3,
      basicNeedsUrgency: 3,
      householdVulnerability: vulnerableMembers > 0 ? 3 : 2,
      livelihoodLoss: 2,
    };
  }
  return {
    propertyDamage: 2,
    basicNeedsUrgency: 2,
    householdVulnerability: vulnerableMembers > 1 ? 2 : 1,
    livelihoodLoss: 1,
  };
}

function getCoVerifiedAgencies(assessor: AgencyType): AgencyType[] {
  return AGENCY_TYPES.filter((agency) => agency !== assessor).slice(0, 2);
}

export function getFamilyVulnerabilityNote(family: Family): string {
  const existingNote = family.vulnerabilityNote?.trim();
  if (existingNote) return existingNote;

  const details = [
    family.infantsToddlers > 0
      ? `${family.infantsToddlers} infant/toddler${family.infantsToddlers === 1 ? "" : "s"}`
      : "",
    family.seniors > 0
      ? `${family.seniors} senior citizen${family.seniors === 1 ? "" : "s"}`
      : "",
    family.pwds > 0 ? `${family.pwds} PWD member${family.pwds === 1 ? "" : "s"}` : "",
    family.pregnantCount > 0
      ? `${family.pregnantCount} pregnant/lactating mother${family.pregnantCount === 1 ? "" : "s"}`
      : "",
  ].filter(Boolean);

  if (details.length > 0) return details.join(" · ");
  if (family.isIllustrative && family.members > 2) {
    return `${Math.min(3, family.members - 2)} school-age children`;
  }
  return `No additional vulnerability reported · ${family.members}-member household`;
}

export function getFamilyPriorityDetails(family: Family): {
  assessment: NeedsAssessment;
  score: number;
  ratings: NeedsAssessmentRatings;
  assessedBy: AgencyType;
  coVerifiedBy: AgencyType[];
} {
  const existingAssessment = family.latestNeedsAssessment;
  const existingRatings = existingAssessment?.ratings;
  const existingScore = existingAssessment?.weightedScore;
  const familyScore = family.priorityScore;
  const ratings = isValidRatings(existingRatings)
    ? existingRatings
    : isValidRatings(family.priorityBreakdown)
      ? family.priorityBreakdown
      : getDefaultRatings(family);
  const calculatedScore = calculateWeightedNeedsScore(ratings);
  const score = typeof existingScore === "number"
    && Number.isFinite(existingScore)
    && existingScore >= 1
    && existingScore <= 5
    ? existingScore
    : typeof familyScore === "number"
      && Number.isFinite(familyScore)
      && familyScore >= 1
      && familyScore <= 5
      ? familyScore
      : calculatedScore;
  const assessedBy = existingAssessment?.assessedByAgency
    ?? family.assessedBy
    ?? family.verifiedByAgency
    ?? "LGU";
  const recordedCoVerifiers = existingAssessment?.coVerifiedByAgencies?.length
    ? existingAssessment.coVerifiedByAgencies
    : family.coVerifiedBy?.length
      ? family.coVerifiedBy
      : [];
  const coVerifiedBy = recordedCoVerifiers.filter((agency) => agency !== assessedBy);
  if (coVerifiedBy.length === 0) coVerifiedBy.push(...getCoVerifiedAgencies(assessedBy));
  const registeredAt = Date.parse(family.registeredOn);
  const assessment: NeedsAssessment = {
    ...existingAssessment,
    id: existingAssessment?.id || `illustrative-assessment-${family.id}`,
    familyId: family.id,
    barangay: existingAssessment?.barangay || family.barangay,
    assessorName: existingAssessment?.assessorName || `${assessedBy} illustrative field team`,
    assessorRole: existingAssessment?.assessorRole || "lgu",
    assessedAt: existingAssessment?.assessedAt
      || (Number.isFinite(registeredAt) ? new Date(registeredAt).toISOString() : new Date(0).toISOString()),
    ratings,
    weightedScore: score,
    priorityLevel: getNeedsPriorityLevel(score),
    members: existingAssessment?.members ?? family.members,
    infantsToddlers: existingAssessment?.infantsToddlers ?? family.infantsToddlers,
    seniors: existingAssessment?.seniors ?? family.seniors,
    pwds: existingAssessment?.pwds ?? family.pwds,
    femaleCount: existingAssessment?.femaleCount ?? family.femaleCount,
    pregnantCount: existingAssessment?.pregnantCount ?? family.pregnantCount,
    femaleMenstruatingAge: existingAssessment?.femaleMenstruatingAge ?? family.femaleMenstruatingAge,
    observations: existingAssessment?.observations || `Illustrative needs assessment for ${family.disasterName}.`,
    assessedByAgency: assessedBy,
    coVerifiedByAgencies: coVerifiedBy,
  };

  return { assessment, score, ratings, assessedBy, coVerifiedBy };
}

export function ensureFamilyPresentationData(family: Family): Family {
  const identityStatus = family.identityStatus ?? (family.identityVerified === false ? "manual_review" : "verified");
  const identityVerified = identityStatus === "verified" && family.identityVerified !== false;
  const details = getFamilyPriorityDetails(family);

  return {
    ...family,
    identityStatus,
    identityVerified,
    vulnerabilityNote: getFamilyVulnerabilityNote(family),
    priorityScore: details.score,
    priorityBreakdown: details.ratings,
    assessedBy: details.assessedBy,
    coVerifiedBy: details.coVerifiedBy,
    latestNeedsAssessment: details.assessment,
  };
}
