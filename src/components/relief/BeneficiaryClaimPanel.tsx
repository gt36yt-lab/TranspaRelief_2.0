import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CheckCircle2, Eraser, PackageCheck, Upload } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { useDonations } from "../../context/DonationContext";
import { compressEvidenceImage } from "../../lib/imageStorage";
import { formatDate, formatPhp } from "../../lib/format";
import { notifyToast } from "../../lib/toast";
import type { AcknowledgementType, ReliefAllocation, StoredEvidenceImage } from "../../types";
import { ReceiptProofViewer } from "./ReceiptProofViewer";

type AcknowledgementMode = "uploaded_scan" | "electronic_signature";

function AllocationClaimCard({ allocation }: { allocation: ReliefAllocation }) {
  const { user } = useAuth();
  const { confirmReliefReceived } = useFamilyRegistry();
  const { recordClaimUpdate } = useDonations();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [mode, setMode] = useState<AcknowledgementMode>("uploaded_scan");
  const [acknowledgement, setAcknowledgement] = useState<StoredEvidenceImage | null>(null);
  const [photoProof, setPhotoProof] = useState<StoredEvidenceImage | null>(null);
  const [hasSignature, setHasSignature] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const isAssignedBeneficiary = user?.role === "family"
    && Boolean(user.familyId)
    && user.familyId?.toUpperCase() === allocation.familyId.toUpperCase();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#111827";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
  }, []);

  function getCanvasPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
      y: (event.clientY - bounds.top) * (canvas.height / bounds.height),
    };
  }

  function beginSignature(event: PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const point = getCanvasPoint(event);
    drawingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(point.x, point.y);
  }

  function drawSignature(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const point = getCanvasPoint(event);
    context.lineTo(point.x, point.y);
    context.stroke();
    setHasSignature(true);
  }

  function endSignature() {
    drawingRef.current = false;
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    setHasSignature(false);
    if (mode === "electronic_signature") setAcknowledgement(null);
  }

  async function saveSignature() {
    const canvas = canvasRef.current;
    if (!canvas || !hasSignature) {
      setError("Draw your acknowledgement signature before saving it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => result ? resolve(result) : reject(new Error("The e-signature could not be prepared.")),
          "image/jpeg",
          0.9,
        );
      });
      const file = new File([blob], `${allocation.familyId}-acknowledgement.jpg`, { type: "image/jpeg" });
      setAcknowledgement(await compressEvidenceImage(file));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The e-signature could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadEvidence(file: File | undefined, setter: (evidence: StoredEvidenceImage) => void) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setter(await compressEvidenceImage(file));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The evidence image could not be processed.");
    } finally {
      setBusy(false);
    }
  }

  function confirmClaim() {
    if (!isAssignedBeneficiary) {
      setError(`Locked: only the assigned beneficiary (${allocation.familyId}) can confirm receipt.`);
      return;
    }
    if (!acknowledgement || !photoProof) {
      setError("Add a signed acknowledgement and a photo proof of receipt before confirming.");
      return;
    }
    try {
      const acknowledgementType: AcknowledgementType = mode;
      const claimed = confirmReliefReceived(allocation.id, acknowledgement, acknowledgementType, photoProof);
      setError(null);
      setConfirmation("Receipt confirmed. This allocation is now marked Claimed & Verified.");
      notifyToast("Relief receipt confirmed and marked Claimed & Verified.");
      try {
        recordClaimUpdate(claimed.familyId, claimed.id, claimed.relatedDonationIds, claimed.claimedAt);
      } catch (statusError) {
        setError(statusError instanceof Error
          ? `Claim confirmed, but donor status updates could not be saved: ${statusError.message}`
          : "Claim confirmed, but donor status updates could not be saved.");
      }
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : "The relief claim could not be confirmed.");
    }
  }

  return (
    <article className="rounded-xl border border-paper-300 bg-paper-50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-verified-600" />
            <h3 className="text-sm font-bold text-ink-950">Relief package · {allocation.familyId}</h3>
          </div>
          <p className="mt-1 text-[11px] text-khaki-600">
            {allocation.barangay} · Ready since {formatDate(allocation.allocatedAt)}
          </p>
        </div>
        {allocation.status === "claimed_verified" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-verified-500/30 bg-verified-500/10 px-2.5 py-1 text-[10px] font-semibold text-verified-700">
            <CheckCircle2 className="h-3 w-3" /> Claimed &amp; Verified
          </span>
        ) : (
          <span className="rounded-full border border-signal-500/30 bg-signal-500/10 px-2.5 py-1 text-[10px] font-semibold text-signal-700">
            Ready for Claiming
          </span>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-paper-200 bg-white/70 p-4">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span className="font-semibold text-ink-950">Allocated relief items</span>
          <span className="font-mono font-semibold text-ink-950">{formatPhp(allocation.allocatedAmountPhp)}</span>
        </div>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-khaki-700">
          {allocation.items.map((item, index) => <li key={`${allocation.id}-item-${index}`}>{item}</li>)}
        </ul>
        <p className="mt-2 text-[10px] text-khaki-600">
          Source: {allocation.sourceName}{allocation.sourceReference ? ` · Ref ${allocation.sourceReference}` : ""}
        </p>
      </div>

      {allocation.status === "claimed_verified" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-verified-700">Confirmed {allocation.claimedAt ? formatDate(allocation.claimedAt) : ""}</p>
          <ReceiptProofViewer allocation={allocation} />
        </div>
      ) : (
        <>
          {isAssignedBeneficiary && (
            <div className="mt-5 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-ink-950">Acknowledgement Receipt / Claim Form</h4>
                <p className="mt-1 text-xs text-khaki-700">Review and sign to confirm you received the exact package above.</p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white/60 p-4">
                <p className="font-mono text-[10px] uppercase tracking-widest text-khaki-600">Family ID: {allocation.familyId}</p>
                <ul className="mt-2 list-inside list-disc text-xs text-ink-950">
                  {allocation.items.map((item, index) => <li key={`receipt-${allocation.id}-${index}`}>{item}</li>)}
                </ul>
                <p className="mt-2 text-xs font-semibold text-ink-950">Total allocated amount: {formatPhp(allocation.allocatedAmountPhp)}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setMode("uploaded_scan"); setAcknowledgement(null); setError(null); }}
                  aria-pressed={mode === "uploaded_scan"}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${mode === "uploaded_scan" ? "border-ink-950 bg-ink-950 text-paper-50" : "border-paper-300 text-khaki-700"}`}
                >
                  Upload signed receipt
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("electronic_signature"); setAcknowledgement(null); setError(null); }}
                  aria-pressed={mode === "electronic_signature"}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${mode === "electronic_signature" ? "border-ink-950 bg-ink-950 text-paper-50" : "border-paper-300 text-khaki-700"}`}
                >
                  Draw e-signature
                </button>
              </div>

              {mode === "uploaded_scan" ? (
                <label className="block rounded-lg border border-dashed border-paper-400 p-4 text-xs text-khaki-700">
                  <span className="mb-2 flex items-center gap-2 font-semibold text-ink-950"><Upload className="h-4 w-4" /> Upload signed acknowledgement scan</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => void uploadEvidence(event.target.files?.[0], setAcknowledgement)}
                    className="block w-full text-xs"
                  />
                </label>
              ) : (
                <div>
                  <p className="mb-2 text-xs text-khaki-700">Draw your signature below using a mouse, touch, or stylus.</p>
                  <canvas
                    ref={canvasRef}
                    width={600}
                    height={180}
                    onPointerDown={beginSignature}
                    onPointerMove={drawSignature}
                    onPointerUp={endSignature}
                    onPointerCancel={endSignature}
                    aria-label="Draw acknowledgement e-signature"
                    className="h-36 w-full touch-none rounded-lg border border-paper-400 bg-white"
                  />
                  <div className="mt-2 flex flex-wrap gap-3">
                    <button type="button" onClick={clearSignature} className="inline-flex items-center gap-1 text-xs font-semibold text-khaki-700 hover:text-ink-950">
                      <Eraser className="h-3.5 w-3.5" /> Clear Signature
                    </button>
                    <button type="button" onClick={() => void saveSignature()} disabled={!hasSignature || busy} className="text-xs font-semibold text-verified-700 underline disabled:opacity-50">
                      {busy ? "Saving signature…" : "Use this e-signature"}
                    </button>
                  </div>
                </div>
              )}
              {acknowledgement && (
                <div className="rounded-lg border border-verified-500/30 bg-verified-500/5 p-3">
                  <p className="mb-2 text-xs font-semibold text-verified-700">Acknowledgement attached</p>
                  <img src={acknowledgement.dataUrl} alt="Compressed acknowledgement receipt preview" className="max-h-40 rounded-md border border-paper-300 bg-white object-contain" />
                </div>
              )}

              <label className="block rounded-lg border border-dashed border-paper-400 p-4 text-xs text-khaki-700">
                <span className="mb-2 block font-semibold text-ink-950">Photo Proof of Receipt</span>
                Upload a photo of the beneficiary with the received relief goods.
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => void uploadEvidence(event.target.files?.[0], setPhotoProof)}
                  className="mt-2 block w-full text-xs"
                />
              </label>
              {photoProof && <img src={photoProof.dataUrl} alt="Compressed proof of receipt preview" className="max-h-48 rounded-lg border border-paper-300 object-contain" />}

              <button
                type="button"
                onClick={confirmClaim}
                disabled={!acknowledgement || !photoProof || busy}
                className="w-full rounded-full bg-verified-500 px-5 py-3 text-sm font-bold text-ink-1000 hover:bg-verified-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Confirm Relief Received
              </button>
              {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
              {confirmation && <p role="status" className="text-xs font-semibold text-verified-700">{confirmation}</p>}
            </div>
          )}
          {!isAssignedBeneficiary && (
            <p className="mt-4 text-xs text-khaki-700">Locked: Only the assigned beneficiary ({allocation.familyId}) can confirm receipt.</p>
          )}
        </>
      )}
    </article>
  );
}

