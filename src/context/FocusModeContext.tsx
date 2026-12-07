import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useMatch } from "react-router-dom";
import { useDisasters } from "./DisasterContext";

const STORAGE_KEY = "transparelief.focused-disaster-id";

interface FocusModeContextValue {
  focusedDisasterId: string | null;
  setFocusedDisasterId: (disasterId: string | null) => void;
  enterFocusMode: (disasterId: string) => void;
  exitFocusMode: () => void;
}

const FocusModeContext = createContext<FocusModeContextValue | null>(null);

function readFocusedDisasterId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(STORAGE_KEY)?.trim() || null;
}

export function FocusModeProvider({ children }: { children: ReactNode }) {
  const { disasters } = useDisasters();
  const location = useLocation();
  const disasterMatch = useMatch("/disaster/:disasterId");
  const [focusedDisasterId, setFocusedDisasterIdState] = useState(readFocusedDisasterId);
  const suppressedRouteFocusIdRef = useRef<string | null>(null);
  const routeDisasterId = disasterMatch?.params.disasterId
    ?? ((location.pathname === "/families" || location.pathname === "/ledger")
      ? new URLSearchParams(location.search).get("disaster") ?? undefined
      : undefined);

  const setFocusedDisasterId = useCallback((disasterId: string | null) => {
    const normalizedId = disasterId?.trim() || null;
    if (normalizedId) window.sessionStorage.setItem(STORAGE_KEY, normalizedId);
    else window.sessionStorage.removeItem(STORAGE_KEY);
    setFocusedDisasterIdState(normalizedId);
  }, []);

  const enterFocusMode = useCallback((disasterId: string) => {
    setFocusedDisasterId(disasterId);
  }, [setFocusedDisasterId]);

  const exitFocusMode = useCallback(() => {
    suppressedRouteFocusIdRef.current = routeDisasterId ?? focusedDisasterId;
    setFocusedDisasterId(null);
  }, [focusedDisasterId, routeDisasterId, setFocusedDisasterId]);

  useEffect(() => {
    if (routeDisasterId && suppressedRouteFocusIdRef.current === routeDisasterId) return;
    if (suppressedRouteFocusIdRef.current && routeDisasterId !== suppressedRouteFocusIdRef.current) {
      suppressedRouteFocusIdRef.current = null;
    }
    if (routeDisasterId) {
      if (disasters.some((disaster) => disaster.id === routeDisasterId)) {
        if (routeDisasterId !== focusedDisasterId) setFocusedDisasterId(routeDisasterId);
        return;
      }
    }
    if (focusedDisasterId && !disasters.some((disaster) => disaster.id === focusedDisasterId)) {
      setFocusedDisasterId(null);
    }
  }, [disasters, focusedDisasterId, routeDisasterId, setFocusedDisasterId]);

  return (
    <FocusModeContext.Provider value={{ focusedDisasterId, setFocusedDisasterId, enterFocusMode, exitFocusMode }}>
      {children}
    </FocusModeContext.Provider>
  );
}

export function useFocusMode(): FocusModeContextValue {
  const context = useContext(FocusModeContext);
  if (!context) throw new Error("useFocusMode must be used within FocusModeProvider");
  return context;
}
