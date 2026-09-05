import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDownIcon, ArrowLeftIcon, RotateCcwIcon, WifiOffIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useAuth } from "@/hooks/use-auth";
import { useSocket } from "@/hooks/use-socket";
import { formatChatDay } from "@/lib/format";
import { getToken } from "@/lib/api";
import type { ChatMessage } from "@/types/api";
import { Composer } from "./composer";
import { MessageBubble } from "./message-bubble";
import { appendMessage, belongsToPeer, chatKeys, useMarkRead, useMessages } from "./use-chat";
import {
  confirmOutgoing,
  scrollPositions,
  updateChatSession,
  useChatSession,
  type ConfirmedMessage,
  type OutgoingMessage,
} from "./chat-session";

const nearBottom = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 80;
const dayKey = (value: string) => value.slice(0, 10);
function isGrouped(prev: ChatMessage | undefined, curr: ChatMessage) {
  if (!prev || prev.senderId !== curr.senderId || dayKey(prev.createdAt) !== dayKey(curr.createdAt))
    return false;
  return (
    new Date(curr.createdAt.replace(" ", "T") + "Z").getTime() -
      new Date(prev.createdAt.replace(" ", "T") + "Z").getTime() <
    300_000
  );
}

export default function Conversation() {
  const { userId } = useParams();
  const { user } = useAuth();
  const peerId = userId ? Number(userId) : 0;
  return <ConversationContent key={`${user?.id}:${peerId}`} peerId={peerId} />;
}

