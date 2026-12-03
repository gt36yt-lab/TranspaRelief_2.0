import { useState } from "react";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { notifyToast } from "../../lib/toast";

const NATIONAL_DATA_KEYS = [
  "transparelief.disaster-watch",
  "transparelief.family-registry",
  "transparelief.family-registry.seed-version",
  "transparelief.offline-family-queue",
  "transparelief.needs-assessments",
  "transparelief.relief-allocations",
  "transparelief.help-requests",
  "transparelief.family-messages",
  "transparelief.confirmed-donations",
  "transparelief.donor-contribution-updates",
  "transparelief.payout-proposals",
  "transparelief.interagency-handoffs",
];

export function NationalDatasetSettings() {
  const [error, setError] = useState<string | null>(null);

  function resetNationalDataset() {
    setError(null);
    const confirmed = window.confirm(
      "Reset disaster reports, families, assessments, relief allocations, messages, donations, and handoff notes to the seeded national dataset? Your signed-in account will be kept.",
    );
    if (!confirmed) return;

    try {
      for (const key of NATIONAL_DATA_KEYS) window.localStorage.removeItem(key);
      notifyToast("National dataset reset. Reloading seeded records.");
      window.setTimeout(() => window.location.reload(), 350);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "The national dataset could not be reset.");
    }
  }

  return (
    <section className="space-y-5">
      <header>
        <p className="font-mono text-[10px] uppercase tracking-widest text-signal-700">System Administrator</p>
        <h2 className="mt-1 font-display text-xl font-bold text-ink-950">National Dataset Settings</h2>
        <p className="mt-1 text-sm leading-relaxed text-khaki-700">
          Restore the app’s illustrative disaster scenarios and sample family records for a fresh presentation. Your account profile and sign-in state are preserved.
        </p>
      </header>

      <div className="rounded-xl border border-alert-500/25 bg-alert-500/5 p-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-alert-700" />
          <div>
            <h3 className="text-sm font-bold text-ink-950">Destructive action</h3>
            <p className="mt-1 text-xs leading-relaxed text-khaki-700">
              Reset removes local operational records from this browser only. It cannot reset data stored in another browser or device.
            </p>
            <button type="button" onClick={resetNationalDataset} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-alert-500/35 bg-alert-500/10 px-4 py-2 text-xs font-bold text-alert-700 transition-colors hover:bg-alert-500/15">
              <RotateCcw className="h-4 w-4" /> Reset to Default National Dataset
            </button>
            {error && <p role="alert" className="mt-3 text-xs text-alert-700">{error}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
