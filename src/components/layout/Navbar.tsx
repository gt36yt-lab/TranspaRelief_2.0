import { useState } from "react";
import { NavLink } from "react-router-dom";
import { Compass, Menu, X } from "lucide-react";
import { WalletButton } from "../ui/WalletButton";
import { useAuth } from "../../context/AuthContext";

const LINKS = [
  { to: "/", label: "Disaster Watch" },
  { to: "/families", label: "Affected Families" },
  { to: "/ledger", label: "Public Ledger" },
  { to: "/donate", label: "Donate" },
  { to: "/help", label: "Get Help" },
  { to: "/admin", label: "Agency Portal" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const accountLabel = user?.role === "family"
    ? "Registered Household"
    : user?.role === "donor" && user.displayNamePublic === false
      ? "Donor account"
      : user?.name;
  const roleLabel = user?.role === "super_admin"
    ? "System Administrator"
    : user?.role === "lgu"
      ? user.agency === "CDRRMO"
        ? "CDRRMO Officer"
        : user.agency === "DSWD"
          ? "DSWD Officer"
          : "LGU Officer"
      : user?.role === "family"
        ? "Registered Household"
        : user?.role === "donor"
          ? "Donor"
          : null;

  return (
    <header className="sticky top-0 z-40 border-b border-ink-800 bg-ink-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <NavLink to="/" className="group flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed border-signal-500 text-signal-400">
            <Compass className="h-4.5 w-4.5 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110" strokeWidth={2.25} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-base font-bold tracking-tight text-paper-50">
              TranspaRelief
            </span>
            <span className="text-[10px] font-medium text-slate-300">
              Philippine Disaster Watch &amp; Relief Tracker
            </span>
          </span>
        </NavLink>

        <nav className="hidden items-center gap-1 xl:flex">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                `rounded-full px-2.5 py-1.5 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
                  link.to === "/donate"
                    ? "bg-alert-500 text-ink-1000 hover:bg-alert-400"
                    : isActive
                    ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                    : "text-paper-200/80 hover:bg-ink-800 hover:text-paper-50"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 xl:flex">
          {user ? <div className="flex items-center gap-2"><span className="rounded-full border border-orange-300/25 bg-orange-300/10 px-2.5 py-1 text-[10px] font-semibold text-orange-100">{roleLabel}</span><button type="button" onClick={signOut} className="min-h-10 text-xs font-medium text-paper-300 hover:text-paper-50">{accountLabel} · Sign out</button></div> : <NavLink to="/login" className="min-h-10 content-center text-xs font-medium text-paper-300 hover:text-paper-50">Sign in</NavLink>}
          <WalletButton />
        </div>

        <button
          type="button"
          className="min-h-11 min-w-11 rounded-md p-2 text-paper-100 xl:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-rise-in border-t border-ink-800 bg-[#0B121E] px-4 pb-4 pt-2 xl:hidden">
          <nav className="flex flex-col gap-1">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                      : link.to === "/donate"
                        ? "bg-alert-500 text-ink-1000 hover:bg-alert-400"
                        : "text-paper-200/80 hover:bg-ink-800"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3">
            <WalletButton />
          </div>
          {user ? <button type="button" onClick={signOut} className="mt-3 w-full rounded-md border border-ink-700 px-3 py-2 text-sm text-paper-200">Sign out {accountLabel}</button> : <NavLink to="/login" onClick={() => setMobileOpen(false)} className="mt-3 block rounded-md border border-ink-700 px-3 py-2 text-center text-sm text-paper-200">Sign in</NavLink>}
          {user && roleLabel && <p className="mt-3 text-center text-[10px] font-semibold uppercase tracking-widest text-orange-200">{roleLabel}</p>}
        </div>
      )}
    </header>
  );
}
