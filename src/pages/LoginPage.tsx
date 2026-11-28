import { useState, type FormEvent } from "react";
import { ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth, type UserRole } from "../context/AuthContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { useDisasters } from "../context/DisasterContext";
import { LEGACY_FAMILY_LOCATION } from "../data/philippineLocations";
import { compressEvidenceImage } from "../lib/imageStorage";
import type { ImpactLocation, StoredEvidenceImage } from "../types";
import { PsgcLocationPicker, type PsgcLocationSelection } from "../components/PsgcLocationPicker";

type RegistrationRole = Exclude<UserRole, "super_admin">;
type ViewMode = "sign_in" | "register";
type CompletePsgcLocation = PsgcLocationSelection & {
  islandGroup: "Luzon" | "Visayas" | "Mindanao";
  regionPsgcCode: string;
  provincePsgcCode: string;
  cityPsgcCode: string;
};

const ROLE_COPY: Record<UserRole, { label: string; description: string }> = {
  donor: { label: "Donor", description: "Support verified disaster campaigns and follow contribution updates." },
  family: { label: "Affected family", description: "Register your household and request support." },
  lgu: { label: "LGU Personnel", description: "Apply for verified access to local response tools in your region." },
  super_admin: { label: "Super Admin", description: "Review LGU personnel and family verification applications." },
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
  const [role, setRole] = useState<RegistrationRole>("donor");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [displayNamePublic, setDisplayNamePublic] = useState(true);
  const [position, setPosition] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [employeeIdImage, setEmployeeIdImage] = useState<StoredEvidenceImage | null>(null);
  const [familyId, setFamilyId] = useState("");
  const [locationSelection, setLocationSelection] = useState<PsgcLocationSelection>({
    ...LEGACY_FAMILY_LOCATION,
    barangay: "Poblacion",
  });
  const [householdSize, setHouseholdSize] = useState(4);
  const [disasterName, setDisasterName] = useState("");
  const [impactProofImage, setImpactProofImage] = useState<StoredEvidenceImage | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { signInDemo, signInRegistered, registerDonor, registerLgu, registerFamilyAccount } = useAuth();
  const { families, registerBeneficiary } = useFamilyRegistry();
  const { disasters } = useDisasters();
  const activeDisasters = disasters.filter((disaster) =>
    disaster.status !== "Rejected" && disaster.status !== "Closed",
  );
  const selectedDisasterName = disasterName || activeDisasters[0]?.title || "Unspecified incident";
  const navigate = useNavigate();
  const location = useLocation();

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
    const destination = result.user.role === "family"
      ? requestedDestination && !requestedDestination.startsWith("/admin") ? requestedDestination : "/help"
      : result.user.role === "lgu" || result.user.role === "super_admin"
        ? requestedDestination ?? "/admin"
        : requestedDestination && !requestedDestination.startsWith("/admin") ? requestedDestination : "/";
    navigate(destination, { replace: true });
  }

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const selectedLocation = locationSelection;
      if (role === "donor") {
        const result = registerDonor({ name, email, walletAddress, displayNamePublic });
        if (!result.ok) throw new Error(result.error);
        setNotice("Donor account created. Your name display preference is saved on this browser.");
        navigate("/", { replace: true });
      } else if (role === "lgu") {
        assertCompletePsgcLocation(selectedLocation, false);
        if (!employeeIdImage) throw new Error("Upload a valid government or LGU employee ID image.");
        const result = registerLgu({
          name, email, position, employeeId, employeeIdImage,
          islandGroup: selectedLocation.islandGroup,
          region: selectedLocation.region,
          province: selectedLocation.province,
          cityMunicipality: selectedLocation.cityMunicipality,
          regionPsgcCode: selectedLocation.regionPsgcCode,
          provincePsgcCode: selectedLocation.provincePsgcCode,
          cityPsgcCode: selectedLocation.cityPsgcCode,
        });
        if (!result.ok) throw new Error(result.error);
        setNotice("Application submitted. Your account is pending Super Admin verification.");
        navigate("/admin", { replace: true });
      } else {
        assertCompletePsgcLocation(selectedLocation, true);
        if (!impactProofImage) throw new Error("Upload a proof-of-impact photo to register your household.");
        const linkedFamilyId = familyId.trim().toUpperCase() || generatedFamilyId(new Set(families.map((family) => family.id)));
        const impactLocation = await captureLocation();
        registerBeneficiary({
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
          householdSize,
          urgency: "Moderate Priority",
          needs: [],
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
        navigate("/help", { replace: true });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Registration could not be completed.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDemoSignIn(demoRole: UserRole) {
    signInDemo(demoRole);
    navigate(demoRole === "family" ? "/help" : demoRole === "super_admin" || demoRole === "lgu" ? "/admin" : "/", { replace: true });
  }

  const registerRoles: RegistrationRole[] = ["donor", "family", "lgu"];

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_440px] md:items-center">
      <div>
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">Philippines · Nationwide Relief Watch</span>
        <h1 className="mt-2 max-w-xl font-display text-4xl font-bold text-ink-950">Take part in the response.</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-khaki-700">Donors can contribute and choose how their name appears publicly. Affected families from across the Philippines can register for inspection. LGU personnel from any region must be approved before using response tools.</p>
        <div className="mt-6 rounded-xl border border-signal-500/30 bg-signal-500/5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-950"><ShieldCheck className="h-4 w-4 text-signal-600" /> Quick demo access</div>
          <p className="mt-1 text-xs text-khaki-700">Use these local demo identities to review the workflows.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["super_admin", "lgu", "family", "donor"] as UserRole[]).map((demoRole) => (
              <button key={demoRole} type="button" onClick={() => handleDemoSignIn(demoRole)} className="rounded-full border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:border-signal-500">
                Demo {ROLE_COPY[demoRole].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-paper-300 bg-paper-50 p-6 shadow-sm">
        <div className="grid grid-cols-2 rounded-full border border-paper-300 bg-paper-100 p-1">
          {(["sign_in", "register"] as ViewMode[]).map((item) => (
            <button key={item} type="button" onClick={() => { setMode(item); setErrorMessage(null); setNotice(null); }} className={`rounded-full px-3 py-2 text-xs font-semibold capitalize ${mode === item ? "bg-ink-950 text-paper-50" : "text-khaki-700"}`}>
              {item === "sign_in" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {mode === "sign_in" ? (
          <form onSubmit={handleSignIn} className="mt-5">
            <h2 className="text-sm font-semibold text-ink-950">Sign in to a local account</h2>
            <label className="mt-4 block text-xs font-medium text-ink-950">Email, employee ID, family ID, or display name
              <span className="relative mt-1.5 block"><UserRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-khaki-500" /><input required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm focus:border-signal-500" /></span>
            </label>
            <p className="mt-3 text-[11px] text-khaki-600">Demo-only account lookup. No password or identity provider is connected.</p>
            <button type="submit" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800">Continue <ArrowRight className="h-4 w-4" /></button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 space-y-4">
            <h2 className="text-sm font-semibold text-ink-950">Create a local demo account</h2>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-paper-200 p-1">
              {registerRoles.map((item) => (
                <button key={item} type="button" onClick={() => chooseRole(item)} className={`rounded-md px-2 py-2 text-xs font-semibold ${role === item ? "bg-signal-500 text-ink-950" : "text-khaki-700 hover:bg-paper-100"}`}>{ROLE_COPY[item].label}</button>
              ))}
            </div>

            <label className="block text-xs font-medium text-ink-950">{role === "family" ? "Household Head Name" : "Full Name"}
              <input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
            </label>
            <label className="block text-xs font-medium text-ink-950">Email <span className="font-normal text-khaki-600">(optional)</span>
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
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
                <label className="block text-xs font-medium text-ink-950">Household size
                  <input type="number" min={1} max={30} required value={householdSize} onChange={(event) => setHouseholdSize(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500" />
                </label>
                <label className="block text-xs font-medium text-ink-950">Proof of Impact Photo
                  <input required type="file" accept="image/*" onChange={(event) => void handleEvidenceFile(event.target.files?.[0], setImpactProofImage)} className="mt-1.5 block w-full text-xs text-khaki-700" />
                </label>
                {impactProofImage && <img src={impactProofImage.dataUrl} alt="Compressed proof of impact preview" className="max-h-40 rounded-lg border border-paper-300 object-contain" />}
                <p className="text-[11px] text-khaki-600">We’ll request browser location for a timestamped geotag. Registration continues if location access is unavailable or denied.</p>
              </>
            )}

            <p className="text-[11px] text-khaki-600">Evidence and account details are stored in this browser for the demo. This is not a secure identity or document-verification service.</p>
            {errorMessage && <p role="alert" className="rounded-lg border border-alert-500/30 bg-alert-500/5 px-3 py-2 text-xs text-alert-700">{errorMessage}</p>}
            {notice && <p role="status" className="rounded-lg border border-verified-500/30 bg-verified-500/5 px-3 py-2 text-xs text-verified-700">{notice}</p>}
            <button type="submit" disabled={submitting || imageBusy} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50">
              {submitting ? "Saving account…" : imageBusy ? "Compressing image…" : "Create account"} <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
        {errorMessage && mode === "sign_in" && <p role="alert" className="mt-3 rounded-lg border border-alert-500/30 bg-alert-500/5 px-3 py-2 text-xs text-alert-700">{errorMessage}</p>}
      </section>
    </div>
  );
}
