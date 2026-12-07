import { useState, type FormEvent } from "react";
import { ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth, type UserRole } from "../context/AuthContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { useDisasters } from "../context/DisasterContext";
import { LEGACY_FAMILY_LOCATION } from "../data/philippineLocations";
import { compressEvidenceImage } from "../lib/imageStorage";
import { notifyToast } from "../lib/toast";
import { AGENCY_TYPES, type AgencyType, type ImpactLocation, type StoredEvidenceImage } from "../types";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";
import { HouseholdCompositionFields } from "../components/families/HouseholdCompositionFields";
import { DEFAULT_HOUSEHOLD_COMPOSITION, type HouseholdComposition } from "../components/families/householdComposition";

type RegistrationRole = Exclude<UserRole, "super_admin">;
type ViewMode = "sign_in" | "register";
type CompletePsgcLocation = PsgcLocationSelection & {
  islandGroup: "Luzon" | "Visayas" | "Mindanao";
  regionPsgcCode: string;
  provincePsgcCode: string;
  cityPsgcCode: string;
};

const ROLE_COPY: Record<UserRole, { label: string; description: string }> = {
  donor: { label: "Public User", description: "Browse disasters, donate transparently, and verify on-chain deliveries under one public account." },
  family: { label: "Registered Household", description: "Requests assistance, messages agency officers, and confirms relief receipt." },
  lgu: { label: "Authorized Agencies", description: "Government, CDRRMO, and DSWD responders manage centers, assessments, and allocations." },
  super_admin: { label: "System Administrator", description: "Dedicated governance vault access for audit, permissions, suppliers, and anomaly review." },
  public: { label: "Public User", description: "Browse disasters, donate transparently, and verify on-chain deliveries under one public account." },
};

function captureLocation(): Promise<ImpactLocation> {
  const capturedAt = new Date().toISOString();
  if (!navigator.geolocation) {
    return Promise.resolve({ latitude: null, longitude: null, capturedAt, status: "unavailable" });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        capturedAt: new Date().toISOString(),
        status: "captured",
      }),
      () => resolve({ latitude: null, longitude: null, capturedAt: new Date().toISOString(), status: "denied" }),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60_000 },
    );
  });
}

function generatedFamilyId(existingIds: Set<string>): string {
  let familyId = "";
  do {
    familyId = `FAM-${Math.floor(1000 + Math.random() * 9000)}`;
  } while (existingIds.has(familyId));
  return familyId;
}

function assertCompletePsgcLocation(
  location: PsgcLocationSelection,
  requireBarangay: boolean,
): asserts location is CompletePsgcLocation {
  if (
    location.islandGroup === "all"
    || !location.region
    || !location.province
    || !location.cityMunicipality
    || !location.regionPsgcCode
    || !location.provincePsgcCode
    || !location.cityPsgcCode
    || (requireBarangay && (!location.barangay || !location.barangayPsgcCode))
  ) {
    throw new Error("Select a complete official location from the PSGC lists.");
  }
}

