import { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Droplet,
  ExternalLink,
  Loader2,
  Printer,
  Smartphone,
  CreditCard,
  Banknote,
  Wallet,
  Zap,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useWallet } from "../context/useWallet";
import { useDonations } from "../context/DonationContext";
import { useAuth } from "../context/AuthContext";
import { useFamilyRegistry } from "../context/FamilyRegistryContext";
import { useDisasters } from "../context/DisasterContext";
import { DonorContributionUpdates } from "../components/donations/DonorContributionUpdates";
import { InKindDonationForm } from "../components/donations/InKindDonationForm";
import { assetRates } from "../data/mockData";
import { formatAsset, formatPhp, phpToAsset, truncateAddress } from "../lib/format";
import { formatPhilippineLocation } from "../data/philippineLocations";
import { notifyToast } from "../lib/toast";
import { RELIEF_POOL_CATEGORIES, type DisasterReport, type Family, type ReliefPoolCategory, type WholeSystemAllocation } from "../types";
import { calculateWholeSystemAllocation, getDisasterTrackedFunding } from "../utils/wholeSystemAllocation";
import {
  CONTRACT_ID,
  EXPLORER_BASE,
  LGU_WALLET_ADDRESS,
  NETWORK,
  SOROBAN_RPC_URL,
  fundWithFriendbot,
  ensureTestnetAccount,
  invokeDonateSoroban,
  sendDonationPayment,
} from "../lib/stellar";

type Asset = "XLM" | "USDC" | "PHPC";
type PaymentMethod = "stellar" | "gcash" | "maya" | "paypal";
interface DonationReceipt {
  reference: string;
  amountPhp: number;
  asset: Asset;
  assetAmount: number;
  target: string;
  donorName?: string;
  donorEmail?: string;
  paymentMethod: PaymentMethod;
  network: string;
  recordedAt: string;
  onChain: boolean;
  wholeSystemAllocation?: WholeSystemAllocation;
}
const ASSETS: Asset[] = ["XLM"];
const PRESETS_PHP = [500, 1500, 5000, 15000];
const PAYMENT_METHODS: { id: PaymentMethod; label: string; description: string; icon: typeof Wallet }[] = [
  { id: "stellar", label: "Stellar", description: "On-chain XLM via Freighter", icon: Wallet },
  { id: "gcash", label: "GCash", description: "QR or payment link", icon: Smartphone },
  { id: "maya", label: "Maya", description: "Wallet checkout", icon: Banknote },
  { id: "paypal", label: "PayPal", description: "Card or PayPal balance", icon: CreditCard },
];

