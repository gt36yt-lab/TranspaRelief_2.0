import { Compass } from "lucide-react";
import { LGU_WALLET_ADDRESS, NETWORK } from "../../lib/stellar";
import { truncateAddress } from "../../lib/format";

export function Footer() {
  return (
    <footer className="border-t border-slate-700 bg-[#111827] text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 text-paper-50">
              <Compass className="h-4 w-4 text-signal-400" />
              <span className="font-display text-sm font-bold">TranspaRelief — Philippine Disaster Watch &amp; Tracker</span>
            </div>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-signal-400">
              Republic of the Philippines · Nationwide Relief Watch
            </p>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-paper-300/80">
              A disaster-response coordination prototype spanning the current PSGC region catalog, including NIR, across Luzon, Visayas, and Mindanao. Household, allocation, and ledger records are stored in this browser.
            </p>
            <div className="mt-4">
              <p className="font-mono text-[9px] uppercase tracking-widest text-paper-300/70">Frontline coordinating agencies</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["LGUs", "CDRRMO", "DSWD"].map((agency) => (
                  <span key={agency} className="rounded-full border border-orange-200/25 bg-orange-200/10 px-2.5 py-1 text-[10px] font-semibold text-orange-100">{agency}</span>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-paper-300/70">Coordinating System Participants: Provincial/Municipal DRRMOs, NDRRMC, and OCD.</p>
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-khaki-500">
              Configured Relief Treasury Wallet
            </div>
            <p className="mt-2 break-all font-mono text-xs text-paper-300/80">
              {truncateAddress(LGU_WALLET_ADDRESS, 10, 10)}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-verified-400">
              Stellar {NETWORK}
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-khaki-500">
              Public service transparency portal
            </div>
            <p className="mt-2 text-xs leading-relaxed text-paper-300/80">
              A civic technology prototype for transparent relief coordination. Figures shown are illustrative sample data, not a live disaster response.
            </p>
          </div>
        </div>
        <div className="mt-8 border-t border-ink-800 pt-5 text-[11px] text-paper-300/60">
          © {new Date().getFullYear()} TranspaRelief · Republic of the Philippines. Browser-local prototype environment.
        </div>
      </div>
    </footer>
  );
}