export default function LoginPage() {
  const [mode, setMode] = useState<ViewMode>("sign_in");
  const [role, setRole] = useState<RegistrationRole>("public");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [publicName, setPublicName] = useState("");
  const [publicEmail, setPublicEmail] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [displayNamePublic, setDisplayNamePublic] = useState(true);
  const [position, setPosition] = useState("");
  const [agency, setAgency] = useState<AgencyType>("LGU");
  const [officeName, setOfficeName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [employeeIdImage, setEmployeeIdImage] = useState<StoredEvidenceImage | null>(null);
  const [familyId, setFamilyId] = useState("");
  const [locationSelection, setLocationSelection] = useState<PsgcLocationSelection>({
    ...LEGACY_FAMILY_LOCATION,
    barangay: "Poblacion",
  });
  const [householdComposition, setHouseholdComposition] = useState<HouseholdComposition>(DEFAULT_HOUSEHOLD_COMPOSITION);
  const [urgentNeeds, setUrgentNeeds] = useState("");
  const [disasterName, setDisasterName] = useState("");
  const [impactProofImage, setImpactProofImage] = useState<StoredEvidenceImage | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { signInPreview, signInRegistered, signInPublic, registerDonor, registerLgu, registerFamilyAccount } = useAuth();
  const { families, registerBeneficiary } = useFamilyRegistry();
  const { disasters } = useDisasters();
  const activeDisasters = disasters.filter((disaster) =>
    disaster.status !== "Rejected" && disaster.status !== "Closed",
  );
  const selectedDisasterName = disasterName || activeDisasters[0]?.title || "Unspecified incident";
  const navigate = useNavigate();
  const location = useLocation();
  const householdSignInPrompt = (location.state as { prompt?: string } | null)?.prompt === "registered_household";

  function chooseRole(nextRole: RegistrationRole) {
    setRole(nextRole);
    setErrorMessage(null);
    setNotice(null);
  }

  async function handleEvidenceFile(file: File | undefined, setter: (image: StoredEvidenceImage) => void) {
    if (!file) return;
    setImageBusy(true);
    setErrorMessage(null);
    try {
      setter(await compressEvidenceImage(file));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not process that image.");
    } finally {
      setImageBusy(false);
    }
  }

  function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    const result = signInRegistered(identifier);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    const requestedDestination = (location.state as { from?: string } | null)?.from;
    const isStaff = result.user.role === "lgu" || result.user.role === "super_admin";
    const destination = result.user.role === "super_admin"
      ? requestedDestination?.startsWith("/system-admin") ? requestedDestination : "/system-admin"
      : result.user.role === "family"
      ? requestedDestination && !requestedDestination.startsWith("/admin") ? requestedDestination : "/help"
      : requestedDestination === "/help"
        ? isStaff ? "/admin" : "/"
        : isStaff
          ? requestedDestination ?? "/admin"
          : requestedDestination && !requestedDestination.startsWith("/admin") ? requestedDestination : "/";
    navigate(destination, { replace: true });
  }

  function handlePublicUserAccess(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    const result = signInPublic(publicName, publicEmail);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    notifyToast("Signed in as a Public User.");
    navigate("/", { replace: true });
  }

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const selectedLocation = locationSelection;
      if (role === "public") {
        const result = signInPublic(name, email);
        if (!result.ok) throw new Error(result.error);
        notifyToast("Signed in as a Public User.");
        navigate("/", { replace: true });
      } else if (role === "donor") {
        const result = registerDonor({ name, email, walletAddress, displayNamePublic });
        if (!result.ok) throw new Error(result.error);
        setNotice("Donor account created. Your name display preference is saved on this browser.");
        notifyToast("Donor account created.");
        navigate("/", { replace: true });
      } else if (role === "lgu") {
        assertCompletePsgcLocation(selectedLocation, false);
        if (!employeeIdImage) throw new Error("Upload a valid government or LGU employee ID image.");
        const result = registerLgu({
          name, email, position, agency, officeName, employeeId, employeeIdImage,
          islandGroup: selectedLocation.islandGroup,
          region: selectedLocation.region,
          province: selectedLocation.province,
          cityMunicipality: selectedLocation.cityMunicipality,
          regionPsgcCode: selectedLocation.regionPsgcCode,
          provincePsgcCode: selectedLocation.provincePsgcCode,
          cityPsgcCode: selectedLocation.cityPsgcCode,
        });
        if (!result.ok) throw new Error(result.error);
        setNotice("Application submitted. Your account is pending System Administrator verification.");
        notifyToast("LGU application submitted for System Administrator verification.");
        navigate("/admin", { replace: true });
      } else {
        assertCompletePsgcLocation(selectedLocation, true);
        if (!impactProofImage) throw new Error("Upload a proof-of-impact photo to register your household.");
        const linkedFamilyId = familyId.trim().toUpperCase() || generatedFamilyId(new Set(families.map((family) => family.id)));
        const needLabels = urgentNeeds.split(/[,;\n]/).map((need) => need.trim()).filter(Boolean);
        if (needLabels.length > 20) throw new Error("List up to 20 urgent needs so the response team can review them.");
        const impactLocation = await captureLocation();
        await registerBeneficiary({
          id: linkedFamilyId,
          alias: `Family #${linkedFamilyId}`,
          disasterName: selectedDisasterName,
          islandGroup: selectedLocation.islandGroup,
          region: selectedLocation.region,
          province: selectedLocation.province,
          cityMunicipality: selectedLocation.cityMunicipality,
          barangay: selectedLocation.barangay,
          regionPsgcCode: selectedLocation.regionPsgcCode,
          provincePsgcCode: selectedLocation.provincePsgcCode,
          cityPsgcCode: selectedLocation.cityPsgcCode,
          barangayPsgcCode: selectedLocation.barangayPsgcCode,
          ...householdComposition,
          urgency: "Moderate Priority",
          needs: needLabels.map((label, index) => ({
            id: `${linkedFamilyId}-need-${index + 1}`,
            label,
            quantity: 1,
            unitCostPhp: 0,
          })),
          amountFundedPhp: 0,
          deliveryStatus: "pending",
          registeredOn: new Date().toISOString().slice(0, 10),
          householdHeadName: name.trim(),
          verificationStatus: "unverified",
          impactProofImage,
          impactLocation,
        });
        const result = registerFamilyAccount({
          name, email, familyId: linkedFamilyId,
          islandGroup: selectedLocation.islandGroup,
          region: selectedLocation.region,
          province: selectedLocation.province,
          cityMunicipality: selectedLocation.cityMunicipality,
          barangay: selectedLocation.barangay,
          regionPsgcCode: selectedLocation.regionPsgcCode,
          provincePsgcCode: selectedLocation.provincePsgcCode,
          cityPsgcCode: selectedLocation.cityPsgcCode,
          barangayPsgcCode: selectedLocation.barangayPsgcCode,
        });
        if (!result.ok) throw new Error(result.error);
        setNotice(`${linkedFamilyId} was registered. Relief eligibility is pending an on-site LGU inspection.`);
        notifyToast(`${linkedFamilyId} registered. Eligibility is pending LGU inspection.`);
        navigate("/help", { replace: true });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Registration could not be completed.");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePreviewSignIn(previewRole: UserRole, previewAgency?: AgencyType) {
    signInPreview(previewRole, previewAgency);
    navigate(previewRole === "family" ? "/help" : previewRole === "super_admin" ? "/system-admin" : previewRole === "lgu" ? "/admin" : "/", { replace: true });
  }

  const registerRoles: RegistrationRole[] = ["public", "family", "lgu"];
  const previewAccounts: { role: UserRole; label: string; description: string; agency?: AgencyType }[] = [
    { role: "public", label: ROLE_COPY.public.label, description: ROLE_COPY.public.description },
    { role: "family", label: "Registered Household", description: ROLE_COPY.family.description },
    { role: "lgu", label: ROLE_COPY.lgu.label, description: ROLE_COPY.lgu.description, agency: "LGU" },
    { role: "super_admin", label: ROLE_COPY.super_admin.label, description: ROLE_COPY.super_admin.description },
  ];

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_440px]">
      <div>
        <span className="font-mono text-[11px] tracking-wide text-khaki-600">TranspaRelief</span>
        <h1 className="mt-2 max-w-xl font-display text-4xl font-bold text-ink-950">Take part in the response.</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-khaki-700">Public users can browse disasters, donate transparently, and verify deliveries. Households register for inspection, while authorized agencies manage local response and system administrators govern access.</p>
        <div className="mt-6 rounded-xl border border-signal-500/30 bg-signal-500/5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-950"><ShieldCheck className="h-4 w-4 text-signal-600" /> Local workflow preview</div>
          <p className="mt-1 text-xs leading-relaxed text-khaki-700">These shortcuts are for local review only. They are not authenticated accounts and must not be used for real relief operations.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {previewAccounts.map((preview) => (
              <button key={`${preview.role}-${preview.agency ?? "default"}`} type="button" onClick={() => handlePreviewSignIn(preview.role, preview.agency)} className="rounded-lg border border-paper-300 bg-paper-50 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-signal-500">
                <span className="block text-sm font-semibold text-ink-950">{preview.label}</span>
                <span className="mt-1 block text-xs leading-relaxed text-khaki-700">{preview.description}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-paper-300 bg-paper-50 p-6 shadow-sm">
        <div className="grid grid-cols-2 rounded-full border border-paper-300 bg-paper-100 p-1">
          {(["sign_in", "register"] as ViewMode[]).map((item) => (
            <button key={item} type="button" onClick={() => { setMode(item); setErrorMessage(null); setNotice(null); }} className={`rounded-full px-3 py-2 text-xs font-semibold capitalize ${mode === item ? "border border-[#D6CEC0] bg-[#FCF9F2] text-[#0F172A]" : "text-[#4A453E] hover:bg-[#F0EBE0]"}`}>
              {item === "sign_in" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {mode === "sign_in" ? (
          <>
            <form onSubmit={handleSignIn} className="mt-5">
              {householdSignInPrompt && <p className="mb-3 rounded-lg border border-signal-500/30 bg-signal-500/5 p-3 text-xs text-ink-950">Sign in as a Registered Household to open the Family Support Desk.</p>}
              <h2 className="text-sm font-semibold text-ink-950">Sign in to a local account</h2>
              <label className="mt-4 block text-xs font-medium text-ink-950">Email, employee ID, family ID, or display name
                <span className="relative mt-1.5 block"><UserRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-khaki-500" /><input required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm focus:border-signal-500" /></span>
              </label>
              <p className="mt-3 text-[11px] text-khaki-600">This local account lookup has no password or production identity provider connected.</p>
              <button type="submit" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800">Continue <ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-5 rounded-xl border border-signal-500/30 bg-signal-500/5 p-4">
              <h2 className="text-sm font-semibold text-ink-950">Public User sign in / join</h2>
              <p className="mt-1 text-xs leading-relaxed text-khaki-700">Access Disaster Watch, Affected Families, Public Ledger, and Donate with only your name and email. No documents, photos, or wallet required.</p>
              <form onSubmit={handlePublicUserAccess} className="mt-3 space-y-3">
                <label className="block text-xs font-medium text-ink-950">Full Name / Display Name
                  <input required value={publicName} onChange={(event) => setPublicName(event.target.value)} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Email Address
                  <input required type="email" value={publicEmail} onChange={(event) => setPublicEmail(event.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800">Continue as Public User <ArrowRight className="h-4 w-4" /></button>
              </form>
            </div>
          </>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 space-y-4">
            <h2 className="text-sm font-semibold text-ink-950">Create a local account</h2>
            <div className="grid gap-1 rounded-lg border border-paper-200 p-1 sm:grid-cols-2">
              {registerRoles.map((item) => (
                <button key={item} type="button" onClick={() => chooseRole(item)} className={`min-h-11 rounded-md px-3 py-2 text-sm font-semibold ${role === item ? "bg-signal-500 text-ink-1000" : "text-khaki-700 hover:bg-paper-100"}`}>{ROLE_COPY[item].label}</button>
              ))}
            </div>

            <label className="block text-xs font-medium text-ink-950">{role === "family" ? "Household Head Name" : "Full Name"}
              <input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
            </label>
            <label className="block text-xs font-medium text-ink-950">Email {role !== "public" && <span className="font-normal text-khaki-600">(optional)</span>}
              <input required={role === "public"} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
            </label>

            {role === "donor" && (
              <>
                <label className="block text-xs font-medium text-ink-950">Stellar public wallet <span className="font-normal text-khaki-600">(optional)</span>
                  <input value={walletAddress} onChange={(event) => setWalletAddress(event.target.value)} placeholder="G…" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 font-mono text-sm focus:border-signal-500" />
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-paper-300 bg-paper-100 p-3 text-xs text-ink-950">
                  <input type="checkbox" checked={displayNamePublic} onChange={(event) => setDisplayNamePublic(event.target.checked)} className="mt-0.5" />
                  <span><span className="block font-semibold">Display My Name Publicly</span><span className="mt-0.5 block text-khaki-700">When disabled, the public ledger shows “Anonymous Donor” instead.</span></span>
                </label>
              </>
            )}

            {role === "lgu" && (
              <>
                <PsgcLocationPicker value={locationSelection} onChange={setLocationSelection} required includeBarangay={false} />
                <label className="block text-xs font-medium text-ink-950">Coordinating agency
                  <select required value={agency} onChange={(event) => setAgency(event.target.value as AgencyType)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500">
                    {AGENCY_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-ink-950">Official office / unit name
                  <input required value={officeName} onChange={(event) => setOfficeName(event.target.value)} placeholder="e.g. Kidapawan City CDRRMO or DSWD Field Office XII" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Official Position / Department
                  <input required value={position} onChange={(event) => setPosition(event.target.value)} placeholder="e.g. MDRRMO Field Officer" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Government / LGU Employee ID Number
                  <input required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Valid Government / LGU Employee ID
                  <input required type="file" accept="image/*" onChange={(event) => void handleEvidenceFile(event.target.files?.[0], setEmployeeIdImage)} className="mt-1.5 block w-full text-xs text-khaki-700" />
                </label>
                {employeeIdImage && <img src={employeeIdImage.dataUrl} alt="Compressed employee ID preview" className="max-h-40 rounded-lg border border-paper-300 object-contain" />}
              </>
            )}

            {role === "family" && (
              <>
                <label className="block text-xs font-medium text-ink-950">Family ID <span className="font-normal text-khaki-600">(optional; generated if blank)</span>
                  <input value={familyId} onChange={(event) => setFamilyId(event.target.value.toUpperCase())} placeholder="FAM-1234" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 font-mono text-sm focus:border-signal-500" />
                </label>
                <PsgcLocationPicker value={locationSelection} onChange={setLocationSelection} required />
                <label className="block text-xs font-medium text-ink-950">Affected disaster / incident
                  <select required value={selectedDisasterName} onChange={(event) => setDisasterName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500">
                    {activeDisasters.length === 0 && <option value="Unspecified incident">Unspecified incident</option>}
                    {activeDisasters.map((disaster) => <option key={disaster.id} value={disaster.title}>{disaster.title} · {disaster.region}</option>)}
                  </select>
                </label>
                <HouseholdCompositionFields value={householdComposition} onChange={setHouseholdComposition} />
                <label className="block text-xs font-medium text-ink-950">Urgent needs <span className="font-normal text-khaki-600">(optional; separate needs with commas)</span>
                  <textarea value={urgentNeeds} onChange={(event) => setUrgentNeeds(event.target.value)} placeholder="e.g. drinking water, infant formula, medicine, temporary shelter" rows={3} className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Proof of Impact Photo
                  <input required type="file" accept="image/*" onChange={(event) => void handleEvidenceFile(event.target.files?.[0], setImpactProofImage)} className="mt-1.5 block w-full text-xs text-khaki-700" />
                </label>
                {impactProofImage && <img src={impactProofImage.dataUrl} alt="Compressed proof of impact preview" className="max-h-40 rounded-lg border border-paper-300 object-contain" />}
                <p className="text-[11px] text-khaki-600">We’ll request browser location for a timestamped geotag. Registration continues if location access is unavailable or denied.</p>
              </>
            )}

            <p className="text-[11px] text-khaki-600">Evidence and account details are stored in this browser. This is not a secure identity or document-verification service.</p>
            {errorMessage && <p role="alert" className="rounded-lg border border-alert-500/30 bg-alert-500/5 px-3 py-2 text-xs text-alert-700">{errorMessage}</p>}
            {notice && <p role="status" className="rounded-lg border border-verified-500/30 bg-verified-500/5 px-3 py-2 text-xs text-verified-700">{notice}</p>}
            <button type="submit" disabled={submitting || imageBusy} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50">
              {submitting ? "Saving account…" : imageBusy ? "Compressing image…" : role === "public" ? "Join as Public User" : "Create account"} <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
        {errorMessage && mode === "sign_in" && <p role="alert" className="mt-3 rounded-lg border border-alert-500/30 bg-alert-500/5 px-3 py-2 text-xs text-alert-700">{errorMessage}</p>}
      </section>
    </div>
  );
}
