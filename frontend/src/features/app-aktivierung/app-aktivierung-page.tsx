import { useState, type KeyboardEvent } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { formatCrPercent, formatSqliteDateTime } from "@/lib/format";
import { useAppAktivierungQuarter, useSetAppAktivierungQuarter } from "./use-app-aktivierung";

/** Ganzzahliges Eingabefeld (Komma/Punkt werden ignoriert) - identisches Muster wie
 * anderswo im Projekt (z. B. CustomersKpi): nur Ziffern zulassen, leer bleibt leer. */
function numericOnly(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export default function AppAktivierungPage() {
  const query = useAppAktivierungQuarter();
  const setQuarter = useSetAppAktivierungQuarter();

  // `null` = noch kein eigener Entwurf - zeigt den geladenen Wert. Nach erfolgreichem
  // Speichern wird der Entwurf zurückgesetzt, der frisch geladene Serverwert übernimmt.
  const [activationsDraft, setActivationsDraft] = useState<string | null>(null);
  const [customersDraft, setCustomersDraft] = useState<string | null>(null);

  const activationsValue = activationsDraft ?? (query.data ? String(query.data.activations) : "");
  const customersValue = customersDraft ?? (query.data ? String(query.data.customers) : "");
  const activationsNum = Number(activationsValue || 0);
  const customersNum = Number(customersValue || 0);
  const dirty =
    !!query.data &&
    (activationsNum !== query.data.activations || customersNum !== query.data.customers) &&
    activationsValue.trim() !== "" &&
    customersValue.trim() !== "";

  // Live-Vorschau, bevor gespeichert wird - Division durch 1,5 nimmt Begleitpersonen (z.
  // B. Kleinkinder) aus der Kundenfrequenz heraus (siehe Telekom-Glossar, PVG Power-BI-Portal).
  const previewCr = customersNum > 0 ? Math.round((activationsNum / (customersNum / 1.5)) * 100 * 100) / 100 : null;

  // Automatisches Speichern beim Verlassen eines Feldes (kein eigener "Speichern"-Button
  // mehr nötig) - gleiches Prinzip wie NumberCell anderswo im Projekt: committen bei Blur.
  function save() {
    if (!query.data || !dirty || setQuarter.isPending) return;
    setQuarter.mutate(
      { year: query.data.year, quarter: query.data.quarter, activations: activationsNum, customers: customersNum },
      { onSuccess: () => { setActivationsDraft(null); setCustomersDraft(null); } }
    );
  }

  function onEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  }

  return (
    <div className="page-stack max-w-2xl">
      <PageHeader
        description="App-Aktivierungen und Kunden des Quartals eintragen - die CR wird daraus automatisch berechnet und beim Verlassen des Feldes gespeichert. Gilt fürs gesamte Kalenderquartal, nicht pro Woche."
      />

      {query.isPending && <Skeleton className="h-64 w-full rounded-xl" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}

      {query.data && (
        <Card>
          <CardHeader>
            <CardTitle>Q{query.data.quarter} {query.data.year}</CardTitle>
            <CardDescription>
              CR = App-Aktivierungen / (Kunden des Quartals / 1,5) × 100. Die Division durch 1,5 nimmt
              Begleitpersonen (z. B. Kleinkinder) aus der Kundenfrequenz heraus.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="aa-activations">App-Aktivierungen</Label>
                <Input
                  id="aa-activations"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={activationsValue}
                  disabled={setQuarter.isPending}
                  onChange={(e) => setActivationsDraft(numericOnly(e.target.value))}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={save}
                  onKeyDown={onEnter}
                  className="text-lg tabular-nums"
                />
                <p className="text-xs text-muted-foreground">Bisher im Quartal, kumuliert.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="aa-customers">Kunden des Quartals</Label>
                <Input
                  id="aa-customers"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={customersValue}
                  disabled={setQuarter.isPending}
                  onChange={(e) => setCustomersDraft(numericOnly(e.target.value))}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={save}
                  onKeyDown={onEnter}
                  className="text-lg tabular-nums"
                />
                <p className="text-xs text-muted-foreground">Kundenfrequenz (KDF) fürs ganze Quartal.</p>
              </div>
            </div>

            <div className="rounded-xl border bg-muted/30 px-5 py-4">
              <span className="text-xs font-medium text-muted-foreground">App-Aktivierung CR</span>
              <div className="mt-1 text-4xl font-semibold tabular-nums tracking-tight">
                {formatCrPercent(previewCr)}
              </div>
            </div>

            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {setQuarter.isPending && <Spinner data-icon="inline-start" />}
              {setQuarter.isPending
                ? "Speichert…"
                : query.data.updatedAt
                  ? `Zuletzt gespeichert: ${formatSqliteDateTime(query.data.updatedAt)}`
                  : "Noch nichts gespeichert."}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
