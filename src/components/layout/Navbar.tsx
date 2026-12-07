import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { BookOpenCheck, ChevronDown, HandCoins, Menu, Radar, Users, X } from "lucide-react";
import { WalletButton } from "../ui/WalletButton";
import { useAuth } from "../../context/AuthContext";
import { useDisasters } from "../../context/DisasterContext";
import { useFocusMode } from "../../context/FocusModeContext";

type PrimaryDestination = "disaster" | "families" | "ledger";
type ChoiceMode = "specific" | "all";

const PRIMARY_LINKS = [
  { to: "/", label: "Disaster Watch", destination: "disaster", icon: Radar },
  { to: "/families", label: "Affected Families", destination: "families", icon: Users },
  { to: "/ledger", label: "Public Ledger", destination: "ledger", icon: BookOpenCheck },
] as const;

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenuFor, setOpenMenuFor] = useState<PrimaryDestination | null>(null);
  const { user, signOut } = useAuth();
  const { disasters } = useDisasters();
  const { focusedDisasterId, exitFocusMode } = useFocusMode();
  const location = useLocation();
  const navigate = useNavigate();
  const headerRef = useRef<HTMLElement | null>(null);
  const isHomePage = location.pathname === "/";
  const focusedDisaster = disasters.find((disaster) => disaster.id === focusedDisasterId);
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
          ? "Public User"
          : user?.role === "public"
            ? "Public User"
            : null;

  function closeMobileMenu() {
    setMobileOpen(false);
    setOpenMenuFor(null);
  }

  useEffect(() => {
    if (!openMenuFor) return undefined;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setOpenMenuFor(null);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuFor(null);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [openMenuFor]);

  useEffect(() => {
    if (focusedDisasterId) setOpenMenuFor(null);
  }, [focusedDisasterId]);

  function chooseMenuOption(destination: PrimaryDestination, mode: ChoiceMode) {
    setOpenMenuFor(null);
    setMobileOpen(false);
    if (mode === "specific") {
      navigate({ pathname: "/", search: `?destination=${destination}`, hash: "#philippine-disaster-map" });
      return;
    }
    if (destination === "disaster") {
      navigate({ pathname: "/", hash: "#philippine-disaster-map" });
    } else {
      navigate(destination === "families" ? "/families" : "/ledger");
    }
  }

  function navigateToFocusedDestination(destination: PrimaryDestination, disasterId: string) {
    const encodedId = encodeURIComponent(disasterId);
    if (destination === "disaster") {
      navigate(`/disaster/${encodedId}`);
    } else {
      navigate(`/${destination}?disaster=${encodedId}`);
    }
  }

  function exitFocusModeToMap() {
    exitFocusMode();
    closeMobileMenu();
    navigate({ pathname: "/", hash: "#philippine-disaster-map" });
  }

  function isPrimaryActive(destination: PrimaryDestination) {
    if (destination === "disaster") return location.pathname.startsWith("/disaster/");
    return location.pathname === (destination === "families" ? "/families" : "/ledger");
  }

  function primaryLinkClass(isActive: boolean, mobile: boolean, destination: PrimaryDestination) {
    const base = mobile
      ? "flex min-h-11 w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium"
      : "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5";
    const active = destination === "disaster"
      ? "border border-amber-400/50 bg-amber-400/15 !text-amber-300 font-semibold"
      : "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30";
    const inactive = "!text-slate-200 hover:bg-ink-800 hover:!text-white";
    return `${base} ${isActive ? active : inactive}`;
  }

  function linkClass(isActive: boolean) {
    return `rounded-full px-2.5 py-1.5 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
      isActive
        ? "bg-orange-500/15 text-orange-200 ring-1 ring-orange-400/30"
        : "!text-slate-200 hover:bg-ink-800 hover:!text-white"
    }`;
  }

  function renderPrimaryLinks(mobile: boolean) {
    return PRIMARY_LINKS.map((link) => {
      const isOpen = openMenuFor === link.destination;
      const active = isPrimaryActive(link.destination);
      const Icon = link.icon;
      const menuModes: ChoiceMode[] = link.destination === "disaster"
        ? ["specific"]
        : ["specific", "all"];
      return (
        <div key={link.destination} className={`relative ${mobile ? "w-full" : ""}`}>
          <button
            type="button"
            aria-haspopup={focusedDisasterId ? undefined : "menu"}
            aria-expanded={focusedDisasterId ? undefined : isOpen}
            aria-controls={focusedDisasterId ? undefined : `primary-menu-${link.destination}`}
            onClick={() => {
              if (focusedDisasterId) {
                closeMobileMenu();
                navigateToFocusedDestination(link.destination, focusedDisasterId);
                return;
              }
              setOpenMenuFor((current) => current === link.destination ? null : link.destination);
            }}
            className={primaryLinkClass(active, mobile, link.destination)}
          >
            <span className="inline-flex items-center">
              <Icon aria-hidden="true" className={mobile ? "mr-2 h-4 w-4" : "mr-1 h-4 w-4"} />
              {link.label}
            </span>
            {!focusedDisasterId && <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />}
          </button>
          {!focusedDisasterId && isOpen && (
            <div
              id={`primary-menu-${link.destination}`}
              role="menu"
              aria-label={`${link.label} options`}
              className={`z-50 rounded-xl border border-white/15 bg-[#111B2B] p-2 text-white shadow-xl ${
                mobile ? "relative mt-1 w-full" : "absolute left-0 top-full mt-2 w-64"
              }`}
            >
              {menuModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="menuitem"
                  onClick={() => chooseMenuOption(link.destination, mode)}
                  className="block w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <span className="block text-xs font-semibold text-white">
                    {mode === "specific" ? "1. Choose a Specific Disaster" : "2. All Data in the System"}
                  </span>
                  <span className="mt-1 block text-[10px] leading-relaxed text-slate-300">
                    {mode === "specific"
                      ? "Select a calamity on the national map first."
                      : "Open the full system-wide records for this section."}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    });
  }

  function renderFocusExit(mobile: boolean) {
    if (!focusedDisasterId) return null;
    const disasterName = focusedDisaster?.title ?? focusedDisasterId;
    return (
      <button
        type="button"
        onClick={exitFocusModeToMap}
        title="Click to exit focus mode"
        aria-label={`${disasterName} · Exit Focus Mode`}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${mobile ? "w-full justify-start" : "max-w-64"}`}
      >
        <span className="min-w-0 truncate">{disasterName}</span>
        <span className="hidden shrink-0 sm:inline">· Exit Focus Mode</span>
        <span aria-hidden="true" className="shrink-0 text-base leading-none">×</span>
        <span className="sr-only">Click to exit focus mode</span>
      </button>
    );
  }

  return (
    <header ref={headerRef} className="sticky top-0 z-40 w-full max-w-full min-w-0 border-b border-ink-800 bg-ink-950/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl min-w-0 box-border items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        {isHomePage ? (
          <NavLink
            to="/"
            className="group flex min-w-0 shrink items-center gap-2.5 rounded-xl border border-amber-400/45 bg-amber-400/15 px-3 py-1.5 shadow-[0_0_16px_rgba(251,191,36,0.12)] transition-colors"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-amber-300 text-amber-300">
              <Radar className="h-4.5 w-4.5 transition-transform duration-200 group-hover:scale-110" strokeWidth={2.25} />
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="font-display text-base !font-bold tracking-tight !text-white">TranspaRelief</span>
              <span className="hidden text-[10px] font-medium !text-slate-300 sm:block">Philippine Disaster Watch &amp; Tracker</span>
            </span>
          </NavLink>
        ) : (
          <NavLink
            to="/"
            aria-label="TranspaRelief homepage"
            title="TranspaRelief homepage"
            className="group inline-flex h-10 min-w-0 shrink-0 items-center rounded-full border border-amber-400/50 bg-slate-900/90 text-amber-300 transition-colors hover:bg-slate-800"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
              <Radar aria-hidden="true" className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <span className="max-w-0 -translate-x-2 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-out group-hover:ml-2.5 group-hover:max-w-[220px] group-hover:translate-x-0 group-hover:opacity-100">
              <span className="block font-display text-sm font-bold text-white">TranspaRelief</span>
              <span className="block text-[10px] font-medium text-slate-300">Philippine Disaster Watch &amp; Tracker</span>
            </span>
          </NavLink>
        )}

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Primary navigation">
          {renderFocusExit(false)}
          {renderPrimaryLinks(false)}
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
              <HandCoins aria-hidden="true" className="mr-1 inline h-4 w-4 align-[-3px]" />
              Donate
            </NavLink>
            <WalletButton />
          </div>
          {user && accountLabel && <span className="sr-only">Signed in as {accountLabel}</span>}
        </div>

        <button
          type="button"
          className="min-h-11 min-w-11 shrink-0 rounded-md p-2 text-paper-100 xl:hidden"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-rise-in box-border w-full max-w-full min-w-0 border-t border-ink-800 bg-[#0B121E] px-4 pb-4 pt-2 xl:hidden">
          <nav className="flex flex-col gap-1" aria-label="Primary navigation">
            {renderFocusExit(true)}
            {renderPrimaryLinks(true)}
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
                <HandCoins aria-hidden="true" className="mr-1 inline h-4 w-4 align-[-3px]" />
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
