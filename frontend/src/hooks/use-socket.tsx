import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { api, getToken } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import type { ChatContact } from "@/types/api";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  contacts: ChatContact[];
  teamUnread: number;
  totalUnread: number;
  onlineUserIds: Set<number>;
  refreshContacts: () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

interface ContactsResponse {
  team: { unreadCount: number };
  users: ChatContact[];
}

export const contactsQueryKey = ["chat", "contacts"] as const;

/**
 * Eine Socket-Verbindung für die ganze eingeloggte App. Liefert Chat-Präsenz und
 * Ungelesen-Zähler (für Nav-Badges) und reicht Server-Events an TanStack Query weiter:
 * - chat:message / chat:deleted -> Kontaktliste (Ungelesen-Zähler) neu laden
 * - plan:changed { isoYear, isoWeek } | { all } -> Wochenplan neu laden
 * - week:changed { isoYear, isoWeek } -> Wochen-Queries invalidieren (Live-Team-Updates)
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineIds, setOnlineIds] = useState<Set<number>>(() => new Set());

  const contactsQuery = useQuery({
    queryKey: contactsQueryKey,
    queryFn: () => api.get<ContactsResponse>("/chat/contacts"),
    enabled: !!user,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!user) return;

    const s = io({ auth: { token: getToken() } });
    const invalidateContacts = () => queryClient.invalidateQueries({ queryKey: contactsQueryKey });

    // Socket erst nach "connect" veröffentlichen - vorher kann ohnehin nichts gesendet werden.
    s.on("connect", () => {
      setSocket(s);
      setConnected(true);
    });
    s.on("disconnect", () => setConnected(false));
    s.on("chat:presence", (payload: { onlineUserIds: number[] }) => {
      setOnlineIds(new Set(payload.onlineUserIds));
    });
    s.on("chat:message", invalidateContacts);
    s.on("chat:deleted", invalidateContacts);
    s.on("week:changed", (payload: { isoYear?: number; isoWeek?: number; all?: boolean }) => {
      // { all: true } = Ziele/Produkte geändert -> jede Woche betroffen
      const key = payload.all ? ["week"] : ["week", payload.isoYear, payload.isoWeek];
      // Während eigene Speicherungen dieser Woche laufen, nicht dazwischenfunken - die
      // Mutation lädt nach ihrem Abschluss selbst frisch (sonst flackern optimistische Werte).
      const mutationKey = payload.all ? ["entries"] : ["entries", payload.isoYear, payload.isoWeek];
      if (queryClient.isMutating({ mutationKey }) > 0) return;
      void queryClient.invalidateQueries({ queryKey: key });
    });

    s.on("plan:changed", (payload: { isoYear?: number; isoWeek?: number; all?: boolean }) => {
      void queryClient.invalidateQueries({
        queryKey: payload.all ? ["wochenplan"] : ["wochenplan", "week", payload.isoYear, payload.isoWeek],
      });
    });

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
      setOnlineIds(new Set());
    };
  }, [user, queryClient]);

  const contacts = useMemo(() => contactsQuery.data?.users ?? [], [contactsQuery.data]);
  const teamUnread = contactsQuery.data?.team.unreadCount ?? 0;
  const totalUnread = teamUnread + contacts.reduce((sum, c) => sum + c.unreadCount, 0);

  const value = useMemo<SocketContextValue>(
    () => ({
      socket,
      connected,
      contacts,
      teamUnread,
      totalUnread,
      onlineUserIds: onlineIds,
      refreshContacts: () => void queryClient.invalidateQueries({ queryKey: contactsQueryKey }),
    }),
    [socket, connected, contacts, teamUnread, totalUnread, onlineIds, queryClient]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket muss innerhalb von SocketProvider verwendet werden.");
  return ctx;
}
