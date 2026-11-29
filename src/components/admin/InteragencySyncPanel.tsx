import { useEffect, useState, type FormEvent } from "react";
import { ArrowRightLeft, Send } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useDisasters } from "../../context/DisasterContext";
import { notifyToast } from "../../lib/toast";
import { writeLocalStorageJson } from "../../lib/localStorage";
import { AGENCY_TYPES, type AgencyType } from "../../types";

const STORAGE_KEY = "transparelief.interagency-handoffs";
const MAX_HANDOFFS = 200;

interface HandoffNote {
  id: string;
  agency: AgencyType;
  officeName: string;
  author: string;
  disasterId?: string;
  summary: string;
  timestamp: string;
}

function isAgencyType(value: unknown): value is AgencyType {
  return AGENCY_TYPES.includes(value as AgencyType);
}

function readHandoffs(): HandoffNote[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((entry): entry is HandoffNote =>
      typeof entry === "object"
      && entry !== null
      && typeof entry.id === "string"
      && isAgencyType(entry.agency)
      && typeof entry.officeName === "string"
      && typeof entry.author === "string"
      && (entry.disasterId === undefined || typeof entry.disasterId === "string")
      && typeof entry.summary === "string"
      && typeof entry.timestamp === "string",
    );
  } catch {
    return [];
  }
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

export function InteragencySyncPanel() {
  const { user } = useAuth();
  const { disasters } = useDisasters();
  const [handoffs, setHandoffs] = useState<HandoffNote[]>(readHandoffs);
  const [summary, setSummary] = useState("");
  const [disasterId, setDisasterId] = useState("");
  const [agency, setAgency] = useState<AgencyType>(user?.agency ?? "LGU");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function syncHandoffs(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setHandoffs(readHandoffs());
    }
    window.addEventListener("storage", syncHandoffs);
    return () => window.removeEventListener("storage", syncHandoffs);
  }, []);

  function submitHandoff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const note = summary.trim();
    if (!note) {
      setError("Enter the operational handoff note before posting.");
      return;
    }
    if (note.length > 1000) {
      setError("Handoff notes must be 1,000 characters or fewer.");
      return;
    }
    if (!user || (user.role !== "super_admin" && !(user.role === "lgu" && user.verificationStatus === "verified"))) {
      setError("Only authorized, verified personnel can post an interagency handoff.");
      return;
    }

    const entry: HandoffNote = {
      id: `handoff-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      agency: user.role === "super_admin" ? agency : user.agency ?? "LGU",
      officeName: user.officeName?.trim() || user.position?.trim() || (user.role === "super_admin" ? "National Interagency Command" : "Participating LGU office"),
      author: user.name,
      ...(disasterId ? { disasterId } : {}),
      summary: note,
      timestamp: new Date().toISOString(),
    };
    const next = [entry, ...handoffs].slice(0, MAX_HANDOFFS);
    try {
      writeLocalStorageJson(STORAGE_KEY, next);
      setHandoffs(next);
      setSummary("");
      setDisasterId("");
      notifyToast("Interagency handoff posted.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The handoff note could not be saved.");
    }
  }

  return (
    <section className="space-y-6">
      <header>
        <p className="font-mono text-[10px] uppercase tracking-widest text-signal-700">Cross-agency operational log</p>
        <h2 className="mt-1 font-display text-xl font-bold text-ink-950">Interagency Coordination</h2>
        <p className="mt-1 text-sm leading-relaxed text-khaki-700">
          Post timestamped handoffs for participating LGUs, CDRRMO, and DSWD teams. Notes are shared in this browser profile and synced to other open tabs.
        </p>
      </header>

      <form onSubmit={submitHandoff} className="space-y-3 rounded-xl border border-paper-300 bg-paper-100/70 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-ink-950">
            Posting agency
            <select
              value={user?.role === "super_admin" ? agency : user?.agency ?? "LGU"}
              disabled={user?.role !== "super_admin"}
              onChange={(event) => setAgency(event.target.value as AgencyType)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            >
              {AGENCY_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-950">
            Related disaster (optional)
            <select value={disasterId} onChange={(event) => setDisasterId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm">
              <option value="">General coordination note</option>
              {disasters.map((report) => <option key={report.id} value={report.id}>{report.id} · {report.title}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-xs font-medium text-ink-950">
          Operational handoff note
          <textarea
            required
            maxLength={1000}
            rows={3}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Example: CDRRMO reports the access route cleared; DSWD dispatch is coordinated; LGU distribution time is confirmed. Mark sample details as illustrative."
            className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-khaki-600">{summary.length}/1,000 characters</span>
          <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-ink-950 px-4 py-2 text-xs font-semibold text-paper-50 hover:bg-ink-800">
            <Send className="h-3.5 w-3.5" /> Post handoff
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
      </form>

      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-950">
          <ArrowRightLeft className="h-4 w-4 text-signal-700" /> Recent operational notes
        </h3>
        {handoffs.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-paper-300 p-5 text-sm text-khaki-600">No interagency handoffs have been posted yet.</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {handoffs.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-paper-300 bg-white/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full border border-signal-500/25 bg-signal-500/10 px-2.5 py-1 text-[10px] font-bold text-signal-700">{entry.agency}</span>
                    <p className="mt-2 text-xs font-semibold text-ink-950">{entry.officeName} · {entry.author}</p>
                  </div>
                  <time className="font-mono text-[10px] text-khaki-600" dateTime={entry.timestamp}>{formatTimestamp(entry.timestamp)}</time>
                </div>
                {entry.disasterId && <p className="mt-2 font-mono text-[10px] text-signal-700">{entry.disasterId}</p>}
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-950">{entry.summary}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
