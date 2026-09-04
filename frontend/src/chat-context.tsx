import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "./auth-context";
import { api, getToken } from "./api";
import type { ChatContact, ChatMessage } from "./types";

interface ChatContextValue {
  socket: Socket | null;
  contacts: ChatContact[];
  teamUnread: number;
  totalUnread: number;
  onlineUserIds: Set<number>;
  refreshContacts: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

// Eine einzige Socket-Verbindung fürs ganze eingeloggte Frontend (nicht erst beim Öffnen
// der Chat-Seite) - so kann das Ungelesen-Abzeichen im Nav-Tab live aktualisiert werden,
// auch während man gerade auf einer ganz anderen Seite ist.
export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [teamUnread, setTeamUnread] = useState(0);
  const [onlineIds, setOnlineIds] = useState<Set<number>>(new Set());
  const socketRef = useRef<Socket | null>(null);

  function refreshContacts() {
    api
      .get<{ team: { unreadCount: number }; users: ChatContact[] }>("/chat/contacts")
      .then((res) => {
        setTeamUnread(res.team.unreadCount);
        setContacts(res.users);
      })
      .catch(() => {
        // Kontaktliste ist nur für Badges/die Chat-Seite relevant - ein einzelner
        // fehlgeschlagener Refresh soll nicht die ganze App stören.
      });
  }

  useEffect(() => {
    if (!user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocket(null);
      setContacts([]);
      setTeamUnread(0);
      setOnlineIds(new Set());
      return;
    }

    const s = io({ auth: { token: getToken() } });
    socketRef.current = s;
    setSocket(s);

    s.on("chat:presence", (payload: { onlineUserIds: number[] }) => {
      setOnlineIds(new Set(payload.onlineUserIds));
    });
    // Bei jeder neuen Nachricht irgendwo die Kontaktliste (= Ungelesen-Zähler) neu laden.
    // Für ein kleines Team unproblematisch und deutlich einfacher als eine eigene
    // Client-seitige Zähllogik parallel zur serverseitigen.
    s.on("chat:message", () => refreshContacts());
    // Beim Löschen ebenfalls neu laden - eine gelöschte, noch ungelesene Nachricht soll
    // nicht weiter im Ungelesen-Zähler mitzählen.
    s.on("chat:deleted", () => refreshContacts());

    refreshContacts();

    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const totalUnread = teamUnread + contacts.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <ChatContext.Provider value={{ socket, contacts, teamUnread, totalUnread, onlineUserIds: onlineIds, refreshContacts }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat muss innerhalb von ChatProvider verwendet werden.");
  return ctx;
}
