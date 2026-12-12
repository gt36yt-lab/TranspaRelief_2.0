import { useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { CheckCircle2, Clipboard, PackageCheck, Printer, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useDisasters } from "../../context/DisasterContext";
import { useDonations } from "../../context/DonationContext";
import { useSystemGovernance } from "../../context/SystemGovernanceContext";
import { notifyToast } from "../../lib/toast";
import type { EvacuationCenter } from "../../context/SystemGovernanceContext";
import type { InKindDeliveryMethod, InKindPledge } from "../../types";

const QUICK_CATEGORIES = [
  "Food & Water",
  "Hygiene & Sanitary",
  "Maternal & Infant",
  "Medicine & First Aid",
  "Clothing & Shelter",
];

function getLocalDateTimeValue() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function newPledgeId(existingIds: Set<string>) {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const digits = new Uint16Array(1);
    window.crypto.getRandomValues(digits);
    const id = `IKD-${year}-${String(digits[0] % 10_000).padStart(4, "0")}`;
    if (!existingIds.has(id)) return id;
  }
  throw new Error("A unique pledge tracking ID could not be generated. Please try again.");
}

function getHubAddress(center: EvacuationCenter) {
  return `Brgy. ${center.barangay}, ${center.cityMunicipality}, ${center.province} (street address not listed)`;
}

