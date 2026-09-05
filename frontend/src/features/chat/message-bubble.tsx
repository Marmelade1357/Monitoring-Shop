import { CheckIcon, MoreHorizontalIcon, Trash2Icon } from "lucide-react";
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
      <div className={cn("max-w-[min(100%,32rem)] min-w-0", mine && "items-end")}>
        {showName && (
          <div className="mb-0.5 px-3 text-xs font-medium text-muted-foreground">{message.senderName}</div>
        )}
        <div
          className={cn(
            "break-words rounded-xl border px-4 py-3 text-sm leading-relaxed",
            mine ? "border-primary/20 bg-primary/10 text-foreground" : "border-border bg-card text-foreground"
          )}
        >
          <p className="whitespace-pre-wrap">{message.body}</p>
          <div
            className={cn(
              "mt-2 flex items-center gap-2 text-xs text-muted-foreground tabular-nums",
              mine && "justify-end"
            )}
          >
            {mine && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-11 text-muted-foreground hover:bg-muted md:size-8"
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
            {mine && (
              <span className="inline-flex items-center gap-1" title="Vom Server bestätigt">
                <CheckIcon className="size-3" aria-hidden="true" />
                Gesendet
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
