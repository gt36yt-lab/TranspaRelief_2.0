import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { useFamilyRegistry } from "./FamilyRegistryContext";
import { writeLocalStorageJson } from "../lib/localStorage";
import type { FamilyMessage, FamilyMessageRole } from "../types";

const STORAGE_KEY = "transparelief.family-messages";
const MESSAGE_ROLES: FamilyMessageRole[] = ["family", "lgu", "super_admin"];

interface MessageContextValue {
  messages: FamilyMessage[];
  sendFamilyMessage: (familyId: string, text: string) => void;
  sendAdminMessage: (familyId: string, text: string) => void;
  markThreadRead: (familyId: string) => void;
}

const MessageContext = createContext<MessageContextValue | null>(null);

function isFamilyMessage(value: unknown): value is FamilyMessage {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  return typeof message.id === "string"
    && typeof message.familyId === "string"
    && MESSAGE_ROLES.includes(message.senderRole as FamilyMessageRole)
    && typeof message.senderLabel === "string"
    && typeof message.text === "string"
    && typeof message.sentAt === "string"
    && Array.isArray(message.unreadFor)
    && message.unreadFor.every((role) => MESSAGE_ROLES.includes(role as FamilyMessageRole));
}

function readMessages(): FamilyMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isFamilyMessage) : [];
  } catch {
    return [];
  }
}

function makeMessageId(): string {
  return `message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function MessageProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { families } = useFamilyRegistry();
  const [messages, setMessages] = useState<FamilyMessage[]>(readMessages);

  useEffect(() => {
    writeLocalStorageJson(STORAGE_KEY, messages);
  }, [messages]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setMessages(readMessages());
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  function appendMessage(familyId: string, senderRole: FamilyMessageRole, senderLabel: string, text: string) {
    const normalizedFamilyId = familyId.trim().toUpperCase();
    const family = families.find((item) => item.id.toUpperCase() === normalizedFamilyId);
    const messageText = text.trim();
    if (!family) throw new Error("Enter a registered Family ID to start a conversation.");
    if (!messageText) throw new Error("Write a message before sending.");
    if (messageText.length > 2000) throw new Error("Messages must be 2,000 characters or fewer.");

    const unreadFor: FamilyMessageRole[] = senderRole === "family" ? ["lgu", "super_admin"] : ["family"];
    const nextMessage: FamilyMessage = {
      id: makeMessageId(),
      familyId: family.id,
      senderRole,
      senderLabel,
      text: messageText,
      sentAt: new Date().toISOString(),
      unreadFor,
    };
    const nextMessages = [...messages, nextMessage];
    writeLocalStorageJson(STORAGE_KEY, nextMessages);
    setMessages(nextMessages);
  }

  function sendFamilyMessage(familyId: string, text: string) {
    if (user && (
      user.role !== "family"
      || !user.familyId
      || user.familyId.toUpperCase() !== familyId.trim().toUpperCase()
    )) {
      throw new Error("Sign in to the matching family account to send a message for this Family ID.");
    }
    appendMessage(familyId, "family", `Family #${familyId.trim().toUpperCase()}`, text);
  }

  function sendAdminMessage(familyId: string, text: string) {
    if (
      user?.role !== "super_admin"
      && !(user?.role === "lgu" && user.verificationStatus === "verified")
    ) {
      throw new Error("Only verified coordinating agency personnel or the System Administrator can reply to family messages.");
    }
    const senderLabel = user.role === "lgu"
      ? `${user.agency ?? "LGU"} · ${user.officeName ?? user.position ?? user.name}`
      : user.name;
    appendMessage(familyId, user.role, senderLabel, text);
  }

  const markThreadRead = useCallback((familyId: string) => {
    const role: FamilyMessageRole | null = user?.role === "family"
      && user.familyId?.toUpperCase() === familyId.toUpperCase()
      ? "family"
      : user?.role === "lgu" && user.verificationStatus === "verified"
        ? "lgu"
        : user?.role === "super_admin"
          ? "super_admin"
          : null;
    if (!role) return;
    setMessages((current) => {
      let changed = false;
      const next = current.map((message) => {
        if (message.familyId.toUpperCase() !== familyId.toUpperCase() || !message.unreadFor.includes(role)) {
          return message;
        }
        changed = true;
        return { ...message, unreadFor: message.unreadFor.filter((unreadRole) => unreadRole !== role) };
      });
      return changed ? next : current;
    });
  }, [user]);

  return (
    <MessageContext.Provider value={{ messages, sendFamilyMessage, sendAdminMessage, markThreadRead }}>
      {children}
    </MessageContext.Provider>
  );
}

export function useMessages(): MessageContextValue {
  const context = useContext(MessageContext);
  if (!context) throw new Error("useMessages must be used within MessageProvider");
  return context;
}
