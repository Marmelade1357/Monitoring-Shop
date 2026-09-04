import { useState, type FormEvent, type KeyboardEvent } from "react";
import { SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const MAX = 2000;
const WARN_AT = 1800;

interface ComposerProps {
  disabled?: boolean;
  placeholder?: string;
  onSend: (body: string) => void;
}

/** Mehrzeilige Eingabe: Enter sendet, Shift+Enter Zeilenumbruch. */
export function Composer({ disabled, placeholder, onSend }: ComposerProps) {
  const [draft, setDraft] = useState("");
  const trimmed = draft.trim();
  const canSend = !disabled && trimmed.length > 0 && trimmed.length <= MAX;

  function submit() {
    if (!canSend) return;
    onSend(trimmed);
    setDraft("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={onSubmit} className="border-t bg-background p-3">
      <div className="flex items-end gap-2">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
          onKeyDown={onKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          maxLength={MAX}
          rows={1}
          aria-label="Nachricht"
          className="max-h-36 min-h-11 flex-1 resize-none"
        />
        <Button type="submit" size="icon-lg" disabled={!canSend} aria-label="Senden">
          <SendIcon />
        </Button>
      </div>
      {draft.length >= WARN_AT && (
        <p className="mt-1 text-right text-xs text-muted-foreground tabular-nums">
          {draft.length} / {MAX}
        </p>
      )}
    </form>
  );
}
