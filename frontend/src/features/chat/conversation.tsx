import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDownIcon, ArrowLeftIcon, WifiOffIcon } from "lucide-react";
import { toast } from "sonner";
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
import type { ChatMessage } from "@/types/api";
import { Composer } from "./composer";
import { MessageBubble } from "./message-bubble";
import { appendMessage, belongsToPeer, chatKeys, useMarkRead, useMessages } from "./use-chat";

const GROUP_MS = 5 * 60 * 1000;

function dayKey(sqlite: string): string {
  return sqlite.slice(0, 10);
}

function isGrouped(prev: ChatMessage | undefined, curr: ChatMessage): boolean {
  if (!prev || prev.senderId !== curr.senderId) return false;
  if (dayKey(prev.createdAt) !== dayKey(curr.createdAt)) return false;
  const a = new Date(prev.createdAt.replace(" ", "T") + "Z").getTime();
  const b = new Date(curr.createdAt.replace(" ", "T") + "Z").getTime();
  return b - a < GROUP_MS;
}

function nearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 80;
}

/** Eine Konversation: Team (kein userId) oder Direktnachricht. */
export default function Conversation() {
  const { userId } = useParams();
  const peerId = userId ? Number(userId) : 0;
  const isTeam = peerId === 0;
  const { user } = useAuth();
  const { socket, connected, contacts, onlineUserIds } = useSocket();
  const queryClient = useQueryClient();
  const messages = useMessages(peerId);
  const markRead = useMarkRead();

  const peer = contacts.find((c) => c.id === peerId);
  const title = isTeam ? "Team-Chat" : (peer?.displayName ?? "Direktnachricht");

  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const [hasNew, setHasNew] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleteLabel, setDeleteLabel] = useState("");

  useEffect(() => {
    if (messages.data) markRead.mutate(peerId);
    // Nur beim Öffnen / Wechsel der Konversation, nicht bei jeder Mutation-Identität.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerId, messages.dataUpdatedAt]);

  useEffect(() => {
    if (!socket || !user) return;

    function onMessage(message: ChatMessage) {
      if (!belongsToPeer(message, peerId, user!.id)) return;
      queryClient.setQueryData(chatKeys.messages(peerId), (prev: { messages: ChatMessage[] } | undefined) => {
        if (!prev) return { messages: [message] };
        return { messages: appendMessage(prev.messages, message) };
      });
      markRead.mutate(peerId);
      const el = listRef.current;
      if (el && nearBottom(el)) {
        requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
      } else if (message.senderId !== user!.id) {
        setHasNew(true);
      }
    }

    function onDeleted(payload: { id: number }) {
      queryClient.setQueryData(chatKeys.messages(peerId), (prev: { messages: ChatMessage[] } | undefined) => {
        if (!prev) return prev;
        return { messages: prev.messages.filter((m) => m.id !== payload.id) };
      });
    }

    socket.on("chat:message", onMessage);
    socket.on("chat:deleted", onDeleted);
    return () => {
      socket.off("chat:message", onMessage);
      socket.off("chat:deleted", onDeleted);
    };
  }, [socket, user, peerId, queryClient, markRead]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.data]);

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    const atBottom = nearBottom(el);
    stickToBottom.current = atBottom;
    if (atBottom) setHasNew(false);
  }

  function scrollToBottom() {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setHasNew(false);
    stickToBottom.current = true;
  }

  function send(body: string) {
    if (!socket) return;
    socket.emit(
      "chat:send",
      { recipientId: isTeam ? null : peerId, body },
      (ack?: { error?: string; message?: ChatMessage }) => {
        if (ack?.error) {
          toast.error("Nachricht nicht gesendet", { description: ack.error });
          return;
        }
        if (ack?.message) {
          queryClient.setQueryData(chatKeys.messages(peerId), (prev: { messages: ChatMessage[] } | undefined) => {
            if (!prev) return { messages: [ack.message!] };
            return { messages: appendMessage(prev.messages, ack.message!) };
          });
          requestAnimationFrame(() => {
            const el = listRef.current;
            if (el) el.scrollTo({ top: el.scrollHeight });
          });
        }
      }
    );
  }

  function confirmDelete() {
    if (!deleteId || !socket) return;
    const id = deleteId;
    setDeleteId(null);
    socket.emit("chat:delete", { id }, (ack?: { error?: string }) => {
      if (ack?.error) toast.error("Löschen fehlgeschlagen", { description: ack.error });
    });
  }

  const items = messages.data ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-2 md:px-4">
        <Button variant="ghost" size="icon" className="md:hidden" asChild>
          <Link to="/chat" aria-label="Zurück zur Liste">
            <ArrowLeftIcon />
          </Link>
        </Button>
        {!isTeam && <UserAvatar name={title} size="sm" online={peer ? onlineUserIds.has(peer.id) : undefined} />}
        <div className="min-w-0">
          <div className="truncate font-semibold">{title}</div>
          {!isTeam && peer && (
            <div className="text-xs text-muted-foreground">{onlineUserIds.has(peer.id) ? "online" : "offline"}</div>
          )}
        </div>
      </header>

      {!connected && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b bg-warning/10 px-3 py-1.5 text-xs text-warning"
        >
          <WifiOffIcon className="size-3.5" aria-hidden="true" />
          Verbindung wird aufgebaut…
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div ref={listRef} onScroll={onScroll} className="h-full overflow-y-auto px-3 py-3 md:px-5">
          {messages.isPending && <p className="py-8 text-center text-sm text-muted-foreground">Lädt…</p>}
          {messages.isError && <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />}
          {!messages.isPending && !messages.isError && items.length === 0 && (
            <EmptyState title="Noch keine Nachrichten" description="Schreib die erste – der Rest des Teams sieht sie sofort." />
          )}
          {items.map((m, i) => {
            const prev = items[i - 1];
            const showDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
            const grouped = isGrouped(prev, m);
            const mine = m.senderId === user?.id;
            return (
              <div key={m.id}>
                {showDay && (
                  <div className="my-4 flex items-center gap-3">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs font-medium text-muted-foreground">{formatChatDay(m.createdAt)}</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                )}
                <MessageBubble
                  message={m}
                  mine={mine}
                  showName={isTeam && !mine && !grouped}
                  grouped={grouped}
                  onDelete={() => {
                    setDeleteLabel(m.body.slice(0, 80));
                    setDeleteId(m.id);
                  }}
                />
              </div>
            );
          })}
        </div>

        {hasNew && (
          <Button
            size="sm"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md"
            onClick={scrollToBottom}
          >
            <ArrowDownIcon data-icon="inline-start" />
            Neue Nachrichten
          </Button>
        )}
      </div>

      <Composer
        disabled={!socket}
        placeholder={socket ? "Nachricht schreiben…" : "Verbindung wird aufgebaut…"}
        onSend={send}
      />

      <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nachricht löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die Nachricht wird für alle entfernt.
              {deleteLabel && (
                <span className="mt-2 block truncate italic text-foreground">„{deleteLabel}“</span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