function ConversationContent({ peerId }: { peerId: number }) {
  const isTeam = peerId === 0;
  const { user } = useAuth();
  const { socket, connected, contacts, onlineUserIds } = useSocket();
  const queryClient = useQueryClient();
  const messages = useMessages(peerId);
  const { mutate: markRead } = useMarkRead();
  const sessionKey = `${user?.id}:${peerId}`;
  const session = useChatSession(sessionKey);
  const peer = contacts.find((c) => c.id === peerId);
  const title = isTeam ? "Team-Chat" : (peer?.displayName ?? "Direktnachricht");
  const listRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const stickToBottom = useRef(scrollPositions.get(sessionKey)?.bottom ?? true);
  const lastReadId = useRef(0);
  const [hasNew, setHasNew] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const items = messages.data ?? [];

  const acknowledgeVisible = useCallback(() => {
    const data = queryClient.getQueryData<{ messages: ChatMessage[] }>(chatKeys.messages(peerId));
    const id = data?.messages.at(-1)?.id ?? 0;
    if (document.visibilityState !== "visible" || !stickToBottom.current || !id || id <= lastReadId.current)
      return;
    lastReadId.current = id;
    markRead(
      { peerId, lastMessageId: id },
      {
        onError: () => {
          lastReadId.current = 0;
        },
      }
    );
  }, [markRead, peerId, queryClient]);

  useEffect(() => {
    acknowledgeVisible();
    document.addEventListener("visibilitychange", acknowledgeVisible);
    return () => document.removeEventListener("visibilitychange", acknowledgeVisible);
  }, [acknowledgeVisible, messages.dataUpdatedAt]);

  useEffect(() => {
    if (connected) void queryClient.invalidateQueries({ queryKey: chatKeys.messages(peerId) });
  }, [connected, peerId, queryClient]);

  useEffect(() => {
    for (const message of messages.data ?? []) confirmOutgoing(sessionKey, message as ConfirmedMessage);
  }, [messages.data, sessionKey]);

  useEffect(() => {
    if (!socket || !user) return;
    function onMessage(message: ConfirmedMessage) {
      if (!belongsToPeer(message, peerId, user!.id)) return;
      const atBottom = stickToBottom.current;
      queryClient.setQueryData(
        chatKeys.messages(peerId),
        (prev: { messages: ChatMessage[] } | undefined) => ({
          messages: appendMessage(prev?.messages, message),
        })
      );
      if (message.senderId === user!.id) confirmOutgoing(sessionKey, message);
      if (!atBottom && message.senderId !== user!.id) setHasNew(true);
    }
    function onDeleted({ id }: { id: number }) {
      queryClient.setQueryData(
        chatKeys.messages(peerId),
        (prev: { messages: ChatMessage[] } | undefined) =>
          prev && { messages: prev.messages.filter((m) => m.id !== id) }
      );
    }
    socket.on("chat:message", onMessage);
    socket.on("chat:deleted", onDeleted);
    return () => {
      socket.off("chat:message", onMessage);
      socket.off("chat:deleted", onDeleted);
    };
  }, [socket, user, peerId, queryClient, sessionKey]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || !messages.data) return;
    if (!restored.current) {
      const saved = scrollPositions.get(sessionKey);
      el.scrollTop = saved && !saved.bottom ? saved.top : el.scrollHeight;
      restored.current = true;
    } else if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.data, session.outgoing, sessionKey]);

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    stickToBottom.current = nearBottom(el);
    scrollPositions.set(sessionKey, { top: el.scrollTop, bottom: stickToBottom.current });
    if (stickToBottom.current) {
      setHasNew(false);
      acknowledgeVisible();
    }
  }

  function scrollToBottom() {
    const el = listRef.current;
    if (!el) return;
    stickToBottom.current = true;
    el.scrollTo({ top: el.scrollHeight });
    setHasNew(false);
    acknowledgeVisible();
  }

  function transmit(outgoing: OutgoingMessage) {
    if (!socket?.connected) return;
    const sendingToken = getToken();
    updateChatSession(sessionKey, (current) => ({
      ...current,
      outgoing: current.outgoing.map((m) =>
        m.clientMessageId === outgoing.clientMessageId ? { ...m, status: "pending", error: undefined } : m
      ),
    }));
    socket.timeout(10_000).emit(
      "chat:send",
      {
        recipientId: isTeam ? null : peerId,
        body: outgoing.body,
        clientMessageId: outgoing.clientMessageId,
      },
      (timeout: Error | null, ack?: { error?: string; message?: ConfirmedMessage }) => {
        if (ack?.message) {
          const message = ack.message;
          if (getToken() === sendingToken) {
            queryClient.setQueryData(
              chatKeys.messages(peerId),
              (prev: { messages: ChatMessage[] } | undefined) => ({
                messages: appendMessage(prev?.messages, message),
              })
            );
          }
          confirmOutgoing(sessionKey, message);
          return;
        }
        updateChatSession(sessionKey, (current) => ({
          ...current,
          outgoing: current.outgoing.map((m) =>
            m.clientMessageId === outgoing.clientMessageId
              ? {
                  ...m,
                  status: "error",
                  error: timeout
                    ? "Keine Sendebestätigung erhalten. Erneutes Senden ist sicher."
                    : (ack?.error ?? "Nachricht konnte nicht gesendet werden."),
                }
              : m
          ),
        }));
      }
    );
  }

  function send(body: string) {
    if (!socket?.connected) return;
    const clientMessageId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("");
    const outgoing: OutgoingMessage = { clientMessageId, body, status: "pending" };
    updateChatSession(sessionKey, (current) => ({ draft: "", outgoing: [...current.outgoing, outgoing] }));
    stickToBottom.current = true;
    transmit(outgoing);
  }

  function confirmDelete() {
    if (!deleteMessage || !socket?.connected || deleting) return;
    const id = deleteMessage.id;
    setDeleting(true);
    setDeleteError("");
    socket
      .timeout(10_000)
      .emit("chat:delete", { id }, (timeout: Error | null, ack?: { error?: string; ok?: boolean }) => {
        setDeleting(false);
        if (timeout || ack?.error || !ack?.ok) {
          setDeleteError(
            ack?.error ?? "Keine Bestätigung erhalten. Bitte den Verlauf prüfen und erneut versuchen."
          );
          return;
        }
        queryClient.setQueryData(
          chatKeys.messages(peerId),
          (prev: { messages: ChatMessage[] } | undefined) =>
            prev && { messages: prev.messages.filter((m) => m.id !== id) }
        );
        setDeleteMessage(null);
      });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <header className="flex min-h-20 shrink-0 items-center gap-3 border-b bg-card px-4 py-4 md:px-6">
        <Button variant="ghost" size="icon-lg" className="md:hidden" asChild>
          <Link to="/chat" aria-label="Zurück zur Liste">
            <ArrowLeftIcon />
          </Link>
        </Button>
        {!isTeam && (
          <UserAvatar name={title} size="md" online={peer ? onlineUserIds.has(peer.id) : undefined} />
        )}
        <div className="min-w-0">
          <h2 className="break-words font-semibold">{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {isTeam
              ? "Für alle aktiven Mitarbeiter im Shop"
              : `Nur du und ${title}${peer ? ` · ${onlineUserIds.has(peer.id) ? "Online" : "Offline"}` : ""}`}
          </p>
        </div>
      </header>
      {!connected && (
        <div role="status" className="flex items-center gap-2 border-b bg-muted px-4 py-3 text-sm md:px-6">
          <WifiOffIcon className="size-4 shrink-0" aria-hidden="true" />
          Verbindung unterbrochen oder wird aufgebaut. Deine Entwürfe bleiben erhalten.
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        {/* Scroll regions need keyboard focus so Page Up/Down works without a pointer. */}
        <div
          ref={listRef}
          role="region"
          onScroll={onScroll}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-scrollable history
          tabIndex={0}
          aria-label={`Nachrichten: ${title}`}
          className="h-full overflow-y-auto overscroll-contain px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6"
        >
          {messages.isPending && (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">
              Nachrichten werden geladen…
            </p>
          )}
          {messages.isError && <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />}
          {!messages.isPending &&
            !messages.isError &&
            items.length === 0 &&
            session.outgoing.length === 0 && (
              <EmptyState
                title={isTeam ? "Hier beginnt euer Teamgespräch" : `Dein Gespräch mit ${title}`}
                description={
                  isTeam
                    ? "Teile Informationen, die das ganze Shop-Team betreffen."
                    : "Nachrichten in diesem Gespräch sehen nur ihr beide."
                }
              />
            )}
          {items.length >= 200 && (
            <p className="mb-4 text-center text-xs text-muted-foreground">
              Die letzten 200 Nachrichten werden angezeigt.
            </p>
          )}
          {items.map((m, i) => {
            const prev = items[i - 1];
            const grouped = isGrouped(prev, m);
            const mine = m.senderId === user?.id;
            return (
              <div key={m.id}>
                {(!prev || dayKey(prev.createdAt) !== dayKey(m.createdAt)) && (
                  <div className="my-6 flex items-center gap-4">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs font-medium text-muted-foreground">
                      {formatChatDay(m.createdAt)}
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                )}
                <MessageBubble
                  message={m}
                  mine={mine}
                  showName={isTeam && !mine && !grouped}
                  grouped={grouped}
                  onDelete={() => {
                    setDeleteError("");
                    setDeleteMessage(m);
                  }}
                />
              </div>
            );
          })}
          {session.outgoing.map((m) => (
            <div key={m.clientMessageId} className="mt-4 flex justify-end">
              <div className="max-w-[min(100%,32rem)] rounded-xl border bg-card p-4">
                <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
                <div role="status" className="mt-2 text-xs text-muted-foreground">
                  {m.status === "pending" ? (
                    "Wird gesendet…"
                  ) : (
                    <>
                      <p className="text-destructive">{m.error}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 min-h-11"
                        disabled={!connected}
                        onClick={() => transmit(m)}
                      >
                        <RotateCcwIcon />
                        Erneut senden
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {hasNew && (
          <Button className="absolute bottom-4 left-1/2 -translate-x-1/2 shadow-md" onClick={scrollToBottom}>
            <ArrowDownIcon />
            Neue Nachrichten
          </Button>
        )}
      </div>
      <Composer
        disabled={!connected}
        placeholder={`Nachricht an ${title}…`}
        draft={session.draft}
        onDraftChange={(draft) => updateChatSession(sessionKey, (current) => ({ ...current, draft }))}
        onSend={send}
      />
      <AlertDialog
        open={deleteMessage !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteMessage(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nachricht löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              {isTeam
                ? "Die Nachricht wird für das gesamte Team dauerhaft entfernt."
                : `Die Nachricht wird für dich und ${title} dauerhaft entfernt.`}
              <span className="mt-3 block max-h-32 overflow-y-auto whitespace-pre-wrap break-words italic text-foreground">
                „{deleteMessage?.body}“
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting || !connected}
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              {deleting ? "Wird gelöscht…" : "Für alle löschen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
