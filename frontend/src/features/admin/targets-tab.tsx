import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InfoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ComputedHint } from "@/components/shared/computed-hint";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useAuth } from "@/hooks/use-auth";
import { getToken } from "@/lib/api";
import { formatCrPercent, formatCustomerRate, formatNumber } from "@/lib/format";
import type { AdminTargetRow } from "@/types/api";
import { useAdminTargets, useSetTarget } from "./use-admin";

interface Group {
  name: string;
  rows: AdminTargetRow[];
  targetSum: number;
}

type Draft = { targetQty: string; customerRateGoal: string };
type Drafts = Record<string, Draft>;
const isDrafts = (raw: unknown): raw is Drafts =>
  !!raw &&
  typeof raw === "object" &&
  !Array.isArray(raw) &&
  Object.values(raw).every(
    (value: unknown) =>
      !!value &&
      typeof value === "object" &&
      "targetQty" in value &&
      typeof value.targetQty === "string" &&
      "customerRateGoal" in value &&
      typeof value.customerRateGoal === "string"
  );
const valid = (value: string, integer = false) =>
  value.trim() !== "" &&
  Number.isFinite(Number(value)) &&
  Number(value) >= 0 &&
  (!integer || Number.isSafeInteger(Number(value)));

export default function TargetsTab() {
  const { user } = useAuth();
  return user?.role === "admin" ? <TargetsEditor key={user.id} userId={user.id} /> : null;
}

