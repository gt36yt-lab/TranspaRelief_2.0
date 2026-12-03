import { useState } from "react";
import { NavLink } from "react-router-dom";
import { Compass, Menu, X } from "lucide-react";
import { WalletButton } from "../ui/WalletButton";
import { useAuth } from "../../context/AuthContext";

const PRIMARY_LINKS = [
  { to: "/", label: "Disaster Watch" },
  { to: "/families", label: "Affected Families" },
  { to: "/ledger", label: "Public Ledger" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const accountLabel = user?.role === "family"
    ? "Registered Household"
    : user?.role === "donor" && user.displayNamePublic === false
      ? "Donor account"
      : user?.name;
  const canAccessPortal = user?.role === "lgu" || user?.role === "super_admin";
  const canAccessSystemAdmin = user?.role === "super_admin";
  const roleLabel = user?.role === "super_admin"
    ? "System Administrator"
    : user?.role === "lgu"
      ? "Authorized Agencies"
      : user?.role === "family"
        ? "Registered Household"
        : user?.role === "donor"
          ? "Donor"
          : user?.role === "public"
            ? "Public User"
            : null;

  function closeMobileMenu() {
    setMobileOpen(false);
  }

  function linkClass(isActive: boolean) {
    return `rounded-full px-2.5 py-1.5 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
      isActive
        ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
        : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
    }`;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-ink-800 bg-ink-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <NavLink to="/" className="group flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed border-signal-500 text-signal-400">
            <Compass className="h-4.5 w-4.5 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110" strokeWidth={2.25} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-base !font-bold tracking-tight !text-white">
              TranspaRelief
            </span>
            <span className="text-[10px] font-medium !text-slate-300">
              Philippine Disaster Watch &amp; Tracker
            </span>
          </span>
        </NavLink>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Primary navigation">
          {PRIMARY_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => linkClass(isActive)}
            >
              {link.label}
            </NavLink>
          ))}
          {user?.role === "family" && (
            <NavLink to="/help" className={({ isActive }) => linkClass(isActive)}>
              Family Support Desk
            </NavLink>
          )}
          {canAccessPortal && (
            <NavLink
              to="/admin"
              className={({ isActive }) => linkClass(isActive)}
            >
              Agency Portal
            </NavLink>
          )}
          {canAccessSystemAdmin && (
            <NavLink to="/system-admin" className={({ isActive }) => linkClass(isActive)}>
              System Admin
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-4 xl:flex">
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2 whitespace-nowrap">
                {user.role === "public" && (
                  <span className="max-w-28 truncate text-xs font-medium !text-slate-200" title={`${user.name}${user.email ? ` · ${user.email}` : ""}`}>
                    {user.name}
                  </span>
                )}
                {user.role === "family"
                  ? <NavLink to="/help" className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-xs !font-medium !text-slate-200 hover:!text-white">Registered Household</NavLink>
                  : <span className={`rounded-full border px-2.5 py-1 text-xs !font-medium !text-slate-200 ${user.role === "lgu" ? "border-amber-300/30 bg-amber-300/10" : user.role === "public" ? "border-sky-300/30 bg-sky-300/10" : "border-white/10"}`}>{roleLabel}</span>}
                <button
                  type="button"
                  onClick={signOut}
                  className="text-xs !font-medium !text-slate-200 transition-colors hover:!text-white"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <NavLink
                to="/login"
                className="whitespace-nowrap text-xs !font-medium !text-slate-200 transition-colors hover:!text-white"
              >
                Sign in
              </NavLink>
            )}
          </div>

          <div className="flex items-center gap-2">
            <NavLink
              to="/donate"
              className="whitespace-nowrap rounded-full bg-[#D94832] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B83A14]"
            >
              Donate
            </NavLink>
            <WalletButton />
          </div>
          {user && accountLabel && <span className="sr-only">Signed in as {accountLabel}</span>}
        </div>

        <button
          type="button"
          className="min-h-11 min-w-11 rounded-md p-2 text-paper-100 xl:hidden"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-rise-in border-t border-ink-800 bg-[#0B121E] px-4 pb-4 pt-2 xl:hidden">
          <nav className="flex flex-col gap-1" aria-label="Primary navigation">
            {PRIMARY_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  `min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                      : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            {user?.role === "family" && (
              <NavLink
                to="/help"
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  `min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                      : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
                  }`
                }
              >
                Family Support Desk
              </NavLink>
            )}
            {canAccessPortal && (
              <NavLink
                to="/admin"
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  `min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                      : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
                  }`
                }
              >
                Agency Portal
              </NavLink>
            )}
            {canAccessSystemAdmin && (
              <NavLink
                to="/system-admin"
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  `min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
                      : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
                  }`
                }
              >
                System Admin
              </NavLink>
            )}
          </nav>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-800 pt-3">
            <div className="flex items-center gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => { signOut(); closeMobileMenu(); }}
                  className="whitespace-nowrap text-xs !font-medium !text-slate-200 transition-colors hover:!text-white"
                >
                  Sign out
                </button>
              ) : (
                <NavLink
                  to="/login"
                  onClick={closeMobileMenu}
                  className="whitespace-nowrap text-xs !font-medium !text-slate-200 transition-colors hover:!text-white"
                >
                  Sign in
                </NavLink>
              )}
            </div>
            <div className="flex items-center gap-2">
              <NavLink
                to="/donate"
                onClick={closeMobileMenu}
                className="whitespace-nowrap rounded-full bg-[#D94832] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B83A14]"
              >
                Donate
              </NavLink>
              <WalletButton />
            </div>
          </div>
          {user?.role === "public"
            ? <div className="mt-3 text-center"><p className="text-xs !font-medium !text-slate-200">{user.name} <span className="!text-slate-200">· Public User</span></p>{user.email && <p className="mt-0.5 text-[10px] !text-slate-300">{user.email}</p>}</div>
            : user?.role === "family"
            ? <NavLink to="/help" onClick={closeMobileMenu} className="mx-auto mt-3 block w-fit rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-[10px] !font-medium uppercase tracking-widest !text-slate-200 hover:!text-white">Registered Household</NavLink>
            : user && roleLabel && <p className="mt-3 text-center text-[10px] !font-medium uppercase tracking-widest !text-slate-200">{roleLabel}</p>}
        </div>
      )}
    </header>
  );
}
