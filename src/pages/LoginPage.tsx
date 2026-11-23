import { useState, type FormEvent } from "react";
import { ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth, type UserRole } from "../context/AuthContext";

const ROLE_COPY: Record<UserRole, { label: string; description: string }> = {
  donor: { label: "Donor", description: "Browse families, donate, and follow the public ledger." },
  family: { label: "Affected family", description: "Check assistance, report an urgent need, or ask the response team for help." },
  admin: { label: "Administrator", description: "Manage the full family registry and response records." },
  lgu: { label: "LGU officer", description: "Update affected families and municipal response data." },
};

export default function LoginPage() {
  const [role, setRole] = useState<UserRole>("donor");
  const [name, setName] = useState("");
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = role === "donor"
    ? "/"
    : role === "family"
      ? "/help"
      : (location.state as { from?: string } | null)?.from ?? "/admin";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    signIn(role, name);
    navigate(destination, { replace: true });
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_420px] md:items-center">
      <div>
        <span className="font-mono text-[11px] uppercase tracking-widest text-khaki-600">City of Kidapawan · secure access</span>
        <h1 className="mt-2 max-w-xl font-display text-4xl font-bold text-ink-950">Sign in to take part in the response.</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-khaki-700">Donors can follow the public record. Affected families can check their assistance status and reach the City of Kidapawan response team. Administrators and LGU officers maintain the registry.</p>
      </div>
      <form onSubmit={handleSubmit} className="rounded-xl border border-paper-300 bg-paper-50 p-6 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-950"><ShieldCheck className="h-4 w-4 text-verified-600" /> Choose your access</div>
        <div className="mt-4 space-y-2">
          {(Object.keys(ROLE_COPY) as UserRole[]).map((item) => (
            <label key={item} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${role === item ? "border-signal-500 bg-signal-500/5" : "border-paper-300"}`}>
              <input type="radio" name="role" value={item} checked={role === item} onChange={() => setRole(item)} className="mt-1" />
              <span><span className="block text-sm font-semibold text-ink-950">{ROLE_COPY[item].label}</span><span className="block text-xs text-khaki-600">{ROLE_COPY[item].description}</span></span>
            </label>
          ))}
        </div>
        <label className="mt-5 block text-xs font-medium text-ink-950">Display name
          <span className="relative mt-1.5 block"><UserRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-khaki-500" /><input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Maria Santos" className="w-full rounded-lg border border-paper-300 bg-paper-50 py-2 pl-9 pr-3 text-sm focus:border-signal-500" /></span>
        </label>
        <p className="mt-4 text-[11px] text-khaki-600">Demo access only: this frontend does not connect to a real identity provider yet.</p>
        <button type="submit" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-paper-50 hover:bg-ink-800">Continue as {ROLE_COPY[role].label}<ArrowRight className="h-4 w-4" /></button>
      </form>
    </div>
  );
}