export function InKindDonationForm() {
  const { disasters } = useDisasters();
  const { inventory } = useSystemGovernance();
  const { inKindPledges, addInKindPledge } = useDonations();
  const { user } = useAuth();
  const openCampaigns = useMemo(
    () => disasters.filter((disaster) =>
      ["Verified", "Active Response", "Recovery"].includes(disaster.status),
    ),
    [disasters],
  );
  const [disasterId, setDisasterId] = useState("");
  const campaign = openCampaigns.find((disaster) => disaster.id === disasterId);
  const [itemsDescription, setItemsDescription] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<InKindDeliveryMethod>("drop_off");
  const [hubId, setHubId] = useState("");
  const [dropOffDate, setDropOffDate] = useState("");
  const [dropOffTimeWindow, setDropOffTimeWindow] = useState("");
  const [courierDetails, setCourierDetails] = useState("");
  const [destination, setDestination] = useState("");
  const [expectedArrival, setExpectedArrival] = useState("");
  const [donorIdentityName, setDonorIdentityName] = useState(user?.name ?? "");
  const [donorPublic, setDonorPublic] = useState(true);
  const [donorMobile, setDonorMobile] = useState("");
  const [donorEmail, setDonorEmail] = useState(user?.email ?? "");
  const [donorOriginCity, setDonorOriginCity] = useState(user?.cityMunicipality ?? "");
  const [signatureFallback, setSignatureFallback] = useState(false);
  const [typedSignature, setTypedSignature] = useState("");
  const [signatureData, setSignatureData] = useState("");
  const [signatureError, setSignatureError] = useState("");
  const [formError, setFormError] = useState("");
  const [receipt, setReceipt] = useState<InKindPledge | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hubs = campaign
    ? inventory.centers.filter((center) =>
      center.open
      && center.cityMunicipality.trim().toLocaleLowerCase("en") === campaign.cityMunicipality.trim().toLocaleLowerCase("en")
      && center.province.trim().toLocaleLowerCase("en") === campaign.province.trim().toLocaleLowerCase("en"),
    )
    : [];
  const selectedHub = hubs.find((center) => center.id === hubId) ?? hubs[0];
  const currentSignature = signatureFallback ? typedSignature.trim() : signatureData;
  const localNow = getLocalDateTimeValue();
  const today = localNow.slice(0, 10);

  function appendCategory(category: string) {
    setItemsDescription((current) => `${current}${current && !current.endsWith("\n") ? "\n" : ""}${category}: `);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureData("");
    setSignatureError("");
  }

  function pointOnCanvas(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (event.currentTarget.width / bounds.width),
      y: (event.clientY - bounds.top) * (event.currentTarget.height / bounds.height),
    };
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (signatureFallback) return;
    const canvas = event.currentTarget;
    const context = canvas.getContext("2d");
    if (!context) {
      setSignatureError("Signature drawing is not available in this browser. Use the typed signature option.");
      return;
    }
    const point = pointOnCanvas(event);
    drawingRef.current = true;
    canvas.setPointerCapture(event.pointerId);
    context.strokeStyle = "#0f172a";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(point.x, point.y);
    setSignatureError("");
  }

  function drawSignature(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const point = pointOnCanvas(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function finishDrawing() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) setSignatureData(canvas.toDataURL("image/png"));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSignatureError("");
    if (!campaign) {
      setFormError("Select an active disaster campaign for this pledge.");
      return;
    }
    if (!currentSignature) {
      setSignatureError("Draw or type your legal signature before submitting.");
      return;
    }
    if (deliveryMethod === "drop_off" && !selectedHub) {
      setFormError("No open drop-off hub is listed for this campaign. Choose Direct Delivery or contact the local LGU.");
      return;
    }

    try {
      const timestamp = new Date().toISOString();
      const pledge: InKindPledge = {
        id: newPledgeId(new Set(inKindPledges.map((item) => item.id))),
        disasterId: campaign.id,
        disasterTitle: campaign.title,
        itemsDescription: itemsDescription.trim(),
        deliveryMethod,
        ...(deliveryMethod === "drop_off" && selectedHub ? {
          hubId: selectedHub.id,
          hubName: selectedHub.name,
          hubAddress: getHubAddress(selectedHub),
          hubOperatingHours: "Not listed — confirm current hours with the local LGU before travel.",
          hubReceivingContact: "Not listed — contact the local LGU / DRRMO receiving desk before dispatch.",
          dropOffDate,
          dropOffTimeWindow,
        } : {}),
        ...(deliveryMethod === "direct_delivery" ? {
          courierDetails: courierDetails.trim(),
          destination: destination.trim(),
          expectedArrival,
        } : {}),
        donorIdentityName: donorIdentityName.trim(),
        donorPublic,
        donorMobile: donorMobile.trim(),
        donorEmail: donorEmail.trim(),
        donorOriginCity: donorOriginCity.trim(),
        conditionConfirmed: true,
        inspectionAuthorized: true,
        signature: currentSignature,
        signatureAt: timestamp,
        status: "pledged",
        timestamp,
      };
      addInKindPledge(pledge);
      setReceipt(pledge);
      notifyToast(`In-kind pledge ${pledge.id} recorded.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "The in-kind pledge could not be saved.");
    }
  }

  async function copyPass() {
    if (!receipt) return;
    const deliveryLocation = receipt.hubAddress ?? receipt.destination ?? "";
    const pass = [
      `TranspaRelief Donor Drop-Off & Delivery Pass`,
      `Tracking ID: ${receipt.id}`,
      `Campaign: ${receipt.disasterId} · ${receipt.disasterTitle}`,
      `Goods: ${receipt.itemsDescription}`,
      `Delivery: ${receipt.deliveryMethod === "drop_off" ? receipt.hubName : receipt.courierDetails}`,
      `Destination: ${deliveryLocation}`,
      `Donor: ${receipt.donorPublic ? receipt.donorIdentityName : "Anonymous Donor"}`,
      `Signature: ${receipt.signature.startsWith("data:image/") ? "Drawn signature on file (see printed pass)" : receipt.signature}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(pass);
      notifyToast("Delivery pass copied.");
    } catch {
      notifyToast("Could not copy the delivery pass. Use Print Pass instead.", "error");
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <div className="rounded-xl border-2 border-slate-900 bg-slate-950 p-4 text-white shadow-sm sm:p-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-300">Specific Relief Goods (In-Kind)</p>
        <h2 className="mt-1 text-xl font-bold">Pledge goods for a disaster response</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-200">Choose an active campaign and tell local responders what you will provide and how it will arrive.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <h3 className="font-display text-base font-bold text-ink-950">1. Target disaster campaign</h3>
          <label className="mt-3 block text-xs font-semibold text-ink-950">
            Active calamity <span aria-hidden="true">*</span>
            <select
              required
              value={disasterId}
              onChange={(event) => { setDisasterId(event.target.value); setHubId(""); }}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-3 text-sm text-ink-950"
            >
              <option value="">Select an active disaster campaign</option>
              {openCampaigns.map((disaster) => (
                <option key={disaster.id} value={disaster.id}>
                  {disaster.id} · {disaster.title}
                </option>
              ))}
            </select>
          </label>
          {openCampaigns.length === 0 && <p className="mt-2 text-xs text-alert-700">No active disaster campaigns are available for pledges.</p>}
        </section>

        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <h3 className="font-display text-base font-bold text-ink-950">2. Specific Relief Goods Description</h3>
          <p className="mt-1 text-xs leading-relaxed text-khaki-700">List exact items, quantities, brands or sizes, and packaging. You can freely edit the text.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => appendCategory(category)}
                className="min-h-10 rounded-full border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:border-slate-900 hover:bg-slate-100"
              >
                + {category}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-xs font-semibold text-ink-950">
            Goods and quantities <span aria-hidden="true">*</span>
            <textarea
              required
              minLength={5}
              rows={5}
              value={itemsDescription}
              onChange={(event) => setItemsDescription(event.target.value)}
              placeholder="50 sacks of 25kg rice, 20 boxes of purified drinking water, 30 sanitary napkin packs..."
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm text-ink-950"
            />
          </label>
        </section>

        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <h3 className="font-display text-base font-bold text-ink-950">3. Delivery / Drop-Off Method &amp; Destination</h3>
          <fieldset className="mt-3">
            <legend className="sr-only">Choose a delivery method</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                ["drop_off", "Drop-Off at Designated LGU / Evacuation Hub"],
                ["direct_delivery", "Direct Delivery / Courier Dispatch"],
              ] as const).map(([method, label]) => (
                <label key={method} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border p-3 text-xs font-semibold text-ink-950 ${deliveryMethod === method ? "border-slate-900 bg-slate-100 ring-1 ring-slate-800" : "border-paper-300 bg-white"}`}>
                  <input type="radio" name="deliveryMethod" value={method} checked={deliveryMethod === method} onChange={() => setDeliveryMethod(method)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {deliveryMethod === "drop_off" ? (
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-ink-950">
                Available local receiving hub <span aria-hidden="true">*</span>
                <select
                  required
                  disabled={!hubs.length}
                  value={selectedHub?.id ?? ""}
                  onChange={(event) => setHubId(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-3 text-sm text-ink-950 disabled:bg-slate-100"
                >
                  <option value="">Select a listed receiving hub</option>
                  {hubs.map((hub) => (
                    <option key={hub.id} value={hub.id}>{hub.name} · Brgy. {hub.barangay}</option>
                  ))}
                </select>
              </label>
              {selectedHub ? (
                <div className="rounded-lg border border-slate-300 bg-white p-3 text-xs text-slate-800">
                  <p className="font-bold text-slate-950">{selectedHub.name}{selectedHub.isIllustrative ? " · Illustrative listing" : ""}</p>
                  <p className="mt-1"><strong>Address:</strong> {getHubAddress(selectedHub)}</p>
                  <p className="mt-1"><strong>Operating hours:</strong> Confirm current hours with the local LGU before travel.</p>
                  <p className="mt-1"><strong>Receiving officer contact:</strong> Not listed; contact the local LGU / DRRMO receiving desk before dispatch.</p>
                  <p className="mt-2 text-[10px] text-amber-900">Confirm address, hours, and receiving contact directly with the LGU. Sample directory records are not a live verified contact directory.</p>
                </div>
              ) : (
                <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">No open hub is listed in this campaign city. Select direct delivery or contact the local LGU for a current drop-off point.</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-ink-950">Estimated drop-off date <span aria-hidden="true">*</span>
                  <input required type="date" min={today} value={dropOffDate} onChange={(event) => setDropOffDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
                </label>
                <label className="text-xs font-semibold text-ink-950">Estimated time window <span aria-hidden="true">*</span>
                  <input required value={dropOffTimeWindow} onChange={(event) => setDropOffTimeWindow(event.target.value)} placeholder="e.g. 9:00 AM–12:00 PM" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
                </label>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-ink-950 sm:col-span-2">Courier / vehicle details <span aria-hidden="true">*</span>
                <input required value={courierDetails} onChange={(event) => setCourierDetails(event.target.value)} placeholder="Courier, vehicle type, plate number, or dispatch contact" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
              </label>
              <label className="text-xs font-semibold text-ink-950 sm:col-span-2">Destination barangay / hub <span aria-hidden="true">*</span>
                <input required value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="Barangay, city/municipality, and receiving hub" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
              </label>
              <label className="text-xs font-semibold text-ink-950 sm:col-span-2">Expected arrival date &amp; time <span aria-hidden="true">*</span>
                <input required type="datetime-local" min={localNow} value={expectedArrival} onChange={(event) => setExpectedArrival(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
              </label>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <h3 className="font-display text-base font-bold text-ink-950">4. Donor Identity &amp; Contact Information</h3>
          <label className="mt-3 block text-xs font-semibold text-ink-950">Full name or organization name <span aria-hidden="true">*</span>
            <input required autoComplete="name" value={donorIdentityName} onChange={(event) => setDonorIdentityName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
          </label>
          <label className="mt-3 flex items-start gap-2 text-xs font-semibold text-ink-950">
            <input type="checkbox" checked={!donorPublic} onChange={(event) => setDonorPublic(!event.target.checked)} className="mt-0.5" />
            <span>Display as Anonymous on Public Ledger <span className="mt-1 block font-normal text-khaki-700">Your legal identity remains recorded for LGU verification.</span></span>
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-ink-950">Mobile number <span aria-hidden="true">*</span>
              <input required type="tel" autoComplete="tel" pattern="(?:09\d{2}[- ]?\d{3}[- ]?\d{4}|\+639\d{9})" title="Enter a Philippine mobile number, such as 0917-123-4567 or +639171234567." value={donorMobile} onChange={(event) => setDonorMobile(event.target.value)} placeholder="09XX-XXX-XXXX" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
            </label>
            <label className="text-xs font-semibold text-ink-950">Email address <span aria-hidden="true">*</span>
              <input required type="email" autoComplete="email" value={donorEmail} onChange={(event) => setDonorEmail(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
            </label>
            <label className="text-xs font-semibold text-ink-950 sm:col-span-2">Donor origin / city <span aria-hidden="true">*</span>
              <input required autoComplete="address-level2" value={donorOriginCity} onChange={(event) => setDonorOriginCity(event.target.value)} placeholder="City or municipality, province" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-2.5 text-sm" />
            </label>
          </div>
          <p className="mt-3 rounded-lg bg-slate-100 p-3 text-[11px] leading-relaxed text-slate-700">Your identity, contact details, and signature are stored with this pledge for local receiving coordination. Records currently persist in this browser profile.</p>
        </section>

        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <h3 className="font-display text-base font-bold text-ink-950">5. Condition &amp; Handling Confirmation</h3>
          <label className="mt-3 flex items-start gap-3 rounded-lg border border-paper-300 bg-white p-3 text-xs leading-relaxed text-ink-950">
            <input type="checkbox" required className="mt-0.5" />
            <span>Items are unopened, unexpired (at least 6 months shelf life for food/medicine), and safe for immediate distribution.</span>
          </label>
          <label className="mt-2 flex items-start gap-3 rounded-lg border border-paper-300 bg-white p-3 text-xs leading-relaxed text-ink-950">
            <input type="checkbox" required className="mt-0.5" />
            <span>I authorize LGU / DSWD receiving officers to inspect, log, and distribute these goods transparently on the TranspaRelief ledger.</span>
          </label>
        </section>

        <section className="rounded-xl border border-paper-300 bg-paper-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink-950">6. Donor Digital Signature</h3>
              <p className="mt-1 text-xs text-khaki-700">Draw your signature using a mouse or touchscreen, or use the typed legal signature fallback.</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <input
                type="checkbox"
                checked={signatureFallback}
                onChange={(event) => {
                  setSignatureFallback(event.target.checked);
                  setSignatureError("");
                }}
              />
              Use typed signature instead
            </label>
          </div>
          {signatureFallback ? (
            <label className="mt-3 block text-xs font-semibold text-ink-950">Type your legal signature <span aria-hidden="true">*</span>
              <input required value={typedSignature} onChange={(event) => setTypedSignature(event.target.value)} placeholder="Type full name as signature" className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3 py-3 text-base italic" />
            </label>
          ) : (
            <div className="mt-3 rounded-lg border border-slate-400 bg-white p-2">
              <canvas
                ref={canvasRef}
                width={560}
                height={150}
                tabIndex={0}
                aria-label="Draw donor signature here"
                onPointerDown={startDrawing}
                onPointerMove={drawSignature}
                onPointerUp={finishDrawing}
                onPointerCancel={finishDrawing}
                className="h-36 w-full touch-none rounded border border-dashed border-slate-300"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-600">Signature drawing area</span>
                <button type="button" onClick={clearCanvas} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 hover:bg-slate-100">
                  <X className="h-3.5 w-3.5" /> Clear Signature
                </button>
              </div>
            </div>
          )}
          {signatureError && <p role="alert" className="mt-2 text-xs font-semibold text-red-800">{signatureError}</p>}
        </section>

        {formError && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{formError}</p>}
        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800">
          <PackageCheck className="h-4 w-4" /> Submit In-Kind Pledge
        </button>
      </form>

      {receipt && (
        <section id="in-kind-delivery-pass" className="rounded-xl border-2 border-emerald-800 bg-emerald-50 p-5 shadow-sm" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700 bg-white px-2.5 py-1 text-[10px] font-bold uppercase text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5" /> Pledged · Awaiting Drop-Off
              </span>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-950">Donor Drop-Off &amp; Delivery Pass</h3>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900">{receipt.id}</p>
            </div>
          </div>
          <dl className="mt-4 grid gap-3 text-xs text-slate-800 sm:grid-cols-2">
            <div><dt className="font-bold">Campaign</dt><dd>{receipt.disasterId} · {receipt.disasterTitle}</dd></div>
            <div><dt className="font-bold">Donor</dt><dd>{receipt.donorPublic ? receipt.donorIdentityName : "Anonymous Donor"}</dd></div>
            <div className="sm:col-span-2"><dt className="font-bold">Itemized goods</dt><dd className="mt-1 whitespace-pre-wrap rounded-lg border border-emerald-200 bg-white p-3">{receipt.itemsDescription}</dd></div>
            <div><dt className="font-bold">Delivery method</dt><dd>{receipt.deliveryMethod === "drop_off" ? "Drop-Off at Designated LGU / Evacuation Hub" : "Direct Delivery / Courier Dispatch"}</dd></div>
            <div><dt className="font-bold">Destination</dt><dd>{receipt.hubName ?? receipt.courierDetails}<br />{receipt.hubAddress ?? receipt.destination}</dd></div>
            {receipt.deliveryMethod === "drop_off"
              ? <div><dt className="font-bold">Estimated arrival</dt><dd>{receipt.dropOffDate} · {receipt.dropOffTimeWindow}</dd></div>
              : <div><dt className="font-bold">Expected arrival</dt><dd>{receipt.expectedArrival ? new Date(receipt.expectedArrival).toLocaleString("en-PH") : ""}</dd></div>}
            <div><dt className="font-bold">Pledge recorded</dt><dd>{new Date(receipt.timestamp).toLocaleString("en-PH")}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-emerald-200 pt-3">
            <span className="text-xs font-bold text-slate-900">Donor signature preview</span>
            {receipt.signature.startsWith("data:image/")
              ? <img src={receipt.signature} alt="Donor's saved digital signature" className="max-h-20 max-w-xs rounded border border-slate-300 bg-white p-1" />
              : <span className="rounded border border-slate-300 bg-white px-3 py-2 font-serif text-lg italic text-slate-900">{receipt.signature}</span>}
          </div>
          <div className="receipt-actions mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyPass()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-800 bg-white px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-100">
              <Clipboard className="h-4 w-4" /> Copy Pass
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-800 bg-white px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-100">
              <Printer className="h-4 w-4" /> Print Pass
            </button>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-slate-700">Keep this tracking ID for receiving coordination. The pledge is not marked received until an LGU receiving officer verifies the physical goods.</p>
        </section>
      )}
    </div>
  );
}
