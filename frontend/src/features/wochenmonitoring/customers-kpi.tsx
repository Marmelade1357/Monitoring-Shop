import { useState, type FormEvent } from "react";
import { PencilIcon, UsersIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { KpiCard } from "@/components/shared/kpi-card";
import { formatNumber } from "@/lib/format";
import { errorMessage } from "@/lib/api";

interface CustomersKpiProps {
  value: number | undefined;
  loading: boolean;
  editable: boolean;
  onSave: (count: number) => Promise<unknown>;
  saving?: boolean;
  className?: string;
}

/**
 * KPI „Kunden in KW". Für Admins direkt editierbar: Klick öffnet ein Popover mit
 * Zahlenfeld (statt Modal) - kurzer Weg, Kontext bleibt sichtbar.
 */
export function CustomersKpi({ value, loading, editable, onSave, saving, className }: CustomersKpiProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const card = (
    <KpiCard
      label="Kunden in dieser Woche"
      value={value === undefined ? "–" : formatNumber(value)}
      hint={editable ? "Kundenanzahl bearbeiten" : "Basis für die Kundenrate"}
      icon={editable ? <PencilIcon /> : <UsersIcon />}
      loading={loading}
      className={cn(
        editable && "h-full cursor-pointer transition-colors hover:border-primary/40 hover:bg-primary/5",
        className
      )}
    />
  );

  if (!editable) return card;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Math.max(0, Math.round(Number(draft)));
    if (saving || !draft.trim() || !Number.isSafeInteger(n)) return;
    setError("");
    try {
      if (n !== value) await onSave(n);
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err, "Nicht gespeichert. Bitte erneut versuchen."));
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        setOpen(next);
        if (next && !error) setDraft(String(value ?? 0));
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={loading || value === undefined}
          className="rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label="Kundenanzahl dieser Woche ändern"
        >
          {card}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64">
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="customers-input">Kunden in dieser Woche</Label>
            <Input
              id="customers-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={draft}
              disabled={saving}
              onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
              onFocus={(e) => e.currentTarget.select()}
              autoComplete="off"
              className="text-lg tabular-nums"
            />
            <p className="text-xs text-muted-foreground">Gilt für alle Kundenraten dieser Kalenderwoche.</p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Abbrechen
            </Button>
            <Button type="submit" size="sm" disabled={saving || !draft.trim()}>
              {saving ? "Speichert…" : "Speichern"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
