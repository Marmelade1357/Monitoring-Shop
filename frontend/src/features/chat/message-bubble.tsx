import { MoreHorizontalIcon, Trash2Icon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatTimeFromSqlite } from "@/lib/format";
import type { ChatMessage } from "@/types/api";

interface MessageBubbleProps {
  message: ChatMessage;
  mine: boolean;
  showName: boolean;
  grouped: boolean;
  onDelete: () => void;
}

export function MessageBubble({ message, mine, showName, grouped, onDelete }: MessageBubbleProps) {
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start", grouped ? "mt-0.5" : "mt-3")}>
      <div className={cn("max-w-[min(100%,28rem)] min-w-0", mine && "items-end")}>
        {showName && (
          <div className="mb-0.5 px-3 text-xs font-medium text-muted-foreground">{message.senderName}</div>
        )}
        <div
          className={cn(
            "break-words rounded-2xl px-3 py-2 text-sm",
            mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
          )}
        >
          <p className="whitespace-pre-wrap">{message.body}</p>
          <div
            className={cn(
              "mt-1 flex items-center gap-1 text-[11px] tabular-nums",
              mine ? "justify-end text-primary-foreground/70" : "text-muted-foreground"
            )}
          >
            {mine && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-6 text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-primary-foreground"
                    aria-label="Nachrichtenaktionen"
                  >
                    <MoreHorizontalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                    <Trash2Icon />
                    Löschen
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <time dateTime={message.createdAt}>{formatTimeFromSqlite(message.createdAt)}</time>
          </div>
        </div>
      </div>
    </div>
  );
}