export function BeneficiaryClaimPanel() {
  const { user } = useAuth();
  const { reliefAllocations } = useFamilyRegistry();
  if (user?.role !== "family" || !user.familyId) return null;

  const familyAllocations = reliefAllocations.filter(
    (allocation) => allocation.familyId.toUpperCase() === user.familyId?.toUpperCase(),
  );
  const readyCount = familyAllocations.filter((allocation) => allocation.status === "ready_for_claiming").length;

  return (
    <section className={`mt-6 rounded-xl border p-5 ${readyCount ? "border-signal-500/40 bg-signal-500/5" : "border-paper-300 bg-paper-50"}`}>
      {readyCount > 0 ? (
        <>
          <span className="font-mono text-[10px] uppercase tracking-widest text-signal-700">Relief allocation notification</span>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-950">You have {readyCount} relief package{readyCount === 1 ? "" : "s"} ready for claiming</h2>
          <p className="mt-1 text-xs text-khaki-700">Only the signed-in beneficiary account linked to {user.familyId} can confirm handover.</p>
        </>
      ) : (
        <>
          <h2 className="font-display text-lg font-bold text-ink-950">My Relief Claims</h2>
          <p className="mt-1 text-xs text-khaki-700">No packages are ready for claiming for {user.familyId} yet.</p>
        </>
      )}
      {familyAllocations.length > 0 && (
        <div className="mt-4 space-y-4">
          {familyAllocations.map((allocation) => <AllocationClaimCard key={allocation.id} allocation={allocation} />)}
        </div>
      )}
    </section>
  );
}
