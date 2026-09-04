import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth-context";
import { useChat } from "../chat-context";
import type { ChatMessage } from "../types";

type Selected = { type: "team" } | { type: "dm"; userId: number; name: string };

function formatTime(iso: string) {
  // SQLite speichert "YYYY-MM-DD HH:MM:SS" in UTC (datetime('now')) - für die Anzeige
  // als ISO mit "Z" markieren, damit der Browser lokal umrechnet statt es als lokale
  // Zeit misszuverstehen.
  const d = new Date(iso.replace(" ", "T") + "Z");
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export default function Chat() {
  const { user } = useAuth();
  const { socket, contacts, teamUnread, onlineUserIds, refreshContacts } = useChat();
  const [selected, setSelected] = useState<Selected>({ type: "team" });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  function markRead(sel: Selected) {
    api.post("/chat/read", { peerId: sel.type === "team" ? 0 : sel.userId }).then(refreshContacts).catch(() => {});
  }

  function loadConversation(sel: Selected) {
    setLoading(true);
    const path = sel.type === "team" ? "/chat/team" : `/chat/dm/${sel.userId}`;
    api
      .get<{ messages: ChatMessage[] }>(path)
      .then((res) => {
        setMessages(res.messages);
        markRead(sel);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadConversation(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.type === "dm" ? selected.userId : "team"]);

  useEffect(() => {
    if (!socket) return;
    function onMessage(message: ChatMessage) {
      const sel = selectedRef.current;
      const belongsToOpenConversation =
        sel.type === "team"
          ? message.recipientId === null
          : (message.senderId === sel.userId && message.recipientId === user?.id) ||
            (message.senderId === user?.id && message.recipientId === sel.userId);
      if (!belongsToOpenConversation) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      markRead(sel);
    }
    socket.on("chat:message", onMessage);
    return () => {
      socket.off("chat:message", onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, user?.id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function send(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !socket) return;
    setError(null);
    setDraft("");
    socket.emit(
      "chat:send",
      { recipientId: selected.type === "team" ? null : selected.userId, body },
      (ack?: { error?: string }) => {
        if (ack?.error) setError(ack.error);
      }
    );
  }

  const sortedContacts = useMemo(
    () => [...contacts].sort((a, b) => a.displayName.localeCompare(b.displayName, "de")),
    [contacts]
  );

  return (
    <div className="page chat-page">
      <div className="chat-layout">
        <div className="chat-sidebar">
          <button
            className={`chat-contact${selected.type === "team" ? " active" : ""}`}
            onClick={() => setSelected({ type: "team" })}
          >
            <span className="chat-contact-name">💬 Team-Chat</span>
            {teamUnread > 0 && <span className="nav-badge">{teamUnread > 99 ? "99+" : teamUnread}</span>}
          </button>
          {sortedContacts.map((c) => (
            <button
              key={c.id}
              className={`chat-contact${selected.type === "dm" && selected.userId === c.id ? " active" : ""}`}
              onClick={() => setSelected({ type: "dm", userId: c.id, name: c.displayName })}
            >
              <span className={`chat-online-dot${onlineUserIds.has(c.id) ? " online" : ""}`} />
              <span className="chat-contact-name">{c.displayName}</span>
              {c.unreadCount > 0 && <span className="nav-badge">{c.unreadCount > 99 ? "99+" : c.unreadCount}</span>}
            </button>
          ))}
          {sortedContacts.length === 0 && <p className="muted" style={{ padding: "8px 12px" }}>Keine weiteren Nutzer.</p>}
        </div>

        <div className="chat-main">
          <div className="chat-header">
            {selected.type === "team" ? "Team-Chat" : selected.name}
            {selected.type === "dm" && (
              <span className={`chat-online-dot${onlineUserIds.has(selected.userId) ? " online" : ""}`} style={{ marginLeft: 8 }} />
            )}
          </div>

          <div className="chat-messages" ref={listRef}>
            {loading && <div className="muted" style={{ padding: 16 }}>Lädt…</div>}
            {!loading && messages.length === 0 && (
              <div className="muted" style={{ padding: 16 }}>Noch keine Nachrichten - schreib die erste!</div>
            )}
            {!loading &&
              messages.map((m) => (
                <div key={m.id} className={`chat-bubble-row${m.senderId === user?.id ? " own" : ""}`}>
                  <div className="chat-bubble">
                    {selected.type === "team" && m.senderId !== user?.id && (
                      <div className="chat-bubble-sender">{m.senderName}</div>
                    )}
                    <div className="chat-bubble-body">{m.body}</div>
                    <div className="chat-bubble-time">{formatTime(m.createdAt)}</div>
                  </div>
                </div>
              ))}
          </div>

          {error && <p className="error-text" style={{ margin: "0 12px" }}>{error}</p>}

          <form className="chat-input-row" onSubmit={send}>
            <input
              type="text"
              placeholder={socket ? "Nachricht schreiben…" : "Verbindung wird aufgebaut…"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={!socket}
              maxLength={2000}
            />
            <button className="btn btn-primary" type="submit" disabled={!socket || !draft.trim()} style={{ width: "auto", marginTop: 0 }}>
              Senden
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
