import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { cn } from "cn";
import { Spinner } from "@/components/ui/spinner";

export type CellStatus = "idle" | "saving" | "saved" | "error";
interface NumberCellProps {
  value: number;
  onCommit: (next: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  status?: CellStatus;
  onNavigate?: (direction: "up" | "down") => void;
  size?: "sm" | "md";
  className?: string;
  min?: number;
  emphasizeNonZero?: boolean;
}
function parse(raw: string, min: number): number | null {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min ? n : null;
}
function display(n: number) {
  return n === 0 ? "" : String(n);
}

/** Editing stays local until commit; refs prevent Enter + blur from submitting twice. */
export function NumberCell({
  value,
  onCommit,
  ariaLabel,
  disabled,
  status = "idle",
  onNavigate,
  size = "md",
  className,
  min = 0,
  emphasizeNonZero = true,
}: NumberCellProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const editingRef = useRef(false);
  const dirtyRef = useRef(false);
  const lastSubmitted = useRef<number | null>(null);
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!editingRef.current && status !== "error" && inputRef.current)
      inputRef.current.value = display(value);
    if (status === "saved" || status === "idle") lastSubmitted.current = null;
  }, [value, status]);

  function commit(force = false) {
    const el = inputRef.current;
    if (!el || disabled) return;
    const next = parse(el.value, min);
    if (next === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    dirtyRef.current = false;
    el.value = display(next);
    if (force || (next !== value && next !== lastSubmitted.current)) {
      lastSubmitted.current = next;
      onCommit(next);
    }
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const el = event.currentTarget;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const base = parse(el.value, min) ?? value;
      el.value = String(Math.max(min, base + (event.key === "ArrowUp" ? 1 : -1)));
      commit();
    } else if (event.key === "Enter") {
      event.preventDefault();
      commit(status === "error");
      if (parse(el.value, min) !== null) onNavigate?.(event.shiftKey ? "up" : "down");
    } else if (event.key === "Escape") {
      event.preventDefault();
      dirtyRef.current = false;
      el.value = display(value);
      setInvalid(false);
      el.blur();
    }
  }
  const error = invalid || status === "error";
  return (
    <div className={cn("relative inline-flex flex-col", className)}>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={error || undefined}
        aria-describedby={error ? id : undefined}
        disabled={disabled}
        defaultValue={display(value)}
        placeholder="–"
        onFocus={(e) => {
          editingRef.current = true;
          e.currentTarget.select();
        }}
        onChange={(e) => {
          dirtyRef.current = true;
          lastSubmitted.current = null;
          e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, "");
        }}
        onBlur={() => {
          editingRef.current = false;
          if (dirtyRef.current) commit();
        }}
        onKeyDown={onKeyDown}
        className={cn(
          "w-full rounded-md border border-transparent bg-transparent text-center tabular-nums transition-colors placeholder:text-muted-foreground hover:not-disabled:bg-muted/70 focus-visible:border-ring focus-visible:bg-background disabled:cursor-not-allowed disabled:text-muted-foreground",
          size === "sm" ? "h-9 min-w-12 text-sm" : "h-10 min-w-14 text-sm",
          emphasizeNonZero && value > 0 && "font-semibold",
          error && "border-destructive/60 bg-destructive/5"
        )}
      />
      {status === "saving" && (
        <Spinner
          aria-label="Speichert"
          className="pointer-events-none absolute top-1 right-1 size-3 text-muted-foreground"
        />
      )}
      {status === "saved" && (
        <CheckIcon
          aria-label="Gespeichert"
          className="pointer-events-none absolute top-1 right-1 size-3 text-success"
        />
      )}
      {error && (
        <span id={id} className="mt-1 flex items-center justify-center gap-1 text-xs text-destructive">
          <CircleAlertIcon className="size-3 shrink-0" aria-hidden="true" />
          {invalid ? (
            "Ungültige Zahl"
          ) : (
            <button
              type="button"
              onClick={() => commit(true)}
              className="min-h-6 underline underline-offset-2"
              aria-label={ariaLabel + ": erneut speichern"}
            >
              Erneut
            </button>
          )}
        </span>
      )}
    </div>
  );
}
