import { CheckCircle2, Clock3, Inbox, MessageSquare } from "lucide-react";
import { useHelpRequests, type HelpRequestStatus } from "../../context/HelpRequestContext";
import { formatDate } from "../../lib/format";
import { getHelpRequestReasonLabel } from "../../types";
import { formatPhilippineLocation } from "../../data/philippineLocations";

const STATUS_COPY: Record<HelpRequestStatus, string> = {
  new: "New",
  acknowledged: "Acknowledged",
  in_progress: "In progress",
  resolved: "Resolved",
};

const STATUS_TONE: Record<HelpRequestStatus, string> = {
  new: "border-alert-500/40 bg-alert-500/8 text-alert-700",
  acknowledged: "border-signal-500/40 bg-signal-500/8 text-signal-700",
  in_progress: "border-verified-500/40 bg-verified-500/8 text-verified-700",
  resolved: "border-paper-400 bg-paper-100 text-khaki-700",
};

export function HelpRequestsPanel() {
  const { requests, updateRequestStatus } = useHelpRequests();
  const openCount = requests.filter((request) => request.status !== "resolved").length;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-ink-950">Family Help Requests</h3>
          <p className="mt-1 text-xs text-khaki-700">Review incoming concerns and keep families informed as the response moves.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-alert-500/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-alert-700"><Inbox className="h-3 w-3" /> {openCount} open</span>
      </div>

      {requests.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-paper-400 px-5 py-10 text-center">
          <MessageSquare className="mx-auto h-7 w-7 text-khaki-500" />
          <p className="mt-3 text-sm font-semibold text-ink-950">No help requests yet</p>
          <p className="mt-1 text-xs text-khaki-700">New family concerns submitted from the support desk will appear here.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {requests.map((request) => (
            <article key={request.id} className="rounded-lg border border-paper-300 bg-paper-100 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-bold text-ink-950">{request.id}</span><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_TONE[request.status]}`}>{STATUS_COPY[request.status]}</span></div>
                  <p className="mt-2 text-sm font-semibold text-ink-950">{getHelpRequestReasonLabel(request.requestType)} · {request.familyId || "No family ID"}</p>
                  <p className="mt-1 text-xs leading-relaxed text-khaki-700">{request.message}</p>
                  {(request.region || request.cityMunicipality || request.barangay) && <p className="mt-2 text-[10px] font-medium text-signal-700">{formatPhilippineLocation(request)}</p>}
                  <p className="mt-2 flex items-center gap-1 text-[10px] text-khaki-600"><Clock3 className="h-3 w-3" /> {request.requesterName} · {formatDate(request.createdAt)}</p>
                </div>
                <select value={request.status} onChange={(event) => updateRequestStatus(request.id, event.target.value as HelpRequestStatus)} className="rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-semibold text-ink-950 focus:border-signal-500" aria-label={`Update ${request.id} status`}>
                  {(Object.keys(STATUS_COPY) as HelpRequestStatus[]).map((status) => <option key={status} value={status}>{STATUS_COPY[status]}</option>)}
                </select>
              </div>
              {request.status === "resolved" && <div className="mt-3 flex items-center gap-1.5 border-t border-paper-200 pt-3 text-xs font-semibold text-verified-700"><CheckCircle2 className="h-3.5 w-3.5" /> Resolution recorded locally</div>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
