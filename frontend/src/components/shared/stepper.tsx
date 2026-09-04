import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MinusIcon, PlusIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { CellStatus } from "@/components/shared/number-cell";
import { Spinner } from "@/components/ui/spinner";

interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  status?: CellStatus;
  min?: number;
  className?: string;
}

/**
 * Großer −/+ Stepper für die mobile Tages-Erfassung (Touch-Ziele 48 px).
 * Tipp auf die Zahl öffnet ein Zahlenfeld (Ziffernblock) zum direkten Eintippen.
 */
export function Stepper({
  value,
  onChange,
  ariaLabel,
  disabled,
  status = "idle",
  min = 0,
  className,
}: StepperProps) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function commit(raw: string) {
    const n = Math.round(Number(raw));
    setEditing(false);
    if (!Number.isFinite(n)) return;
    const next = Math.max(min, n);
    if (next !== value) onChange(next);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") commit(e.currentTarget.value);
    if (e.key === "Escape") setEditing(false);
  }

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-xl border bg-card",
        disabled && "opacity-60",
        className
      )}
      role="group"
      aria-label={ariaLabel}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-12 rounded-l-xl rounded-r-none active:bg-muted"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label={`${ariaLabel}: eins weniger`}
      >
        <MinusIcon className="size-5" />
      </Button>

      <div className="relative flex h-12 w-14 items-center justify-center border-x">
        {editing ? (
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            defaultValue={String(value)}
            aria-label={`${ariaLabel}: Wert eingeben`}
            onBlur={(e) => commit(e.currentTarget.value)}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              e.currentTarget.value = e.currentTarget.value.replace(/[^\d]/g, "");
            }}
            className="h-full w-full bg-transparent text-center text-lg font-semibold tabular-nums outline-none"
          />
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setEditing(true)}
            aria-label={`${ariaLabel}: aktuell ${value}, zum Eintippen antippen`}
            className={cn(
              "h-full w-full text-lg tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
              value > 0 ? "font-semibold" : "text-muted-foreground"
            )}
          >
            {value}
          </button>
        )}
        {status !== "idle" && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-1 right-1 size-2 rounded-full",
              status === "saving" && "text-muted-foreground",
              status === "saved" && "bg-success",
              status === "error" && "bg-destructive"
            )}
          >
            {status === "saving" && <Spinner className="size-2" />}
          </span>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-12 rounded-l-none rounded-r-xl text-primary active:bg-primary/10"
        onClick={() => onChange(value + 1)}
        disabled={disabled}
        aria-label={`${ariaLabel}: eins mehr`}
      >
        <PlusIcon className="size-5" strokeWidth={2.5} />
      </Button>
    </div>
  );
}
