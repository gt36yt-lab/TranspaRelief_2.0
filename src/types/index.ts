// Core domain types for TranspaRelief

export type SupplyUnit =
  | "sack"
  | "pack"
  | "sheet"
  | "gallon container"
  | "kit"
  | "unit"
  | "tarpaulin"
  | "bottle";

export interface SupplyCategory {
  id: string;
  name: string;
  unit: SupplyUnit;
  icon: string; // lucide icon name
  unitCostPhp: number;
  quantityNeeded: number;
  quantityFunded: number;
}

export type UrgencyLevel =
  | "Very High Priority"
  | "High Priority"
  | "Moderate Priority"
  | "Low Priority";
export type DisasterType =
  | "Typhoon"
  | "Flood"
  | "Earthquake"
  | "Volcanic Activity"
  | "Landslide"
  | "Fire"
  | "Drought";
export type IslandGroup = "Luzon" | "Visayas" | "Mindanao";
export type DisasterStatus =
  | "Pending"
  | "Verified"
  | "Rejected"
  | "Active Response"
  | "Recovery"
  | "Closed";
export const AGENCY_TYPES = [
  "LGU",
  "CDRRMO",
  "DSWD",
  "PDRRMO / MDRRMO",
  "NDRRMC / OCD",
] as const;
export type AgencyType = (typeof AGENCY_TYPES)[number];

export interface DisasterUpdateLogEntry {
  id: string;
  timestamp: string;
  updatedBy: string;
  summary: string;
  changedFields: string[];
}

export interface DisasterReport {
  id: string;
  title: string;
  disasterType: DisasterType;
  islandGroup: IslandGroup;
  region: string;
  province: string;
  cityMunicipality: string;
  barangaysAffected: string[];
  regionPsgcCode?: string;
  provincePsgcCode?: string;
  cityPsgcCode?: string;
  latitude?: number;
  longitude?: number;
  severity: UrgencyLevel;
  alertLevel?: string;
  status: DisasterStatus;
  reportedByAgency?: AgencyType;
  verifiedByAgencies?: AgencyType[];
  stateOfCalamity: boolean;
  calamityDeclarationRef?: string;
  calamityDeclaredDate?: string;
  estimatedImpactPhp: number;
  lguCalamityFundPhp?: number;
  totalVerifiedNeedPhp?: number;
  impactSummary: string;
  affectedFamiliesCount: number;
  supportingDocuments: StoredEvidenceImage[];
  submittedByLgu: string;
  verifiedBy?: string;
  createdAt: string;
  lastUpdatedAt: string;
  updatesLog: DisasterUpdateLogEntry[];
  isSeedData?: boolean;
}

export type NeedsPriorityLevel = "very_high" | "high" | "moderate" | "low";

export interface NeedsAssessmentRatings {
  propertyDamage: number;
  basicNeedsUrgency: number;
  householdVulnerability: number;
  livelihoodLoss: number;
}

export interface NeedsAssessment {
  id: string;
  familyId: string;
  barangay: string;
  assessorName: string;
  assessorRole: "lgu" | "super_admin";
  assessedAt: string;
  ratings: NeedsAssessmentRatings;
  weightedScore: number;
  priorityLevel: NeedsPriorityLevel;
  members?: number;
  infantsToddlers?: number;
  seniors?: number;
  pwds?: number;
  femaleCount?: number;
  pregnantCount?: number;
  femaleMenstruatingAge?: number;
  observations: string;
  assessedByAgency?: AgencyType;
  coVerifiedByAgencies?: AgencyType[];
}

export interface FamilyNeedItem {
  id: string;
  label: string;
  quantity: number;
  unitCostPhp: number;
}

export interface DeliveryProofOfDelivery {
  method: "receipt_reference" | "qr_scan_code" | "photo_verification_hash";
  reference: string;
  recordedAt: string;
  recordedBy: string;
}

export interface Family {
  id: string; // e.g. FAM-0422
  alias: string; // privacy-friendly display alias
  disasterName: string;
  islandGroup?: IslandGroup;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  barangay: string;
  regionPsgcCode?: string;
  provincePsgcCode?: string;
  cityPsgcCode?: string;
  barangayPsgcCode?: string;
  members: number;
  householdSize: number;
  infantsToddlers: number;
  seniors: number;
  pwds: number;
  femaleCount: number;
  pregnantCount: number;
  pregnantOrLactatingMembers?: number;
  femaleMenstruatingAge?: number;
  urgency: UrgencyLevel;
  needs: FamilyNeedItem[];
  amountFundedPhp: number;
  deliveryStatus: "pending" | "in_transit" | "delivered" | "claimed_verified";
  registeredOn: string; // ISO date
  identityHash?: string;
  identityStatus?: "verified" | "manual_review";
  identityVerified?: boolean;
  identitySource?: "demo-lgu-registry" | "national-id-api";
  vulnerabilityNote?: string;
  priorityScore?: number;
  priorityBreakdown?: NeedsAssessmentRatings;
  assessedBy?: AgencyType;
  coVerifiedBy?: AgencyType[];
  householdHeadName?: string;
  verificationStatus?: FamilyVerificationStatus;
  verifiedByAgency?: AgencyType;
  verifiedByName?: string;
  impactProofImage?: StoredEvidenceImage;
  impactLocation?: ImpactLocation;
  latestNeedsAssessment?: NeedsAssessment;
  proofOfDelivery?: DeliveryProofOfDelivery;
  isIllustrative?: boolean;
}

