import { useCallback, useSyncExternalStore } from "react";

export interface EntryDraft {
  productId: number;
  userId?: number;
  dayIndex: number;
  quantity: number;
  revision: number;
  status: "saving" | "error";
  error?: string;
}
type Drafts = Record<string, EntryDraft>;
const stores = new Map<string, Drafts>();
const listeners = new Set<() => void>();

export function readEntryDrafts(key: string): Drafts {
  const existing = stores.get(key);
  if (existing) return existing;
  const initial: Drafts = {};
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    if (raw && typeof raw === "object")
      for (const [cell, value] of Object.entries(raw)) {
        const d = value as EntryDraft;
        if (
          d &&
          Number.isSafeInteger(d.productId) &&
          Number.isSafeInteger(d.dayIndex) &&
          d.dayIndex >= 0 &&
          d.dayIndex < 6 &&
          Number.isSafeInteger(d.quantity) &&
          d.quantity >= 0
        ) {
          initial[cell] = {
            ...d,
            revision: Number.isFinite(d.revision) ? d.revision : 0,
            status: "error",
            error:
              "Unbestätigter Entwurf wiederhergestellt. Serverwert prüfen und bei Bedarf erneut speichern.",
          };
        }
      }
  } catch {
    /* Session persistence is optional. */
  }
  stores.set(key, initial);
  return initial;
}

export function updateEntryDrafts(key: string, update: (prev: Drafts) => Drafts) {
  const next = update(readEntryDrafts(key));
  stores.set(key, next);
  try {
    if (Object.keys(next).length) sessionStorage.setItem(key, JSON.stringify(next));
    else sessionStorage.removeItem(key);
  } catch {
    /* In-memory drafts remain available. */
  }
  listeners.forEach((listener) => listener());
}

export function settleEntryDraft(key: string, cell: string, revision: number, error?: string) {
  updateEntryDrafts(key, (prev) => {
    if (prev[cell]?.revision !== revision) return prev;
    const next = { ...prev };
    if (error) next[cell] = { ...next[cell], status: "error", error };
    else delete next[cell];
    return next;
  });
}

export function useEntryDrafts(key: string) {
  const subscribe = useCallback((listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const snapshot = useCallback(() => readEntryDrafts(key), [key]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
