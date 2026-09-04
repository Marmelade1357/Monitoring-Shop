import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { cn } from "cn";
import { Spinner } from "@/components/ui/spinner";

export type CellStatus = "idle" | "saving" | "saved" | "error";

interface NumberCellProps {
  value: number;
  onCommit: (next: number) => void;
  /** Sprechendes Label, z. B. "Magenta Eins, Dienstag 02.09." */
  ariaLabel: string;
  disabled?: boolean;
  status?: CellStatus;
  /** Enter wechselt in die nächste Zeile; die Tabelle entscheidet, wohin. */
  onNavigate?: (direction: "up" | "down") => void;
  size?: "sm" | "md";
  className?: string;
  min?: number;
  /** Hebt den Wert hervor, wenn > 0 (Standard) - für Referenzzellen ausschaltbar. */
  emphasizeNonZero?: boolean;
}

function parse(raw: string, min: number): number {
  const n = Math.round(Number(raw.replace(",", ".")));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, n);
}

function display(n: number): string {
  return n === 0 ? "" : String(n);
}

/**
 * Zahlen-Eingabezelle für die Wochen-Grids.
 * - Textfeld mit Ziffernblock (inputMode numeric), kein Spinner
 * - Während der Eingabe darf das Feld leer sein; 0 wird als "–" (Platzhalter) gezeigt
 * - Commit bei Blur/Enter, ↑/↓ = ±1 sofort, Esc verwirft
 * - Speicherstatus als kleiner Indikator in der Ecke (Spinner → Häkchen → weg / rot bei Fehler)
 *
 * Das Feld ist bewusst "uncontrolled": React setzt den DOM-Wert nur, wenn sich `value`
 * von außen ändert und gerade nicht editiert wird (z. B. Rollback nach Fehler).
 */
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
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editingRef.current && inputRef.current) inputRef.current.value = display(value);
  }, [value]);

  function setEditingState(next: boolean) {
    editingRef.current = next;
    setEditing(next);
  }

  function commit(raw: string) {
    const next = parse(raw, min);
    if (inputRef.current) inputRef.current.value = display(next);
    setEditingState(false);
    if (next !== value) onCommit(next);
  }

  function step(delta: number) {
    const el = inputRef.current;
    if (!el) return;
    const base = editingRef.current ? parse(el.value, min) : value;
    const next = Math.max(min, base + delta);
    el.value = String(next);
    if (next !== value) onCommit(next);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        step(1);
        break;
      case "ArrowDown":
        e.preventDefault();
        step(-1);
        break;
      case "Enter":
        e.preventDefault();
        commit(e.currentTarget.value);
        onNavigate?.("down");
        break;
      case "Escape":
        e.preventDefault();
        e.currentTarget.value = display(value);
        setEditingState(false);
        e.currentTarget.blur();
        break;
      default:
        break;
    }
  }

  return (
    <div className={cn("relative inline-flex", className)}>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={status === "error" || undefined}
        disabled={disabled}
        defaultValue={display(value)}
        placeholder="–"
        onFocus={(e) => {
          setEditingState(true);
          e.currentTarget.select();
        }}
        onChange={(e) => {
          e.currentTarget.value = e.currentTarget.value.replace(/[^\d]/g, "");
        }}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={onKeyDown}
        className={cn(
          "peer w-full rounded-md border border-transparent bg-transparent text-center tabular-nums outline-none transition-colors",
          "placeholder:text-muted-foreground/50",
          "hover:not-disabled:bg-muted/70",
          "focus-visible:border-ring focus-visible:bg-background focus-visible:ring-3 focus-visible:ring-ring/40",
          "disabled:cursor-not-allowed disabled:text-muted-foreground/60 disabled:placeholder:text-muted-foreground/30",
          size === "sm" ? "h-8 min-w-12 text-[13px]" : "h-9 min-w-14 text-sm",
          emphasizeNonZero && value > 0 && !editing && "font-semibold",
          status === "error" && "border-destructive/60 bg-destructive/5"
        )}
      />
      <StatusDot status={status} />
    </div>
  );
}

function StatusDot({ status }: { status: CellStatus }) {
  if (status === "idle") return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-0.5 right-0.5 flex size-3 items-center justify-center rounded-full",
        status === "saving" && "text-muted-foreground",
        status === "saved" && "bg-success text-success-foreground animate-in fade-in zoom-in-50 duration-200",
        status === "error" && "bg-destructive text-white"
      )}
    >
      {status === "saving" && <Spinner className="size-2.5" />}
      {status === "saved" && <CheckIcon className="size-2" strokeWidth={3} />}
      {status === "error" && <CircleAlertIcon className="size-2.5" />}
    </span>
  );
}