export type ReliefAllocationStatus = "ready_for_claiming" | "claimed_verified";
export type ReliefAllocationSourceType = "family_donation" | "lgu_allocation";
export type AcknowledgementType = "uploaded_scan" | "electronic_signature";

export interface ReliefAllocation {
  id: string;
  familyId: string;
  familyAlias: string;
  barangay: string;
  items: string[];
  itemDetails?: FamilyNeedItem[];
  allocatedAmountPhp: number;
  sourceType: ReliefAllocationSourceType;
  sourceName: string;
  sourceAgency?: AgencyType;
  sourceReference?: string;
  relatedDonationIds?: string[];
  allocatedAt: string;
  status: ReliefAllocationStatus;
  acknowledgementReceipt?: StoredEvidenceImage;
  acknowledgementType?: AcknowledgementType;
  photoProof?: StoredEvidenceImage;
  claimedAt?: string;
}

export type UserRole = "super_admin" | "lgu" | "family" | "donor" | "public";
export type LguVerificationStatus = "pending_verification" | "verified" | "rejected";
export type FamilyVerificationStatus = "unverified" | "verified" | "rejected";

export interface StoredEvidenceImage {
  fileName: string;
  dataUrl: string;
}

export interface ImpactLocation {
  latitude: number | null;
  longitude: number | null;
  capturedAt: string;
  status: "captured" | "denied" | "unavailable";
}

export interface AppUser {
  id: string;
  role: UserRole;
  name: string;
  email?: string;
  createdAt?: string;
  lastActiveAt?: string;
  walletAddress?: string;
  displayNamePublic?: boolean;
  verificationStatus?: LguVerificationStatus | FamilyVerificationStatus;
  position?: string;
  agency?: AgencyType;
  officeName?: string;
  employeeId?: string;
  employeeIdImage?: StoredEvidenceImage;
  familyId?: string;
  islandGroup?: IslandGroup;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  barangay?: string;
  regionPsgcCode?: string;
  provincePsgcCode?: string;
  cityPsgcCode?: string;
  barangayPsgcCode?: string;
}

export interface LedgerInflow {
  id: string;
  type: "inflow";
  txHash: string;
  donorAlias: string;
  asset: "XLM" | "USDC" | "PHPC";
  assetAmount: number;
  phpEquivalent: number;
  destination: "general_fund" | string; // Also retains legacy household-targeted records.
  timestamp: string; // ISO
  donorPublic?: boolean;
  donorUserId?: string;
  donorEmail?: string;
  donorWalletAddress?: string;
  donorIdentityName?: string;
  disasterId?: string;
  familyId?: string;
  reliefPool?: ReliefPoolCategory;
  wholeSystemAllocation?: WholeSystemAllocation;
  isIllustrative?: boolean;
}

export type InKindPledgeStatus = "pledged" | "received_verified";
export type InKindDeliveryMethod = "drop_off" | "direct_delivery";

export interface InKindPledge {
  id: string;
  disasterId: string;
  disasterTitle: string;
  itemsDescription: string;
  deliveryMethod: InKindDeliveryMethod;
  hubId?: string;
  hubName?: string;
  hubAddress?: string;
  hubOperatingHours?: string;
  hubReceivingContact?: string;
  dropOffDate?: string;
  dropOffTimeWindow?: string;
  courierDetails?: string;
  destination?: string;
  expectedArrival?: string;
  donorIdentityName: string;
  donorPublic: boolean;
  donorMobile: string;
  donorEmail: string;
  donorOriginCity: string;
  conditionConfirmed: boolean;
  inspectionAuthorized: boolean;
  signature: string;
  signatureAt: string;
  status: InKindPledgeStatus;
  timestamp: string;
  receivedAt?: string;
  receivedBy?: string;
}

export interface WholeSystemAllocationShare {
  disasterId: string;
  campaignTitle: string;
  priority: UrgencyLevel;
  amountPhp: number;
}

export interface WholeSystemAllocation {
  contributionPhp: number;
  allocations: WholeSystemAllocationShare[];
  unallocatedPhp: number;
}

export interface LedgerSystemAutoAllocationEntry {
  id: string;
  type: "system_auto_allocation";
  txHash: string;
  timestamp: string;
  allocation: WholeSystemAllocation;
}

