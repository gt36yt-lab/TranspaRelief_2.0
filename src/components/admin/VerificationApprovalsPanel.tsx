import { useState } from "react";
import { CheckCircle2, Image as ImageIcon, UserCheck, XCircle } from "lucide-react";
import { useAuth, AUTHORIZED_LGU_CAP } from "../../context/AuthContext";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { formatPhilippineLocation } from "../../data/philippineLocations";
import { notifyToast } from "../../lib/toast";
import { useSystemGovernance } from "../../context/SystemGovernanceContext";

export function VerificationApprovalsPanel() {
  const { user, registeredUsers, approveLgu, rejectLgu, updateFamilyAccountVerification } = useAuth();
  const { families, setVerificationStatus } = useFamilyRegistry();
  const { recordAudit } = useSystemGovernance();
  const [feedback, setFeedback] = useState<string | null>(null);
  const isSuperAdmin = user?.role === "super_admin";
  const pendingLgu = registeredUsers.filter((candidate) =>
    candidate.role === "lgu" && candidate.verificationStatus === "pending_verification",
  );
  const verifiedLguCount = registeredUsers.filter((candidate) =>
    candidate.role === "lgu" && candidate.verificationStatus === "verified",
  ).length;
  const pendingFamilies = families.filter((family) => family.verificationStatus === "unverified");

  async function handleApproveLgu(userId: string) {
    const result = approveLgu(userId);
    setFeedback(result.ok ? "LGU personnel approved." : result.error);
    if (!result.ok) return;
    const applicant = registeredUsers.find((candidate) => candidate.id === userId);
    try {
      await recordAudit({
        actionType: "Agency personnel access approved",
        targetId: userId,
        before: "Pending verification",
        after: `${applicant?.name ?? "Agency user"} · Authorized`,
      });
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The approval audit entry could not be recorded.", "error");
    }
  }

  async function handleRejectLgu(userId: string) {
    const applicant = registeredUsers.find((candidate) => candidate.id === userId);
    rejectLgu(userId);
    setFeedback("LGU application rejected.");
    try {
      await recordAudit({
        actionType: "Agency personnel access rejected",
        targetId: userId,
        before: "Pending verification",
        after: `${applicant?.name ?? "Agency user"} · Rejected`,
      });
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The rejection audit entry could not be recorded.", "error");
    }
  }

  async function handleFamilyVerification(familyId: string) {
    try {
      await setVerificationStatus(familyId, "verified");
      updateFamilyAccountVerification(familyId, "verified");
      const agency = user?.agency ?? (user?.role === "super_admin" ? "NDRRMC / OCD" : "LGU");
      setFeedback(`${familyId} verified by ${agency} after on-site inspection.`);
      notifyToast(`${familyId} eligibility verified by ${agency}.`);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The family verification could not be saved.", "error");
    }
  }

  async function handleFamilyRejection(familyId: string) {
    try {
      await setVerificationStatus(familyId, "rejected");
      updateFamilyAccountVerification(familyId, "rejected");
      setFeedback(`${familyId} marked as rejected after inspection.`);
      notifyToast(`${familyId} inspection result recorded.`);
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "The family inspection result could not be saved.", "error");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-lg font-bold text-ink-950">User &amp; Verification Approvals</h3>
        <p className="mt-1 text-xs leading-relaxed text-khaki-700">Review participating agency personnel credentials and confirm household inspections. Application records and evidence remain in this browser only.</p>
        {feedback && <p role="status" className="mt-3 rounded-lg border border-signal-500/30 bg-signal-500/5 px-3 py-2 text-xs text-signal-800">{feedback}</p>}
      </div>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-ink-950">Agency Personnel Verification Queue</h4>
            <p className="mt-1 text-xs text-khaki-700">Only the System Administrator can approve or reject personnel applications.</p>
          </div>
          <span className="rounded-full bg-verified-500/10 px-3 py-1 font-mono text-xs font-semibold text-verified-700">
            {verifiedLguCount} / {AUTHORIZED_LGU_CAP} Authorized Personnel
          </span>
        </div>
        {pendingLgu.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-paper-400 p-5 text-center text-xs text-khaki-600">No pending personnel applications.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {pendingLgu.map((applicant) => (
              <article key={applicant.id} className="grid gap-4 rounded-lg border border-paper-300 bg-paper-100 p-4 sm:grid-cols-[1fr_180px]">
                <div>
                  <h5 className="text-sm font-semibold text-ink-950">{applicant.name}</h5>
                  <p className="mt-1 text-xs text-khaki-700">{applicant.agency ?? "LGU"} · {applicant.officeName ?? applicant.position ?? "Office not provided"} · {formatPhilippineLocation(applicant)} · Employee ID: {applicant.employeeId || "Not provided"}</p>
                  {applicant.email && <p className="mt-1 text-xs text-khaki-600">{applicant.email}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {isSuperAdmin ? (
                      <>
                        <button type="button" onClick={() => void handleApproveLgu(applicant.id)} disabled={verifiedLguCount >= AUTHORIZED_LGU_CAP} className="inline-flex items-center gap-1.5 rounded-full bg-verified-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-verified-700 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
                        <button type="button" onClick={() => void handleRejectLgu(applicant.id)} className="inline-flex items-center gap-1.5 rounded-full border border-alert-500/40 px-3 py-1.5 text-xs font-semibold text-alert-700 hover:bg-alert-500/5"><XCircle className="h-3.5 w-3.5" /> Reject</button>
                      </>
                    ) : <span className="text-xs font-medium text-khaki-600">System Administrator approval required</span>}
                  </div>
                </div>
                <div>
                  {applicant.employeeIdImage?.dataUrl ? (
                    <a href={applicant.employeeIdImage.dataUrl} target="_blank" rel="noreferrer" className="block">
                      <img src={applicant.employeeIdImage.dataUrl} alt={`${applicant.name} employee ID`} className="max-h-32 w-full rounded-md border border-paper-300 bg-paper-50 object-contain" />
                      <span className="mt-1 block truncate text-[10px] text-khaki-600">{applicant.employeeIdImage.fileName} · open preview</span>
                    </a>
                  ) : <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-paper-400 text-xs text-khaki-500"><ImageIcon className="mr-1 h-4 w-4" /> No ID image</div>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-paper-200 pt-6">
        <div>
          <h4 className="text-sm font-bold text-ink-950">Pending Family On-Site Inspections</h4>
          <p className="mt-1 text-xs text-khaki-700">Verify the household in person before marking it eligible for relief allocation.</p>
        </div>
        {pendingFamilies.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-paper-400 p-5 text-center text-xs text-khaki-600">No families are waiting for inspection.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {pendingFamilies.map((family) => {
              const location = family.impactLocation;
              return (
                <article key={family.id} className="grid gap-4 rounded-lg border border-paper-300 bg-paper-100 p-4 sm:grid-cols-[1fr_200px]">
                  <div>
                    <h5 className="text-sm font-semibold text-ink-950">{family.id} · {formatPhilippineLocation({ ...family, barangay: family.barangay })}</h5>
                    <p className="mt-1 text-xs text-khaki-700">Household head: {family.householdHeadName || "Not provided"} · Household size: {family.householdSize}</p>
                    <p className="mt-1 text-xs text-khaki-700">
                      Geotag: {location?.latitude !== null && location?.latitude !== undefined && location.longitude !== null && location.longitude !== undefined
                        ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                        : `Unavailable (${location?.status ?? "not captured"})`}
                    </p>
                    {location && <p className="mt-1 text-[10px] text-khaki-600">Location check: {new Date(location.capturedAt).toLocaleString()}</p>}
                    <button type="button" onClick={() => void handleFamilyVerification(family.id)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-verified-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-verified-700"><UserCheck className="h-3.5 w-3.5" /> Confirm On-Site Inspection &amp; Verify</button>
                    <button type="button" onClick={() => void handleFamilyRejection(family.id)} className="ml-2 mt-3 inline-flex items-center gap-1.5 rounded-full border border-alert-500/40 px-3 py-1.5 text-xs font-semibold text-alert-700 hover:bg-alert-500/5"><XCircle className="h-3.5 w-3.5" /> Reject</button>
                  </div>
                  <div>
                    {family.impactProofImage?.dataUrl ? (
                      <a href={family.impactProofImage.dataUrl} target="_blank" rel="noreferrer" className="block">
                        <img src={family.impactProofImage.dataUrl} alt={`${family.id} proof of impact`} className="max-h-36 w-full rounded-md border border-paper-300 bg-paper-50 object-contain" />
                        <span className="mt-1 block truncate text-[10px] text-khaki-600">{family.impactProofImage.fileName} · open preview</span>
                      </a>
                    ) : <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-paper-400 text-xs text-khaki-500"><ImageIcon className="mr-1 h-4 w-4" /> No proof image</div>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
