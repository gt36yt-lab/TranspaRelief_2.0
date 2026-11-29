import { useState } from "react";
import { X } from "lucide-react";
import type { ReliefAllocation } from "../../types";
import { formatDate, formatPhp } from "../../lib/format";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { formatPhilippineLocation } from "../../data/philippineLocations";

export function ReceiptProofViewer({
  allocation,
  triggerLabel = "View Proof of Receipt",
}: {
  allocation: ReliefAllocation;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const { families } = useFamilyRegistry();
  const family = families.find((record) => record.id.toUpperCase() === allocation.familyId.toUpperCase());
  const location = family
    ? formatPhilippineLocation({ ...family, barangay: family.barangay })
    : allocation.barangay;

  if (
    allocation.status !== "claimed_verified"
    || !allocation.acknowledgementReceipt
    || !allocation.photoProof
    || !allocation.claimedAt
  ) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center text-xs font-semibold text-signal-700 underline underline-offset-2 hover:text-signal-600"
      >
        {triggerLabel}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`proof-title-${allocation.id}`}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-paper-300 bg-paper-50 p-5 shadow-2xl shadow-black/40 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-verified-700">Claimed &amp; Verified</span>
                <h2 id={`proof-title-${allocation.id}`} className="mt-1 font-display text-xl font-bold text-ink-950">
                  Proof of Relief Receipt
                </h2>
                <p className="mt-1 text-xs text-khaki-700">
                  {allocation.familyId} · {allocation.familyAlias} · {location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close proof of receipt"
                className="rounded-full p-2 text-khaki-600 hover:bg-paper-200 hover:text-ink-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 rounded-lg border border-paper-300 bg-white/70 p-4 text-xs sm:grid-cols-2">
              <p><span className="font-semibold text-ink-950">Verified at:</span> {formatDate(allocation.claimedAt)}</p>
              <p><span className="font-semibold text-ink-950">Allocated amount:</span> {formatPhp(allocation.allocatedAmountPhp)}</p>
              <p><span className="font-semibold text-ink-950">Source:</span> {allocation.sourceName}</p>
              {allocation.sourceReference && <p><span className="font-semibold text-ink-950">Reference:</span> <span className="break-all font-mono">{allocation.sourceReference}</span></p>}
              <div className="sm:col-span-2">
                <span className="font-semibold text-ink-950">Items handed over:</span>
                <ul className="mt-1 list-inside list-disc text-khaki-700">
                  {allocation.items.map((item, index) => <li key={`${allocation.id}-item-${index}`}>{item}</li>)}
                </ul>
              </div>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <figure>
                <figcaption className="mb-2 text-xs font-semibold text-ink-950">
                  {allocation.acknowledgementType === "electronic_signature" ? "Beneficiary e-signature" : "Signed acknowledgement receipt"}
                </figcaption>
                <img
                  src={allocation.acknowledgementReceipt.dataUrl}
                  alt="Signed acknowledgement receipt"
                  className="max-h-80 w-full rounded-xl border border-paper-300 bg-[#0D1524] object-contain p-2"
                />
              </figure>
              <figure>
                <figcaption className="mb-2 text-xs font-semibold text-ink-950">Beneficiary with received relief goods</figcaption>
                <img
                  src={allocation.photoProof.dataUrl}
                  alt="Photo proof of relief receipt"
                  className="max-h-80 w-full rounded-xl border border-paper-300 bg-[#0D1524] object-contain p-2"
                />
              </figure>
            </div>
            <p className="mt-4 text-[10px] text-khaki-600">These proof files are stored in this browser; verify the handover with the responsible LGU before relying on this record.</p>
          </section>
        </div>
      )}
    </>
  );
}