export const RELIEF_POOL_CATEGORIES = [
  "Food & Water",
  "Shelter & Roofing",
  "Medical & Hygiene",
  "Livelihood Recovery",
] as const;

export type ReliefPoolCategory = (typeof RELIEF_POOL_CATEGORIES)[number];

export type FamilyMessageRole = "family" | "lgu" | "super_admin";

export interface FamilyMessage {
  id: string;
  familyId: string;
  senderRole: FamilyMessageRole;
  senderLabel: string;
  text: string;
  sentAt: string;
  unreadFor: FamilyMessageRole[];
}

export type DonorContributionStatus =
  | "donation_received"
  | "allocated_to_verified_household"
  | "claimed_verified";

export interface DonorContributionUpdate {
  id: string;
  donationId: string;
  txHash: string;
  donorUserId?: string;
  donorEmail?: string;
  donorWalletAddress?: string;
  donorIdentityName?: string;
  disasterId?: string;
  reliefPool?: ReliefPoolCategory;
  donorName: string;
  donorPublic: boolean;
  familyId?: string;
  amountPhp: number;
  status: DonorContributionStatus;
  statusAt: string;
  allocationId?: string;
}

export interface LedgerOutflow {
  id: string;
  type: "outflow";
  txHash: string;
  disasterId?: string;
  vendor: string;
  purpose: string;
  phpAmount: number;
  lineItems?: LedgerOutflowItem[];
  deliveryStatus?: "in_transit" | "delivered";
  proofOfDeliveryHash?: string;
  isIllustrative?: boolean;
  receiptImageNote: string;
  deliveryPhotoNote: string;
  barangaysServed: string[];
  islandGroup?: IslandGroup;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  fulfillingAgency?: AgencyType;
  timestamp: string; // ISO
}

export interface LedgerOutflowItem {
  label: string;
  quantity: number;
  unit: string;
  unitPricePhp: number;
  totalPhp: number;
}

export type LedgerEntry = LedgerInflow | LedgerOutflow | LedgerSystemAutoAllocationEntry;

export interface CalamitySummary {
  cityName: string;
  provinceName: string;
  countryName: string;
  calamityName: string;
  signalLevel: number;
  status: "active_response" | "recovery" | "monitoring";
  affectedFamilies: number;
  affectedBarangays: number;
  totalBarangays: number;
  declaredOn: string;
  lguFundAllocatedPhp: number;
  lguFundDisbursedPhp: number;
  lguWalletPublicKey: string;
  stellarNetwork: "testnet" | "public";
}

export interface AssetRate {
  asset: "XLM" | "USDC" | "PHPC";
  phpRate: number; // 1 unit of asset = phpRate PHP
}

export const HELP_REQUEST_REASONS = {
  follow_up_status: {
    label: "Follow Up on Assistance Status",
    description: "Check pending assessments or scheduled relief distribution",
  },
  request_reassessment: {
    label: "Request Household Reassessment",
    description: "Report changes in property damage, household vulnerability, or basic needs.",
  },
  report_missing_goods: {
    label: "Report Missing Relief Goods",
    description: "Report items included in the approved allocation but not received.",
  },
  report_incomplete_assistance: {
    label: "Report Incomplete Assistance",
    description: "Report relief goods received in quantities below the approved allocation.",
  },
  report_incorrect_info: {
    label: "Report Incorrect Household Information",
    description: "Correct family size, location, or beneficiary information.",
  },
  report_unmet_needs: {
    label: "Report Unmet or Special Needs",
    description: "Report urgent needs not adequately covered by the standard relief allocation.",
  },
} as const;

export type HelpRequestReason = keyof typeof HELP_REQUEST_REASONS;

export const LEGACY_HELP_REQUEST_REASONS = {
  "Food or water": "Food or water",
  "Shelter or home repair": "Shelter or home repair",
  "Medical or hygiene needs": "Medical or hygiene needs",
  "Delivery follow-up": "Delivery follow-up",
  "Registration correction": "Registration correction",
  "Other urgent concern": "Other urgent concern",
} as const;

export type LegacyHelpRequestReason = keyof typeof LEGACY_HELP_REQUEST_REASONS;
export type HelpRequestReasonValue = HelpRequestReason | LegacyHelpRequestReason;

export function getHelpRequestReasonLabel(reason: string): string {
  if (Object.prototype.hasOwnProperty.call(HELP_REQUEST_REASONS, reason)) {
    return HELP_REQUEST_REASONS[reason as HelpRequestReason].label;
  }
  if (Object.prototype.hasOwnProperty.call(LEGACY_HELP_REQUEST_REASONS, reason)) {
    return LEGACY_HELP_REQUEST_REASONS[reason as LegacyHelpRequestReason];
  }
  return reason.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) || "Other request";
}
