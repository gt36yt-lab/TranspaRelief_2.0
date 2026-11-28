import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { HelpRequestReasonValue, IslandGroup } from "../types";

export type HelpRequestStatus = "new" | "acknowledged" | "in_progress" | "resolved";

export interface HelpRequest {
  id: string;
  familyId: string;
  requesterName: string;
  requestType: HelpRequestReasonValue;
  message: string;
  islandGroup?: IslandGroup;
  region?: string;
  province?: string;
  cityMunicipality?: string;
  barangay?: string;
  regionPsgcCode?: string;
  provincePsgcCode?: string;
  cityPsgcCode?: string;
  barangayPsgcCode?: string;
  status: HelpRequestStatus;
  createdAt: string;
}

interface HelpRequestContextValue {
  requests: HelpRequest[];
  addRequest: (request: Omit<HelpRequest, "id" | "status" | "createdAt">) => HelpRequest;
  updateRequestStatus: (id: string, status: HelpRequestStatus) => void;
}

const STORAGE_KEY = "transparelief.help-requests";
const HelpRequestContext = createContext<HelpRequestContextValue | null>(null);

function readRequests(): HelpRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? (value as HelpRequest[]) : [];
  } catch {
    return [];
  }
}

export function HelpRequestProvider({ children }: { children: ReactNode }) {
  const [requests, setRequests] = useState<HelpRequest[]>(readRequests);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
  }, [requests]);

  function addRequest(input: Omit<HelpRequest, "id" | "status" | "createdAt">) {
    const request: HelpRequest = {
      ...input,
      id: `HELP-${Date.now().toString(36).toUpperCase()}`,
      status: "new",
      createdAt: new Date().toISOString(),
    };
    setRequests((current) => [request, ...current]);
    return request;
  }

  function updateRequestStatus(id: string, status: HelpRequestStatus) {
    setRequests((current) => current.map((request) => request.id === id ? { ...request, status } : request));
  }

  return <HelpRequestContext.Provider value={{ requests, addRequest, updateRequestStatus }}>{children}</HelpRequestContext.Provider>;
}

export function useHelpRequests(): HelpRequestContextValue {
  const context = useContext(HelpRequestContext);
  if (!context) throw new Error("useHelpRequests must be used within HelpRequestProvider");
  return context;
}
