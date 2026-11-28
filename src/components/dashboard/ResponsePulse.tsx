import { Activity, ArrowRight, CheckCircle2, MapPinned, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { calamitySummary, getTotalNeededPhp } from "../../data/mockData";
import { formatNumber, formatPhp } from "../../lib/format";

export function ResponsePulse() {
  const { families } = useFamilyRegistry();
  const registeredBarangays = new Set(families.map((family) => family.barangay)).size;
  const deliveredFamilies = families.filter((family) => family.deliveryStatus === "delivered" || family.deliveryStatus === "claimed_verified").length;
  const fundProgress = Math.min(100, Math.round((calamitySummary.lguFundDisbursedPhp / calamitySummary.lguFundAllocatedPhp) * 100));
  const needsProgress = Math.min(100, Math.round((calamitySummary.lguFundDisbursedPhp / getTotalNeededPhp()) * 100));

  return (
    <section className="border-y border-paper-300 bg-paper-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-verified-700">
              <Activity className="h-3.5 w-3.5 animate-pulse-dot" /> Response pulse · updated from this registry
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink-950 sm:text-3xl">A clear view of the city response.</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-khaki-700">Track what is registered, what has moved, and where help is still needed across {calamitySummary.cityName}, {calamitySummary.provinceName}.</p>
          </div>
          <Link to="/ledger" className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified-700 hover:text-verified-600">Open public audit log <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-paper-300 bg-paper-100 p-4">
            <MapPinned className="h-5 w-5 text-signal-600" />
            <span className="mt-4 block font-mono-num text-2xl font-bold text-ink-950">{registeredBarangays}</span>
            <span className="mt-1 block text-xs text-khaki-700">of {calamitySummary.totalBarangays} barangays with registered families</span>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-100 p-4">
            <CheckCircle2 className="h-5 w-5 text-verified-600" />
            <span className="mt-4 block font-mono-num text-2xl font-bold text-ink-950">{deliveredFamilies}</span>
            <span className="mt-1 block text-xs text-khaki-700">sample household deliveries completed</span>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-100 p-4">
            <ShieldCheck className="h-5 w-5 text-alert-500" />
            <span className="mt-4 block font-mono-num text-2xl font-bold text-ink-950">{fundProgress}%</span>
            <span className="mt-1 block text-xs text-khaki-700">of the allocated fund disbursed</span>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-300"><div className="h-full rounded-full bg-verified-500" style={{ width: `${fundProgress}%` }} /></div>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-100 p-4">
            <Activity className="h-5 w-5 text-signal-600" />
            <span className="mt-4 block font-mono-num text-2xl font-bold text-ink-950">{needsProgress}%</span>
            <span className="mt-1 block text-xs text-khaki-700">of itemized needs covered</span>
            <span className="mt-3 block font-mono text-[10px] uppercase tracking-widest text-khaki-600">{formatPhp(calamitySummary.lguFundDisbursedPhp, { compact: true })} deployed</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-verified-500/25 bg-verified-500/5 px-4 py-3 text-xs text-khaki-700">
          <span><strong className="text-ink-950">{formatNumber(calamitySummary.affectedFamilies)} families</strong> are included in the current response picture.</span>
          <Link to="/help" className="inline-flex items-center gap-1 font-semibold text-verified-700">Need assistance? Reach the help desk <ArrowRight className="h-3 w-3" /></Link>
        </div>
      </div>
    </section>
  );
}