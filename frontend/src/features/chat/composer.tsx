import { type FormEvent, type KeyboardEvent } from "react";
import { SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const MAX = 2000;
const WARN_AT = 1800;

interface ComposerProps {
  disabled?: boolean;
  placeholder?: string;
  onSend: (body: string) => void;
  draft: string;
  onDraftChange: (draft: string) => void;
}

/** Mehrzeilige Eingabe: Enter sendet, Shift+Enter Zeilenumbruch. */
export function Composer({ disabled, placeholder, onSend, draft, onDraftChange }: ComposerProps) {
  const trimmed = draft.trim();
  const canSend = !disabled && trimmed.length > 0 && trimmed.length <= MAX;

  function submit() {
    if (!canSend) return;
    onSend(trimmed);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229 &&
      window.matchMedia("(pointer: fine)").matches
    ) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={onSubmit} className="shrink-0 border-t bg-card p-4 md:px-6">
      <label htmlFor="chat-message" className="mb-2 block text-sm font-medium">
        Nachricht
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          value={draft}
          id="chat-message"
          onChange={(e) => onDraftChange(e.target.value.slice(0, MAX))}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          maxLength={MAX}
          rows={1}
          aria-label="Nachricht"
          aria-describedby="chat-composer-hint"
          className="max-h-36 min-h-20 flex-1 resize-y text-base md:text-sm"
        />
        <Button type="submit" size="icon-lg" disabled={!canSend} aria-label="Senden">
          <SendIcon />
        </Button>
      </div>
      <div
        id="chat-composer-hint"
        className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"
      >
        <span>
          {disabled
            ? "Nicht verbunden. Du kannst deinen Entwurf weiter bearbeiten."
            : "Desktop: Enter sendet · Shift + Enter für eine neue Zeile"}
        </span>
        <span>
          {draft.length >= WARN_AT
            ? `${draft.length} / ${MAX} Zeichen`
            : "Entwurf bleibt in diesem Browser-Tab erhalten"}
        </span>
      </div>
    </form>
  );
}