function TargetsEditor({ userId }: { userId: number }) {
  const targets = useAdminTargets();
  const setTarget = useSetTarget();
  const [drafts, setDrafts] = useLocalStorage<Drafts>(
    `monitoring-shop-target-drafts:${userId}`,
    {},
    isDrafts
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changed = (targets.data ?? []).filter((row) => {
    const draft = drafts[row.productId];
    return (
      draft &&
      (draft.targetQty !== String(row.targetQty) || draft.customerRateGoal !== String(row.customerRateGoal))
    );
  });
  const invalid = changed.some(
    (row) => !valid(drafts[row.productId].targetQty, true) || !valid(drafts[row.productId].customerRateGoal)
  );

  const groups = useMemo(() => {
    const result: Group[] = [];
    const byName = new Map<string, Group>();
    for (const row of targets.data ?? []) {
      let g = byName.get(row.groupName);
      if (!g) {
        g = { name: row.groupName, rows: [], targetSum: 0 };
        byName.set(row.groupName, g);
        result.push(g);
      }
      g.rows.push(row);
      g.targetSum += row.targetQty;
    }
    return result;
  }, [targets.data]);

  function edit(row: AdminTargetRow, field: keyof Draft, value: string) {
    setDrafts((previous) => ({
      ...previous,
      [row.productId]: {
        ...(previous[row.productId] ?? {
          targetQty: String(row.targetQty),
          customerRateGoal: String(row.customerRateGoal),
        }),
        [field]: value,
      },
    }));
  }

  async function save() {
    if (saving || invalid || !changed.length) return;
    setSaving(true);
    setError("");
    let completed = 0;
    const originalToken = getToken();
    for (const row of changed) {
      if (getToken() !== originalToken) break;
      const draft = drafts[row.productId];
      try {
        await setTarget.mutateAsync({
          productId: row.productId,
          targetQty: Number(draft.targetQty),
          customerRateGoal: Number(draft.customerRateGoal),
        });
        setDrafts((previous) => {
          const next = { ...previous };
          delete next[row.productId];
          return next;
        });
        completed++;
      } catch {
        setError(
          `${completed} von ${changed.length} Produkten gespeichert. Übrige Entwürfe bleiben erhalten. Bitte erneut speichern.`
        );
        break;
      }
    }
    setSaving(false);
    if (completed === changed.length)
      toast.success("Globale Ziele gespeichert", {
        description: "Die Werte gelten jetzt für alle Kalenderwochen.",
      });
  }

  if (targets.isPending) return <TableSkeleton rows={10} cols={3} />;
  if (targets.isError && !targets.data)
    return <ErrorState error={targets.error} onRetry={() => void targets.refetch()} />;
  if (groups.length === 0)
    return (
      <EmptyState
        title="Keine aktiven Produkte"
        description="Lege unter „Produkte & Kategorien“ zuerst Produkte an."
      />
    );

  return (
    <div className="page-stack">
      {targets.isError && <ErrorState error={targets.error} onRetry={() => void targets.refetch()} />}
      <div>
        <h2 className="text-lg font-semibold">Globale Wochenziele</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Zielwerte für das gesamte Team. Änderungen erst prüfen, dann gemeinsam speichern.
        </p>
      </div>
      <Alert>
        <InfoIcon className="text-info" />
        <AlertTitle>Nach dem Speichern gültig für alle Kalenderwochen</AlertTitle>
        <AlertDescription>
          Ein Wochenziel ist kein Verlauf je Woche, sondern ein fester Wert je Produkt - vergangene und
          künftige Wochen werden gleich bewertet. Änderungen werden erst mit „Global speichern“ übernommen.
        </AlertDescription>
      </Alert>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[600px] border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Wochenziele und Kundenraten-Soll je Produkt</caption>
          <thead>
            <tr className="[&>th]:border-b [&>th]:bg-card [&>th]:px-3 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
              <th scope="col" className="text-left !pl-4">
                Produkt
              </th>
              <th scope="col" className="w-36 text-center">
                <Tooltip>
                  <TooltipTrigger className="cursor-help underline decoration-dotted underline-offset-4">
                    Ziel / Woche
                  </TooltipTrigger>
                  <TooltipContent>Team-Ziel an Abschlüssen pro Kalenderwoche. 0 = kein Ziel.</TooltipContent>
                </Tooltip>
              </th>
              <th scope="col" className="w-44 text-center">
                <Tooltip>
                  <TooltipTrigger className="cursor-help underline decoration-dotted underline-offset-4">
                    Kundenrate-Soll
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    Ein Abschluss je wie vielen Kunden im Shop? Beispiel 50 = „1 : 50“ (≈ 3 % Kundenrate).
                    0 = kein Soll.
                  </TooltipContent>
                </Tooltip>
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <GroupRows key={group.name} group={group}>
                {group.rows.map((row) => (
                  <tr
                    key={row.productId}
                    className="transition-colors hover:bg-muted/30 [&>td]:border-b [&>td]:px-3 [&>td]:py-1"
                  >
                    <th scope="row" className="!pl-4 text-left text-sm font-medium">
                      <span className="flex items-center gap-1.5">
                        <span>{row.name}</span>
                        {changed.some((item) => item.productId === row.productId) && (
                          <span className="text-xs font-normal text-primary">Entwurf</span>
                        )}
                        {row.isComputed && <ComputedHint />}
                      </span>
                    </th>
                    <td className="text-center">
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        disabled={saving}
                        value={drafts[row.productId]?.targetQty ?? row.targetQty}
                        aria-label={`${row.name}, Wochenziel`}
                        aria-invalid={!valid(drafts[row.productId]?.targetQty ?? String(row.targetQty), true)}
                        onChange={(event) => edit(row, "targetQty", event.target.value)}
                        className="my-2 h-11 w-28 text-right tabular-nums"
                      />
                    </td>
                    <td className="text-center">
                      <span className="inline-flex items-center gap-2">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          disabled={saving}
                          value={drafts[row.productId]?.customerRateGoal ?? row.customerRateGoal}
                          aria-label={`${row.name}, Kunden je Abschluss`}
                          aria-invalid={
                            !valid(drafts[row.productId]?.customerRateGoal ?? String(row.customerRateGoal))
                          }
                          onChange={(event) => edit(row, "customerRateGoal", event.target.value)}
                          className="my-2 h-11 w-24 text-right tabular-nums"
                        />
                        <span className="w-24 text-left text-xs text-muted-foreground tabular-nums">
                          {(() => {
                            const n = Number(drafts[row.productId]?.customerRateGoal ?? row.customerRateGoal);
                            if (!(n > 0)) return "Kein Soll";
                            // Gleiche Umrechnung wie im Backend (weekLogic.js computeProductWeek):
                            // bei genau N Kunden und 1 Abschluss waere die CR 150 / N Prozent.
                            const pct = Math.round((150 / n) * 100) / 100;
                            return (
                              <>
                                {formatCustomerRate(n)}{" "}
                                <span className="opacity-70">(≈ {formatCrPercent(pct)})</span>
                              </>
                            );
                          })()}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </GroupRows>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 shadow-sm md:bottom-4">
        <div className="mr-auto text-sm" role="status">
          <p className="font-medium">
            {saving
              ? "Ziele werden gespeichert …"
              : changed.length
                ? `${changed.length} Produkte geändert · noch nicht gespeichert`
                : "Keine ungespeicherten Änderungen"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Entwürfe bleiben in diesem Browser erhalten. Globale Wirkung erst nach dem Speichern.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={!Object.keys(drafts).length || saving}
          onClick={() => {
            setDrafts({});
            setError("");
          }}
        >
          Verwerfen
        </Button>
        <Button disabled={!changed.length || invalid || saving} onClick={() => void save()}>
          Global speichern
        </Button>
        {invalid && (
          <p className="w-full text-sm text-destructive" role="alert">
            Bitte gültige Zahlen ab 0 eingeben; Wochenziele müssen ganze Zahlen sein.
          </p>
        )}
        {error && (
          <p className="w-full text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function GroupRows({ group, children }: { group: Group; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td
          colSpan={3}
          className="border-y px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          <span className="flex items-center justify-between">
            <span>
              {group.name}
              <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
                {group.rows.length}
              </span>
            </span>
            <span className="font-normal normal-case tabular-nums">
              {formatNumber(group.rows.length)} Produkte
            </span>
          </span>
        </td>
      </tr>
      {children}
    </>
  );
}
