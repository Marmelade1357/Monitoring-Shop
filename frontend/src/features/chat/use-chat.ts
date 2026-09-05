import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { contactsQueryKey } from "@/hooks/use-socket";
import type { ChatMessage } from "@/types/api";

/** peerId 0 = Team-Kanal, sonst die User-ID der Direktnachricht. */
export const chatKeys = {
  messages: (peerId: number) => ["chat", "messages", peerId] as const,
};

interface MessagesResponse {
  messages: ChatMessage[];
}

export function useMessages(peerId: number) {
  return useQuery({
    queryKey: chatKeys.messages(peerId),
    queryFn: () =>
      peerId === 0
        ? api.get<MessagesResponse>("/chat/team")
        : api.get<MessagesResponse>(`/chat/dm/${peerId}`),
    select: (data) => data.messages,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ peerId, lastMessageId }: { peerId: number; lastMessageId: number }) =>
      api.post("/chat/read", { peerId, lastMessageId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: contactsQueryKey }),
  });
}

export function belongsToPeer(message: ChatMessage, peerId: number, myId: number): boolean {
  if (peerId === 0) return message.recipientId == null;
  return (
    (message.senderId === peerId && message.recipientId === myId) ||
    (message.senderId === myId && message.recipientId === peerId)
  );
}

export function appendMessage(messages: ChatMessage[] | undefined, message: ChatMessage): ChatMessage[] {
  if (!messages) return [message];
  if (messages.some((m) => m.id === message.id)) return messages;
  return [...messages, message].sort((a, b) => a.id - b.id);
}
