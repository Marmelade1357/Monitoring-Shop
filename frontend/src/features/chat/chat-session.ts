import { useSyncExternalStore } from "react";
import type { ChatMessage } from "@/types/api";

export type ConfirmedMessage = ChatMessage & { clientMessageId?: string | null };
export interface OutgoingMessage {
  clientMessageId: string;
  body: string;
  status: "pending" | "error";
  error?: string;
}
interface ConversationSession {
  draft: string;
  outgoing: OutgoingMessage[];
}
const sessions = new Map<string, ConversationSession>();
const listeners = new Set<() => void>();
export const scrollPositions = new Map<string, { top: number; bottom: boolean }>();

function read(key: string): ConversationSession {
  const existing = sessions.get(key);
  if (existing) return existing;
  let session: ConversationSession = { draft: "", outgoing: [] };
  try {
    const saved = JSON.parse(sessionStorage.getItem(`chat-draft:${key}`) || "null");
    if (saved && typeof saved.draft === "string" && Array.isArray(saved.outgoing)) {
      session = {
        draft: saved.draft,
        outgoing: saved.outgoing
          .filter((m: OutgoingMessage) => typeof m.body === "string" && typeof m.clientMessageId === "string")
          .map((m: OutgoingMessage) => ({
            ...m,
            status: "error",
            error: "Sendebestätigung fehlt. Erneutes Senden ist sicher.",
          })),
      };
    }
  } catch {
    /* In-memory drafts still work if browser storage is unavailable. */
  }
  sessions.set(key, session);
  return session;
}

export function updateChatSession(
  key: string,
  update: (current: ConversationSession) => ConversationSession
) {
  const next = update(read(key));
  sessions.set(key, next);
  try {
    sessionStorage.setItem(`chat-draft:${key}`, JSON.stringify(next));
  } catch {
    /* Storage may be disabled. */
  }
  listeners.forEach((listener) => listener());
}

export function confirmOutgoing(key: string, message: ConfirmedMessage) {
  if (
    !message.clientMessageId ||
    !read(key).outgoing.some((m) => m.clientMessageId === message.clientMessageId)
  )
    return;
  updateChatSession(key, (current) => ({
    ...current,
    outgoing: current.outgoing.filter((m) => m.clientMessageId !== message.clientMessageId),
  }));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChatSession(key: string) {
  return useSyncExternalStore(subscribe, () => read(key));
}