function makeLocalPaymentReference(method: PaymentMethod): string {
  return `${method.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
}

function WholeSystemAllocationPreview({ allocation }: { allocation: WholeSystemAllocation }) {
  return (
    <div className="rounded-lg border border-verified-500/25 bg-white/80 p-3" aria-live="polite">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-950">
        Instant allocation preview · {formatPhp(allocation.contributionPhp)} Total Inflow
      </p>
      {allocation.allocations.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {allocation.allocations.map((share) => (
            <li key={share.disasterId} className="flex flex-wrap justify-between gap-x-3 text-xs text-[#334155]">
              <span>{share.campaignTitle} · {share.priority}</span>
              <span className="font-semibold text-[#0F172A]">{formatPhp(share.amountPhp)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-[#334155]">No verified open disaster campaigns currently have a funding gap.</p>
      )}
      {allocation.unallocatedPhp > 0 && (
        <p className="mt-2 border-t border-paper-200 pt-2 text-xs text-[#334155]">
          Whole-system reserve (no remaining eligible funding gap): <strong className="text-[#0F172A]">{formatPhp(allocation.unallocatedPhp)}</strong>
        </p>
      )}
    </div>
  );
}

/** True when a live contract ID has been configured. */
const CONTRACT_READY = CONTRACT_ID.length > 0;

function isOpenCampaign(status: string): boolean {
  return status === "Verified" || status === "Active Response" || status === "Recovery";
}

function getCategoryEquivalent(category: ReliefPoolCategory, campaign: DisasterReport, families: Family[]): string | null {
  const keywords: Record<ReliefPoolCategory, RegExp> = {
    "Food & Water": /food|rice|water/i,
    "Shelter & Roofing": /shelter|tarpaulin|roof|sheet/i,
    "Medical & Hygiene": /medical|medicine|hygiene|sanitary/i,
    "Livelihood Recovery": /livelihood|seed|tool|fishing/i,
  };
  const needs = families
    .filter((family) => {
      const disasterName = family.disasterName.trim().toLocaleLowerCase("en");
      return disasterName === campaign.title.trim().toLocaleLowerCase("en")
        || disasterName === campaign.id.trim().toLocaleLowerCase("en");
    })
    .flatMap((family) => family.needs)
    .filter((need) => need.unitCostPhp > 0 && keywords[category].test(need.label));
  const example = needs[0];
  if (!example) return null;
  const units = Math.floor(2500 / example.unitCostPhp);
  return units > 0 ? `₱2,500 ≈ ${units} × ${example.label} at verified request unit cost` : null;
}

export default function DonatePage() {
  const [params, setSearchParams] = useSearchParams();
  const [donationMode, setDonationMode] = useState<"monetary" | "in-kind">("monetary");
  const disasterId = params.get("disaster");
  const [poolSelection, setPoolSelection] = useState<{ disasterId: string | null; pool: ReliefPoolCategory } | null>(null);
  const [wholeSystemSelected, setWholeSystemSelected] = useState(false);
  const [selectedPath, setSelectedPath] = useState<"national" | "campaign" | null>(null);
  const activePath = selectedPath ?? (disasterId ? "campaign" : "national");
  const [categoryMode, setCategoryMode] = useState(false);
  const selectedPool = poolSelection?.disasterId === disasterId ? poolSelection.pool : null;
  const { families } = useFamilyRegistry();
  const { disasters } = useDisasters();

  const disasterCampaign = useMemo(
    () => disasters.find((report) => report.id === disasterId && isOpenCampaign(report.status)) ?? null,
    [disasterId, disasters],
  );
  const activeCampaign = wholeSystemSelected ? null : disasterCampaign;

  function selectReliefPool(pool: ReliefPoolCategory | null) {
    setWholeSystemSelected(false);
    setPoolSelection(pool ? { disasterId, pool } : null);
  }

  function selectMonetaryCampaign(campaignId: string) {
    const nextParams = new URLSearchParams(params);
    if (campaignId) {
      nextParams.set("disaster", campaignId);
      setSelectedPath("campaign");
      setWholeSystemSelected(false);
    } else {
      nextParams.delete("disaster");
      setSelectedPath("national");
      setWholeSystemSelected(true);
    }
    setPoolSelection(null);
    setCategoryMode(false);
    setSearchParams(nextParams, { replace: true });
  }
  const { address, status, balances, network, connect } = useWallet();
  const { donations, addDonation } = useDonations();
  const { user, setDisplayNamePublic } = useAuth();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("stellar");
  const [asset, setAsset] = useState<Asset>("XLM");
  const [displayNamePublic, setDisplayNamePublicState] = useState(
    user?.role === "donor" ? user.displayNamePublic ?? true : true,
  );
  const [publicDonorName, setPublicDonorName] = useState(
    user?.role === "donor" || user?.role === "public" ? user.name : "",
  );
  const [phpAmount, setPhpAmount] = useState(1500);

  const [friendbotState, setFriendbotState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [sendState, setSendState] = useState<"idle" | "signing" | "submitting" | "done" | "error">("idle");
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  /** Whether the last successful tx went through the Soroban contract. */
  const [usedContract, setUsedContract] = useState(false);

  const rate = assetRates.find((r) => r.asset === asset)?.phpRate ?? 1;
  const assetAmount = phpToAsset(phpAmount, rate);

  const memoText = activeCampaign
    ? `${activeCampaign.id}${selectedPool ? ` ${selectedPool}` : ""} relief`
    : selectedPool ? `${selectedPool} relief pool` : wholeSystemSelected ? "TranspaRelief whole-system relief pool" : "TranspaRelief donation";

  const openCampaigns = disasters.filter((report) => isOpenCampaign(report.status));
  const campaignFunding = activeCampaign
    ? getDisasterTrackedFunding(activeCampaign, donations, families)
    : 0;
  const campaignTarget = activeCampaign?.totalVerifiedNeedPhp ?? activeCampaign?.estimatedImpactPhp ?? 0;
  const campaignProgress = campaignTarget > 0
    ? Math.min(100, (campaignFunding / campaignTarget) * 100)
    : 0;

  async function handleFriendbot() {
    if (!address) return;
    setFriendbotState("loading");
    const res = await fundWithFriendbot(address);
    setFriendbotState("error" in res ? "error" : "done");
  }

  async function handleSend() {
    setAllocationError(null);
    setReceipt(null);
    if (!activeCampaign && !selectedPool && !wholeSystemSelected) {
      setSendState("error");
      setErrorMsg("Choose the whole-system relief pool, an open disaster campaign, or a needs category before donating.");
      return;
    }
    if (!Number.isFinite(phpAmount) || phpAmount < 1) {
      setSendState("error");
      setErrorMsg("Enter a valid donation amount of at least ₱1.");
      return;
    }
    if (paymentMethod !== "stellar") {
      setSendState("submitting");
      setErrorMsg(null);
      setUsedContract(false);
      await new Promise((resolve) => window.setTimeout(resolve, 900));
      const reference = makeLocalPaymentReference(paymentMethod);
      setSendState("done");
      recordDonation(reference, "PHPC");
      return;
    }

    if (!address) return;
    setSendState("signing");
    setErrorMsg(null);
    setUsedContract(false);

    const expectedNetwork = NETWORK === "testnet" ? "TESTNET" : "PUBLIC";
    if (network && network.toUpperCase() !== expectedNetwork) {
      setSendState("error");
      setErrorMsg(`Freighter is connected to ${network}. Switch Freighter to ${expectedNetwork} and reconnect.`);
      return;
    }

    if (NETWORK === "testnet") {
      const [donor, treasury] = await Promise.all([
        ensureTestnetAccount(address),
        ensureTestnetAccount(LGU_WALLET_ADDRESS),
      ]);
      if ("error" in donor) {
        setSendState("error");
        setErrorMsg(donor.error);
        return;
      }
      if ("error" in treasury) {
        setSendState("error");
        setErrorMsg(treasury.error);
        return;
      }
    }

    // --- Path A: Soroban contract (XLM only, contract must be deployed) ---
    if (asset === "XLM" && CONTRACT_READY) {
      const xlmStr = assetAmount.toFixed(7);
      // Phase label: signing
      setSendState("signing");
      const result = await invokeDonateSoroban({
        donorPublicKey: address,
        amountXlm: xlmStr,
        memoText,
      });
      if ("error" in result) {
        setSendState("error");
        setErrorMsg(result.error);
        return;
      }
      // While we were waiting the state may still be "signing"; flip to submitting
      // to show the polling banner, then done when the hash comes back.
      setSendState("submitting");
      setSendState("done");
      setUsedContract(true);
      recordDonation(result.hash);
      return;
    }

    // --- Path B: Classic XLM Horizon payment (fallback / non-XLM) ---
    const result = await sendDonationPayment({
      sourcePublicKey: address,
      destinationPublicKey: LGU_WALLET_ADDRESS,
      amount: assetAmount.toFixed(7),
      memoText,
    });
    if ("error" in result) {
      setSendState("error");
      setErrorMsg(result.error);
      return;
    }
    setSendState("done");
    recordDonation(result.hash);
  }

  function recordDonation(hash: string, donationAsset: Asset = asset) {
    if (!address && paymentMethod === "stellar") return;
    const campaign = activeCampaign;
    if (!campaign && !selectedPool && !wholeSystemSelected) {
      setAllocationError("The payment completed but no funding target was selected for its local tracking record.");
      return;
    }
    const wholeSystemAllocation = wholeSystemSelected
      ? calculateWholeSystemAllocation(phpAmount, openCampaigns, donations, families)
      : undefined;
    const walletAlias = address ? `Freighter Wallet ••••${address.slice(-4)}` : "Community Donor";
    const recordedAt = new Date().toISOString();
    const contributionTarget = campaign?.title
      ?? (selectedPool ? `${selectedPool} needs category pool` : "Whole-System Relief Pool (Total Inflow)");
    const donorIdentityName = user?.role === "public" ? user.name : publicDonorName.trim();
    const donation = {
      id: `live-${hash}`,
      type: "inflow",
      txHash: hash,
      donorAlias: displayNamePublic ? publicDonorName.trim() || (user?.role === "public" ? user.name : walletAlias) : "Anonymous Donor",
      asset: donationAsset,
      assetAmount: donationAsset === asset ? assetAmount : phpAmount,
      phpEquivalent: phpAmount,
      destination: campaign?.id ?? (selectedPool ? `relief-pool:${selectedPool}` : "general_fund"),
      timestamp: recordedAt,
      donorPublic: displayNamePublic,
      ...(user?.role === "donor" || user?.role === "public" ? { donorUserId: user.id } : {}),
      ...(user?.email ? { donorEmail: user.email } : {}),
      ...(address ? { donorWalletAddress: address } : {}),
      ...(donorIdentityName ? { donorIdentityName } : {}),
      ...(campaign ? { disasterId: campaign.id } : {}),
      ...(selectedPool ? { reliefPool: selectedPool } : {}),
      ...(wholeSystemAllocation ? { wholeSystemAllocation } : {}),
    } as const;
    try {
      addDonation(donation);
      notifyToast(wholeSystemAllocation
        ? "Whole-system contribution recorded and distributed by campaign priority."
        : "Contribution recorded for the selected campaign or needs pool.");
    } catch (donationSaveError) {
      setAllocationError(
        donationSaveError instanceof Error
          ? `Donation completed, but its local status update could not be saved: ${donationSaveError.message}`
          : "Donation completed, but its local status update could not be saved.",
      );
    }
    setReceipt({
      reference: hash,
      amountPhp: phpAmount,
      asset: donationAsset,
      assetAmount: donationAsset === asset ? assetAmount : phpAmount,
      target: contributionTarget,
      ...(user?.role === "public" ? { donorName: user.name } : publicDonorName.trim() ? { donorName: publicDonorName.trim() } : {}),
      ...(user?.email ? { donorEmail: user.email } : {}),
      paymentMethod,
      network: paymentMethod === "stellar" ? NETWORK : "Local simulation",
      recordedAt,
      onChain: paymentMethod === "stellar",
      ...(wholeSystemAllocation ? { wholeSystemAllocation } : {}),
    });
  }

  function downloadReceipt() {
    if (!receipt) return;
    const file = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TranspaRelief-receipt-${receipt.reference.slice(0, 12)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notifyToast("Donation confirmation downloaded as JSON.");
  }

  const heading = activeCampaign ? `Support ${activeCampaign.title}` : selectedPool ? `Support ${selectedPool}` : wholeSystemSelected ? "Whole-System Relief Pool" : "Choose how to help";

  const subhead = activeCampaign
    ? `Contributions are tagged to ${activeCampaign.id} for campaign tracking across ${activeCampaign.region}, Philippines.`
    : selectedPool
      ? `Your contribution supports the ${selectedPool} needs category pool. Donors cannot direct funds to an individual household.`
      : wholeSystemSelected
        ? "Contributions go directly into TranspaRelief's Total Inflow and are automatically allocated across active verified disasters based on Priority Tier (Wave 1 Very High Priority first) and current funding shortfall."
      : "Choose a verified disaster campaign or a needs category pool. Donors cannot direct funds to an individual household.";

  const isBusy = sendState === "signing" || sendState === "submitting";
  const canSend = status === "connected" && asset === "XLM" && !isBusy;
  const wholeSystemPreview = Number.isFinite(phpAmount) && phpAmount > 0
    ? calculateWholeSystemAllocation(phpAmount, openCampaigns, donations, families)
    : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">
        {donationMode === "monetary" ? "Donate via Stellar" : "In-Kind Relief Goods Pledge"}
      </span>
      <h1 className="mt-1 font-display text-3xl font-bold text-ink-950">
        {donationMode === "monetary" ? heading : "Pledge Specific Relief Goods"}
      </h1>
      <p className="mt-2 max-w-xl text-sm text-khaki-700">
        {donationMode === "monetary" ? subhead : "Provide goods directly to a selected active disaster campaign. No monetary payment is collected in this flow."}
      </p>

      <section aria-label="Donation type" className="mt-5 rounded-2xl border-2 border-slate-950 bg-slate-950 p-2 shadow-md">
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={donationMode === "monetary"}
            onClick={() => setDonationMode("monetary")}
            className={`min-h-14 rounded-xl px-4 py-3 text-left text-sm font-bold transition-colors ${donationMode === "monetary" ? "bg-white text-slate-950 ring-2 ring-emerald-300" : "bg-slate-800 text-white hover:bg-slate-700"}`}
          >
            Monetary Donation (PHP / Crypto)
          </button>
          <button
            type="button"
            aria-pressed={donationMode === "in-kind"}
            onClick={() => setDonationMode("in-kind")}
            className={`min-h-14 rounded-xl px-4 py-3 text-left text-sm font-bold transition-colors ${donationMode === "in-kind" ? "bg-emerald-300 text-slate-950 ring-2 ring-white" : "bg-slate-800 text-white hover:bg-slate-700"}`}
          >
            Specific Relief Goods (In-Kind)
          </button>
        </div>
      </section>

      {donationMode === "monetary" ? <>
      <label className="mt-4 block rounded-xl border border-paper-300 bg-paper-50 p-4 text-xs font-semibold text-ink-950">
        Target disaster campaign <span className="font-normal text-khaki-600">(optional for the national rapid-response pool)</span>
        <select
          value={activeCampaign?.id ?? ""}
          onChange={(event) => selectMonetaryCampaign(event.target.value)}
          className="mt-2 w-full rounded-lg border border-paper-300 bg-white px-3 py-3 text-sm text-ink-950"
        >
          <option value="">No specific campaign — use the national pool or choose Path B below</option>
          {openCampaigns.map((report) => (
            <option key={report.id} value={report.id}>{report.id} · {report.title}</option>
          ))}
        </select>
      </label>
      <section className="mt-5 space-y-3">
        <button
          type="button"
          aria-expanded={activePath === "national"}
          onClick={() => {
            setSelectedPath("national");
            setWholeSystemSelected(true);
            setPoolSelection(null);
            setCategoryMode(false);
            setSendState("idle");
            setErrorMsg(null);
          }}
          className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left ${activePath === "national" ? "border-emerald-500/50 bg-emerald-500/10" : "border-paper-300 bg-paper-50"}`}
        >
          <span>
            <span className="block text-sm font-bold text-ink-950">Path A — National Rapid Response Pool</span>
            <span className="mt-1 block text-xs text-khaki-700">Flexible reserve for the most urgent verified funding gap.</span>
          </span>
          {activePath === "national" ? <ChevronUp className="h-4 w-4 text-emerald-700" /> : <ChevronDown className="h-4 w-4 text-khaki-600" />}
        </button>
        {activePath === "national" && (
          <div className="rounded-xl border border-paper-300 bg-paper-50 p-4">
            <span className="inline-flex rounded-full border border-verified-500/40 bg-verified-500/10 px-2.5 py-1 font-mono text-[9px] font-bold tracking-widest text-verified-700">AUTOMATIC PRIORITY DISTRIBUTION</span>
            <p className="mt-2 text-xs leading-relaxed text-khaki-700">Administrators deploy this flexible reserve to the active calamity with the most urgent verified shortfall. No household receives a direct donation.</p>
            {wholeSystemPreview && <div className="mt-3"><WholeSystemAllocationPreview allocation={wholeSystemPreview} /></div>}
            <button type="button" onClick={() => { setWholeSystemSelected(true); setPoolSelection(null); }} className="mt-3 min-h-11 rounded-full bg-verified-500 px-4 py-2 text-sm font-semibold text-ink-1000 hover:bg-verified-400">
              {wholeSystemSelected ? "National pool selected" : "Select National Rapid Response Pool"}
            </button>
          </div>
        )}

        <button
          type="button"
          aria-expanded={activePath === "campaign"}
          onClick={() => {
            setSelectedPath("campaign");
            setWholeSystemSelected(false);
          }}
          className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left ${activePath === "campaign" ? "border-orange-400/50 bg-orange-50" : "border-paper-300 bg-paper-50"}`}
        >
          <span>
            <span className="block text-sm font-bold text-ink-950">Path B — Specific Disaster Campaign</span>
            <span className="mt-1 block text-xs text-khaki-700">Fund the campaign directly or choose a local relief category.</span>
          </span>
          {activePath === "campaign" ? <ChevronUp className="h-4 w-4 text-orange-800" /> : <ChevronDown className="h-4 w-4 text-khaki-600" />}
        </button>
        {activePath === "campaign" && (
          <div className="rounded-xl border border-paper-300 bg-paper-50 p-4">
            {activeCampaign ? (
              <div className="rounded-lg border border-orange-200 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-orange-800">{activeCampaign.id} · {activeCampaign.status}</span>
                    <h2 className="mt-1 text-sm font-bold text-ink-950">{activeCampaign.title}</h2>
                    <p className="mt-1 text-xs text-khaki-700">{formatPhilippineLocation(activeCampaign)} · {activeCampaign.barangaysAffected.join(", ")}</p>
                  </div>
                  <Link to="/" className="text-xs font-semibold text-signal-700 underline underline-offset-2">Disaster Watch</Link>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper-200"><div className="h-full rounded-full bg-verified-500" style={{ width: `${campaignProgress}%` }} /></div>
                <p className="mt-1 flex justify-between text-[10px] text-khaki-600"><span>{formatPhp(campaignFunding)} tracked</span><span>{campaignProgress.toFixed(1)}% of target need</span></p>
              </div>
            ) : (
              <>
                <p className="text-xs text-khaki-700">Choose an open, verified disaster campaign. Donate from a Disaster Watch page to preselect its campaign.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {openCampaigns.map((report) => <Link key={report.id} onClick={() => { setWholeSystemSelected(false); setPoolSelection(null); setSelectedPath("campaign"); }} to={`/donate?disaster=${encodeURIComponent(report.id)}`} className="rounded-lg border border-paper-300 bg-white p-3 transition-colors hover:border-signal-500">
                    <span className="font-mono text-[9px] uppercase tracking-wide text-khaki-500">{report.islandGroup} · {report.region}</span>
                    <span className="mt-1 block text-xs font-semibold text-ink-950">{report.title}</span>
                    <span className="mt-1 block text-[10px] text-khaki-600">{report.cityMunicipality}, {report.province} · {report.status}</span>
                    <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-verified-700">Select campaign <ArrowRight className="h-3 w-3" /></span>
                  </Link>)}
                  {openCampaigns.length === 0 && <p className="text-xs text-khaki-600">No open disaster campaigns are available.</p>}
                </div>
              </>
            )}

            {activeCampaign && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-ink-950">Choose how your campaign contribution is allocated</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => { setCategoryMode(false); selectReliefPool(null); }} aria-pressed={!categoryMode} className={`rounded-lg border p-3 text-left ${!categoryMode ? "border-verified-500 bg-verified-500/10" : "border-paper-300 bg-white"}`}>
                    <span className="block text-xs font-bold text-ink-950">Most Urgent Needs</span>
                    <span className="mt-1 block text-[10px] text-khaki-700">Default · local responders allocate by verified ground priorities.</span>
                  </button>
                  <button type="button" onClick={() => setCategoryMode(true)} aria-pressed={categoryMode} className={`rounded-lg border p-3 text-left ${categoryMode ? "border-verified-500 bg-verified-500/10" : "border-paper-300 bg-white"}`}>
                    <span className="block text-xs font-bold text-ink-950">Specific Relief Category</span>
                    <span className="mt-1 block text-[10px] text-khaki-700">Tag the campaign transaction for Proof-of-Delivery tracking.</span>
                  </button>
                </div>
                {categoryMode && (
                  <div className="mt-3 rounded-lg border border-paper-200 bg-white p-3">
                    <p className="text-[11px] text-khaki-700">Select a verified local shortage. The campaign ID and category are recorded together for ledger and delivery tracking.</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {RELIEF_POOL_CATEGORIES.map((pool) => (
                        <button key={pool} type="button" onClick={() => { selectReliefPool(pool); setSendState("idle"); setErrorMsg(null); }} aria-pressed={selectedPool === pool} className={`min-h-11 rounded-lg border p-3 text-left text-xs font-semibold text-ink-950 ${selectedPool === pool ? "border-verified-500 bg-verified-500/10 ring-1 ring-verified-400/40" : "border-paper-300 hover:border-verified-500"}`}>
                          <span className="block">{pool}</span>
                          <span className="mt-1 block text-[10px] font-medium text-khaki-700">
                            {getCategoryEquivalent(pool, activeCampaign, families) ?? "Unit equivalent unavailable: no verified priced request is linked."}
                          </span>
                        </button>
                      ))}
                    </div>
                    {selectedPool && <p className="mt-2 text-xs font-semibold text-verified-700">Selected: {selectedPool} · PoD tracking enabled for this campaign contribution.</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {(activeCampaign || selectedPool || wholeSystemSelected) && <>
      {/* Contract status pill */}
      <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-paper-300 bg-paper-50 px-3 py-1 text-[11px] font-mono text-khaki-600">
        <Zap className={`h-3 w-3 ${CONTRACT_READY ? "text-verified-500" : "text-khaki-400"}`} />
        {CONTRACT_READY ? (
          <>
            Contract:{" "}
            <a
              href={`${EXPLORER_BASE}/contract/${CONTRACT_ID}`}
              target="_blank"
              rel="noreferrer"
              className="text-verified-600 underline hover:text-verified-500"
            >
              {CONTRACT_ID.slice(0, 8)}…{CONTRACT_ID.slice(-6)}
            </a>
            {" · "}{NETWORK}
          </>
        ) : (
          "Contract not deployed — set VITE_CONTRACT_ID in .env"
        )}
      </div>

      {/* ── Step 2: Payment method ── */}
      <section className="mt-8 rounded-xl border border-paper-300 bg-paper-50 p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-ink-950">
            2. Choose a payment method
          </h2>
          {paymentMethod === "stellar" && status === "connected" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-verified-500/12 px-2.5 py-1 text-[11px] font-semibold text-verified-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Connected
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {PAYMENT_METHODS.map((method) => {
            const Icon = method.icon;
            return <button key={method.id} type="button" onClick={() => { setPaymentMethod(method.id); setSendState("idle"); setErrorMsg(null); }} className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${paymentMethod === method.id ? "border-signal-500 bg-signal-500/5" : "border-paper-300 hover:border-signal-400"}`}><Icon className={`h-5 w-5 ${paymentMethod === method.id ? "text-signal-600" : "text-khaki-500"}`} /><span><span className="block text-sm font-semibold text-ink-950">{method.label}</span><span className="block text-[11px] text-khaki-600">{method.description}</span></span></button>;
          })}
        </div>

        {paymentMethod === "stellar" && status !== "connected" ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={connect}
              disabled={status === "connecting"}
              className="inline-flex items-center gap-2 rounded-full bg-signal-500 px-5 py-2.5 text-sm font-semibold text-ink-1000 hover:bg-signal-400 disabled:opacity-60"
            >
              <Wallet className="h-4 w-4" />
              {status === "connecting" ? "Connecting…" : "Connect Freighter"}
            </button>
            {status === "unavailable" && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-alert-600">
                <AlertCircle className="h-3.5 w-3.5" />
                Freighter extension not detected.{" "}
                <a
                  href="https://www.freighter.app/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Install it
                </a>{" "}
                and refresh.
              </p>
            )}
            {status === "error" && (
              <p className="mt-3 text-xs text-alert-600">Connection was declined.</p>
            )}
          </div>
        ) : paymentMethod === "stellar" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-paper-300 bg-paper-100 p-3">
            <span className="font-mono text-xs text-ink-950">
              {address && truncateAddress(address)}
            </span>
            <div className="flex items-center gap-3">
              {Array.isArray(balances) && balances.length > 0 && (
                <span className="font-mono-num text-xs text-khaki-700">
                  {Number(balances[0].balance).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}{" "}
                  {balances[0].code}
                </span>
              )}
              {NETWORK === "testnet" && (
                <button
                  type="button"
                  onClick={handleFriendbot}
                  disabled={friendbotState === "loading"}
                  className="inline-flex items-center gap-1 rounded-full border border-paper-300 px-3 py-1 text-[11px] font-semibold text-khaki-700 hover:border-signal-500 hover:text-signal-600 disabled:opacity-60"
                >
                  <Droplet className="h-3 w-3" />
                  {friendbotState === "loading"
                    ? "Funding…"
                    : friendbotState === "done"
                      ? "Funded ✓"
                      : "Fund with Friendbot"}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-lg border border-signal-500/30 bg-signal-500/5 p-3 text-xs leading-relaxed text-khaki-700"><strong className="text-ink-950">Local checkout simulation.</strong> This simulates a provider handoff and records a local reference. GCash, Maya, and PayPal settlement requires a verified payment-provider integration.</p>
        )}
      </section>

      {/* ── Step 2: Amount ── */}
      <section className="mt-4 rounded-xl border border-paper-300 bg-paper-50 p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
        <h2 className="font-display text-base font-bold text-ink-950">
          2. Choose an amount
        </h2>

        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS_PHP.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhpAmount(p)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                phpAmount === p
                  ? "border-[#D6CEC0] bg-[#FCF9F2] text-[#0F172A] shadow-sm"
                  : "border-[#D6CEC0] bg-[#F0EBE0] text-[#4A453E] hover:border-[#C2410C]"
              }`}
            >
              {formatPhp(p, { compact: true })}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_140px]">
          <label className="text-xs font-medium text-ink-950">
            Amount (₱)
            <input
              type="number"
              min={1}
              value={phpAmount}
              onChange={(e) => setPhpAmount(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm font-mono focus:border-signal-500"
            />
          </label>
          <label className="text-xs font-medium text-ink-950">
            Asset
            <select
              value={asset}
              onChange={(e) => setAsset(e.target.value as Asset)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
            >
              {ASSETS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-khaki-600">The configured Stellar payment route currently supports native XLM only.</p>

        <div className="mt-4 rounded-lg border border-verified-500/30 bg-verified-500/5 p-3 text-sm">
          You're sending{" "}
          <span className="font-mono-num font-semibold text-ink-950">
            {formatAsset(assetAmount, asset)}
          </span>{" "}
          <span className="text-khaki-600">
            (≈ {formatPhp(phpAmount)} at today's rate)
          </span>
        </div>

      </section>

      <section className="mt-4 rounded-xl border border-signal-500/30 bg-signal-500/5 p-5">
        <h2 className="mb-3 font-display text-base font-bold text-ink-950">2. Donor details</h2>
        <label className="flex items-start gap-3 text-sm font-semibold text-ink-950">
          <input
            type="checkbox"
            checked={displayNamePublic}
            onChange={(event) => {
              const nextValue = event.target.checked;
              setDisplayNamePublicState(nextValue);
              setDisplayNamePublic(nextValue);
            }}
            className="mt-1"
          />
          <span>
            Display My Name Publicly
            <span className="mt-1 block text-xs font-normal leading-relaxed text-khaki-700">
              {displayNamePublic ? "Your selected name will appear in the public ledger." : "The public ledger will show Anonymous Donor. Your transaction hash and amount remain visible."}
            </span>
          </span>
        </label>
        {displayNamePublic && (
          <label className="mt-4 block text-xs font-medium text-ink-950">
            Public donor name <span className="font-normal text-khaki-600">(optional)</span>
            <input
              value={publicDonorName}
              onChange={(event) => setPublicDonorName(event.target.value)}
              placeholder={user?.role === "donor" || user?.role === "public" ? user.name : "Community donor"}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm focus:border-signal-500"
            />
          </label>
        )}
      </section>

      {/* ── Step 3: Confirm & send ── */}
      <section className="mt-4 rounded-xl border border-paper-300 bg-paper-50 p-6">
        <h2 className="font-display text-base font-bold text-ink-950">
          3. Confirm &amp; sign
        </h2>

        <div className="mt-3 space-y-1.5 text-xs text-khaki-700">
          <div className="flex justify-between">
            <span>Route</span>
            <span className="font-mono">
              {paymentMethod !== "stellar"
                ? `${PAYMENT_METHODS.find((method) => method.id === paymentMethod)?.label} simulation → local ledger`
                : asset === "XLM" && CONTRACT_READY
                ? "Soroban contract → configured relief treasury"
                : "Classic Horizon payment → configured relief treasury"}
            </span>
          </div>
          {asset === "XLM" && CONTRACT_READY && (
            <div className="flex justify-between">
              <span>Contract</span>
              <span className="font-mono">
                {CONTRACT_ID.slice(0, 8)}…{CONTRACT_ID.slice(-6)}
              </span>
            </div>
          )}
          {paymentMethod === "stellar" && <div className="flex justify-between">
            <span>Destination</span>
            <span className="font-mono">{truncateAddress(LGU_WALLET_ADDRESS)}</span>
          </div>}
          <div className="flex justify-between">
            <span>Memo tag</span>
            <span className="font-mono">{memoText}</span>
          </div>
          {paymentMethod === "stellar" && <div className="flex justify-between">
            <span>Network</span>
            <span className="font-mono capitalize">{NETWORK}</span>
          </div>}
          {paymentMethod === "stellar" && <div className="flex justify-between">
            <span>RPC</span>
            <span className="font-mono truncate max-w-[200px]">{SOROBAN_RPC_URL.replace("https://", "")}</span>
          </div>}
        </div>

        <button
          type="button"
          onClick={handleSend}
          disabled={paymentMethod === "stellar" ? !canSend : isBusy}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-verified-500 px-5 py-3 text-sm font-semibold text-ink-1000 hover:bg-verified-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sendState === "signing" && paymentMethod === "stellar" && (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Waiting for Freighter…
            </>
          )}
          {sendState === "submitting" && (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> {paymentMethod === "stellar" ? "Confirming on-chain…" : "Recording local checkout simulation…"}
            </>
          )}
          {(sendState === "idle" || sendState === "done" || sendState === "error") && (
            <>
              {paymentMethod === "stellar" ? `Sign & send ${formatAsset(assetAmount, asset)}` : `Continue with ${PAYMENT_METHODS.find((method) => method.id === paymentMethod)?.label}`}{" "}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        {/* Success receipt */}
        {sendState === "done" && receipt && (
          <div id="donation-receipt" className="mt-4 rounded-lg border border-verified-500/30 bg-verified-500/8 p-4 text-sm text-verified-700">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 spring-pop" />
              {receipt.paymentMethod !== "stellar"
                ? `${PAYMENT_METHODS.find((method) => method.id === receipt.paymentMethod)?.label} local simulation recorded`
                : usedContract
                  ? "Donation recorded by Soroban contract"
                  : "Donation confirmed on Stellar"}
            </div>
            <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div><dt className="font-semibold">Contribution</dt><dd>{formatPhp(receipt.amountPhp)} · {formatAsset(receipt.assetAmount, receipt.asset)}</dd></div>
              <div><dt className="font-semibold">Funding target</dt><dd>{receipt.target}</dd></div>
              {receipt.donorName && <div><dt className="font-semibold">Contributor</dt><dd>{receipt.donorName}</dd></div>}
              {receipt.donorEmail && <div><dt className="font-semibold">Contributor email</dt><dd>{receipt.donorEmail}</dd></div>}
              <div><dt className="font-semibold">Payment route</dt><dd>{PAYMENT_METHODS.find((method) => method.id === receipt.paymentMethod)?.label} · {receipt.network}</dd></div>
              <div><dt className="font-semibold">Reference</dt><dd className="break-all font-mono">{receipt.reference}</dd></div>
            </dl>
            {receipt.wholeSystemAllocation && (
              <div className="mt-3">
                <WholeSystemAllocationPreview allocation={receipt.wholeSystemAllocation} />
              </div>
            )}
            {allocationError && <p role="alert" className="mt-2 text-xs text-alert-700">{allocationError}</p>}
            {receipt.paymentMethod !== "stellar" && <p className="mt-2 text-xs text-verified-600/80">This is a local simulation record, not a real provider charge.</p>}
            {usedContract && receipt.paymentMethod === "stellar" && (
              <p className="mt-1 text-xs text-verified-600/80">
                Your XLM was sent to the configured relief treasury and your donation
                recorded on-chain by the CalamityDonation contract.
              </p>
            )}
            {receipt.paymentMethod === "stellar" && <a href={`${EXPLORER_BASE}/tx/${receipt.reference}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-mono text-xs underline">
              {truncateAddress(receipt.reference, 8, 6)} <ExternalLink className="h-3 w-3" />
            </a>}
            <time className="mt-2 block text-xs">{new Date(receipt.recordedAt).toLocaleString("en-PH")}</time>
            <div className="receipt-actions mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={downloadReceipt} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-verified-500/30 px-3 py-2 text-sm font-semibold text-ink-950 hover:bg-verified-500/10">
                <Download className="h-4 w-4" /> Download receipt
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-verified-500/30 px-3 py-2 text-sm font-semibold text-ink-950 hover:bg-verified-500/10">
                <Printer className="h-4 w-4" /> Print receipt
              </button>
            </div>
          </div>
        )}

        {/* Error */}
        {sendState === "error" && (
          <div className="mt-4 flex items-start gap-1.5 rounded-lg border border-alert-500/30 bg-alert-500/8 p-4 text-xs text-alert-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {errorMsg ?? "The transaction could not be submitted."}
          </div>
        )}
      </section>
      </>}
      </> : <InKindDonationForm />}
      {donationMode === "monetary" && (
      <DonorContributionUpdates
        connectedAddress={address ?? null}
        enteredDonorName={publicDonorName}
      />
      )}
    </div>
  );
}
