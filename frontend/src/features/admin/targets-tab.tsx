import { useCallback, useMemo } from "react";
import { InfoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ComputedHint } from "@/components/shared/computed-hint";
import { NumberCell } from "@/components/shared/number-cell";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { useCellStatus } from "@/hooks/use-cell-status";
import { formatCustomerRate, formatNumber } from "@/lib/format";
import type { AdminTargetRow } from "@/types/api";
import { useAdminTargets, useSetTarget } from "./use-admin";

interface Group {
  name: string;
  rows: AdminTargetRow[];
  targetSum: number;
}

export default function TargetsTab() {
  const targets = useAdminTargets();
  const setTarget = useSetTarget();
  const { statusOf, track } = useCellStatus();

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

  const commit = useCallback(
    (row: AdminTargetRow, patch: Partial<Pick<AdminTargetRow, "targetQty" | "customerRateGoal">>, field: string) => {
      const p = setTarget.mutateAsync({
        productId: row.productId,
        targetQty: patch.targetQty ?? row.targetQty,
        customerRateGoal: patch.customerRateGoal ?? row.customerRateGoal,
      });
      track(`${row.productId}:${field}`, p);
      p.catch(() => {});
    },
    [setTarget, track]
  );

  if (targets.isPending) return <TableSkeleton rows={10} cols={3} />;
  if (targets.isError) return <ErrorState error={targets.error} onRetry={() => void targets.refetch()} />;
  if (groups.length === 0)
    return <EmptyState title="Keine aktiven Produkte" description="Lege unter „Produkte & Kategorien“ zuerst Produkte an." />;

  return (
    <div className="space-y-4">
      <Alert>
        <InfoIcon className="text-info" />
        <AlertTitle>Änderungen gelten sofort für alle Kalenderwochen</AlertTitle>
        <AlertDescription>
          Ein Wochenziel ist kein Verlauf je Woche, sondern ein fester Wert je Produkt - vergangene und künftige Wochen
          werden gleich bewertet. Werte speichern beim Verlassen des Feldes.
        </AlertDescription>
      </Alert>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <table className="w-full border-separate border-spacing-0 text-sm">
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
                    Ein Abschluss je wie vielen Kunden im Shop? Beispiel 50 = „1 : 50“. 0 = kein Soll.
                  </TooltipContent>
                </Tooltip>
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <GroupRows key={group.name} group={group}>
                {group.rows.map((row) => (
                  <tr key={row.productId} className="transition-colors hover:bg-muted/30 [&>td]:border-b [&>td]:px-3 [&>td]:py-1">
                    <th scope="row" className="!pl-4 text-left text-sm font-medium">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate">{row.name}</span>
                        {row.isComputed && <ComputedHint />}
                      </span>
                    </th>
                    <td className="text-center">
                      <NumberCell
                        value={row.targetQty}
                        status={statusOf(`${row.productId}:target`)}
                        ariaLabel={`${row.name}, Wochenziel`}
                        onCommit={(next) => commit(row, { targetQty: next }, "target")}
                        className="w-28"
                      />
                    </td>
                    <td className="text-center">
                      <span className="inline-flex items-center gap-2">
                        <NumberCell
                          value={row.customerRateGoal}
                          status={statusOf(`${row.productId}:rate`)}
                          ariaLabel={`${row.name}, Kundenrate-Soll (Kunden je Abschluss)`}
                          onCommit={(next) => commit(row, { customerRateGoal: next }, "rate")}
                          className="w-24"
                        />
                        <span className="w-14 text-left text-xs text-muted-foreground tabular-nums">
                          {row.customerRateGoal > 0 ? formatCustomerRate(row.customerRateGoal) : ""}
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
    </div>
  );
}

function GroupRows({ group, children }: { group: Group; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={3} className="border-y px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <span className="flex items-center justify-between">
            <span>
              {group.name}
              <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">{group.rows.length}</span>
            </span>
            <span className="font-normal normal-case tabular-nums">
              Ziele gesamt <span className="font-semibold text-foreground">{formatNumber(group.targetSum)}</span>
            </span>
          </span>
        </td>
      </tr>
      {children}
    </>
  );
}
