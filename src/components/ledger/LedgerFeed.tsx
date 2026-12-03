import { ArrowDownLeft, ArrowUpRight, Copy, ExternalLink, ImageIcon, Receipt } from "lucide-react";
import { useState } from "react";
import type { LedgerEntry } from "../../types";
import { formatAsset, formatDate, formatPhp, truncateTxHash } from "../../lib/format";
import { EXPLORER_BASE } from "../../lib/stellar";
import { StampBadge } from "../ui/StampBadge";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { useDisasters } from "../../context/DisasterContext";
import { formatPhilippineLocation, LEGACY_FAMILY_LOCATION } from "../../data/philippineLocations";
import { notifyToast } from "../../lib/toast";
import { getReliefSourceLabel } from "../../lib/agencies";

export function LedgerEntryRow({ entry }: { entry: LedgerEntry }) {
  const [copyFeedback, setCopyFeedback] = useState<"copied" | "error" | null>(null);
  const isInflow = entry.type === "inflow";
  const isAutoAllocation = entry.type === "system_auto_allocation";
  const isOutflow = entry.type === "outflow";
  const isIllustrative = entry.type !== "system_auto_allocation" && entry.isIllustrative === true;
  const { families } = useFamilyRegistry();
  const { disasters } = useDisasters();
  const linkedFamilyId = isInflow
    ? entry.familyId ?? (entry.destination !== "general_fund" && !entry.disasterId ? entry.destination : undefined)
    : undefined;
  const linkedFamily = linkedFamilyId
    ? families.find((family) => family.id.toUpperCase() === linkedFamilyId.toUpperCase())
    : undefined;
  const linkedDisaster = isInflow && entry.disasterId
    ? disasters.find((disaster) => disaster.id === entry.disasterId)
    : undefined;
  const destinationLabel = linkedFamily
    ? `for ${linkedFamily.alias} · ${formatPhilippineLocation({ ...linkedFamily, barangay: linkedFamily.barangay })}`
    : linkedDisaster
      ? `${linkedDisaster.title} · ${formatPhilippineLocation(linkedDisaster)}`
      : isInflow && entry.reliefPool
        ? `to the ${entry.reliefPool} needs pool`
      : isInflow && entry.destination === "general_fund"
        ? "to the nationwide disaster response fund"
        : isInflow
          ? `earmarked for ${entry.destination}`
          : "";
  const outflowLocation = isOutflow ? formatPhilippineLocation({
    islandGroup: entry.islandGroup ?? LEGACY_FAMILY_LOCATION.islandGroup,
    region: entry.region ?? LEGACY_FAMILY_LOCATION.region,
    province: entry.province ?? LEGACY_FAMILY_LOCATION.province,
    cityMunicipality: entry.cityMunicipality ?? LEGACY_FAMILY_LOCATION.cityMunicipality,
    barangay: entry.barangaysServed.join(", "),
  }) : "";

  async function copyTransactionHash() {
    try {
      await navigator.clipboard.writeText(entry.txHash);
      setCopyFeedback("copied");
      notifyToast("Transaction hash copied to clipboard.");
      window.setTimeout(() => setCopyFeedback(null), 1800);
    } catch {
      setCopyFeedback("error");
      notifyToast("Could not copy the transaction hash. Check browser clipboard permissions.", "error");
      window.setTimeout(() => setCopyFeedback(null), 2500);
    }
  }

  return (
    <div className="rounded-2xl border border-[#0F172A] bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-400/70 hover:shadow-lg sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              isInflow
                ? "bg-verified-500/12 text-verified-600"
                : "bg-signal-500/12 text-signal-600"
            }`}
          >
            {isInflow ? (
              <ArrowDownLeft className="h-4 w-4" />
            ) : (
              <ArrowUpRight className="h-4 w-4" />
            )}
          </span>
          <div>
            {isAutoAllocation ? (
              <>
                <div className="text-sm font-semibold text-ink-950">System Auto-Allocation (Total Inflow)</div>
                <div className="mt-0.5 text-xs text-khaki-600">Priority-weighted distribution to verified disaster campaigns</div>
                <div className="mt-1 text-[10px] text-khaki-500">Informational allocation record · original contribution counted once in Total Inflow</div>
              </>
            ) : isInflow ? (
              <>
                <div className="text-sm font-semibold text-ink-950">
                  {entry.donorAlias}
                </div>
                <div className="mt-0.5 text-xs text-khaki-600">
                  {destinationLabel}
                </div>
                <div className="mt-1 text-[10px] text-khaki-500">Funding source: Public Donor Pool</div>
                {entry.isIllustrative && <div className="mt-1 text-[9px] font-semibold uppercase tracking-wide text-amber-800">Illustrative sample transaction</div>}
              </>
            ) : (
              <>
                <div className="text-sm font-semibold text-ink-950">
                  {entry.vendor}
                </div>
                <div className="mt-0.5 max-w-md text-xs text-khaki-600">
                  {entry.purpose}
                </div>
                <div className="mt-1 max-w-md text-[10px] text-khaki-500">{outflowLocation}</div>
                <div className="mt-1 text-[10px] text-khaki-500">Fulfilling agency: {entry.fulfillingAgency ? getReliefSourceLabel(entry.fulfillingAgency) : "Not recorded"}</div>
                {entry.isIllustrative && <div className="mt-1 text-[9px] font-semibold uppercase tracking-wide text-amber-800">Illustrative sample transaction</div>}
              </>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="font-mono-num text-sm font-semibold text-ink-950">
            {isInflow ? formatAsset(entry.assetAmount, entry.asset) : isAutoAllocation ? formatPhp(entry.allocation.contributionPhp) : formatPhp(entry.phpAmount)}
          </div>
          {isInflow && (
            <div className="font-mono-num text-[11px] text-khaki-600">
              ≈ {formatPhp(entry.phpEquivalent)}
            </div>
          )}
          {isAutoAllocation && <div className="font-mono-num text-[11px] text-khaki-600">allocated by system</div>}
        </div>
      </div>

      {isAutoAllocation && (
        <div className="mt-3 border-t border-paper-200 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-950">Campaign allocation breakdown</p>
          {entry.allocation.allocations.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {entry.allocation.allocations.map((share) => (
                <li key={share.disasterId} className="flex flex-wrap justify-between gap-2 text-xs text-khaki-700">
                  <span>{share.campaignTitle} · {share.priority}</span>
                  <span className="font-semibold text-ink-950">{formatPhp(share.amountPhp)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-khaki-600">No active verified campaign had an eligible funding gap.</p>
          )}
          {entry.allocation.unallocatedPhp > 0 && (
            <p className="mt-2 text-xs text-khaki-700">Held in whole-system reserve: <strong className="text-ink-950">{formatPhp(entry.allocation.unallocatedPhp)}</strong></p>
          )}
        </div>
      )}

      {isOutflow && entry.lineItems && entry.lineItems.length > 0 && (
        <div className="mt-3 rounded-lg border border-paper-200 bg-paper-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-950">Itemized relief allocation</p>
          <div className="mt-2 space-y-2">
            {entry.lineItems.map((item, index) => (
              <div key={`${item.label}-${index}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-[10px]">
                <span className="font-semibold text-ink-950">{item.quantity.toLocaleString("en-PH")} {item.unit} · {item.label}</span>
                <span className="font-mono-num text-khaki-700">{item.quantity.toLocaleString("en-PH")} {item.unit} × {formatPhp(item.unitPricePhp)} / unit = <strong className="text-ink-950">{formatPhp(item.totalPhp)}</strong></span>
              </div>
            ))}
          </div>
          {entry.deliveryStatus && (
            <p className="mt-2 text-[10px] font-semibold text-khaki-700">
              Delivery status: {entry.deliveryStatus === "delivered" ? "Delivered" : "In transit"}
              {entry.proofOfDeliveryHash && <span className="mt-1 block break-all font-mono font-normal">PoD receipt hash: {entry.proofOfDeliveryHash}</span>}
            </p>
          )}
        </div>
      )}

      {isOutflow && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-paper-200 pt-3 text-[11px] text-khaki-600">
          <span className="inline-flex items-center gap-1">
            <Receipt className="h-3 w-3" /> {entry.receiptImageNote}
          </span>
          <span className="inline-flex items-center gap-1">
            <ImageIcon className="h-3 w-3" /> {entry.deliveryPhotoNote}
          </span>
          <span>Served: {entry.barangaysServed.join(", ")}</span>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-paper-200 pt-3">
        <div className="flex items-center gap-2">
          <StampBadge
            label={isIllustrative ? "Illustrative sample" : "Confirmed on Ledger"}
            tone={isIllustrative ? "illustrative" : "verified"}
            className={isIllustrative ? "!border-emerald-700 !bg-emerald-100 !font-bold !text-emerald-900" : ""}
          />
          <span className="font-mono text-[11px] tabular-nums text-khaki-500">{formatDate(entry.timestamp)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${EXPLORER_BASE}/tx/${entry.txHash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-khaki-600 hover:text-ink-950"
          >
            {truncateTxHash(entry.txHash)}
            <ExternalLink className="h-3 w-3" />
          </a>
          <button type="button" onClick={copyTransactionHash} aria-label={`Copy transaction hash ${truncateTxHash(entry.txHash)}`} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-paper-300 px-2.5 text-[10px] font-semibold text-khaki-600 transition-colors hover:border-orange-400/40 hover:text-orange-200">
            <Copy className="h-3 w-3" />
            {copyFeedback === "copied" ? "Copied!" : copyFeedback === "error" ? "Copy failed" : "Copy hash"}
          </button>
        </div>
      </div>
    </div>
  );
}
