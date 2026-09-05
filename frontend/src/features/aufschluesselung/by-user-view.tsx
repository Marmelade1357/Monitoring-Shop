import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ComputedHint } from "@/components/shared/computed-hint";
import type { CellStatus } from "@/components/shared/number-cell";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatNumber } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";
import type { WeekBreakdown } from "@/types/api";
import { EntryGrid, type GridGroup } from "./entry-grid";
import { breakdownCellKey } from "./use-breakdown";
import { directDays, directTotal } from "@/lib/direct-quantities";

interface ByUserViewProps {
  editing: boolean;
  data: WeekBreakdown;
  days: WeekDay[];
  selectedUserId: number | null;
  onSelectUser: (id: number) => void;
  statusOf: (key: string) => CellStatus;
  onCommit: (userId: number, productId: number, dayIndex: number, quantity: number) => void;
}

/** Sicht „Nach Mitarbeiter": ein Mitarbeiter, alle Produkte × Tage - wie seine eigene Wochenansicht. */
export function ByUserView({
  data,
  days,
  selectedUserId,
  onSelectUser,
  statusOf,
  onCommit,
  editing,
}: ByUserViewProps) {
  // Wochensumme je Mitarbeiter (ohne berechnete Produkte, sonst doppelt gezählt).
  const totals = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of data.items) {
      for (const u of item.byUser)
        map.set(u.userId, (map.get(u.userId) ?? 0) + directTotal({ ...u, isComputed: item.isComputed }));
    }
    return map;
  }, [data.items]);

  const users = useMemo(
    () => [...data.users].sort((a, b) => a.display_name.localeCompare(b.display_name, "de")),
    [data.users]
  );

  // Stabile alphabetische Vorauswahl, unabhängig von Absatzänderungen.
  const effectiveId = useMemo(() => {
    if (selectedUserId !== null && users.some((u) => u.id === selectedUserId)) return selectedUserId;
    return users[0]?.id ?? null;
  }, [selectedUserId, users]);

  const selected = users.find((u) => u.id === effectiveId);

  const groups = useMemo<GridGroup[]>(() => {
    if (effectiveId === null) return [];
    const result: GridGroup[] = [];
    const byName = new Map<string, GridGroup>();
    for (const item of data.items) {
      const u = item.byUser.find((x) => x.userId === effectiveId);
      if (!u) continue;
      let g = byName.get(item.groupName);
      if (!g) {
        g = { name: item.groupName, rows: [] };
        byName.set(item.groupName, g);
        result.push(g);
      }
      g.rows.push({
        id: item.productId,
        label: item.name,
        labelExtra: item.isComputed ? <ComputedHint /> : undefined,
        dayQuantities: u.dayQuantities,
        totalDayQuantities: directDays({ ...u, isComputed: item.isComputed }),
        total: u.total,
        cellKey: (d) => breakdownCellKey(effectiveId, item.productId, d),
        ariaContext: `${item.name}, ${u.displayName}`,
        excludeFromTotals: item.isComputed,
      });
    }
    return result;
  }, [data.items, effectiveId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="bd-user" className="text-xs text-muted-foreground">
            Mitarbeiter
          </Label>
          <Select
            value={effectiveId === null ? undefined : String(effectiveId)}
            onValueChange={(v) => onSelectUser(Number(v))}
          >
            <SelectTrigger id="bd-user" className="w-64">
              <SelectValue placeholder="Mitarbeiter wählen" />
            </SelectTrigger>
            <SelectContent>
              {users.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  <span className="flex items-center gap-2">
                    <UserAvatar name={u.display_name} size="sm" />
                    <span>{u.display_name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatNumber(totals.get(u.id) ?? 0)}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selected && (
          <p className="pb-2 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">
              {formatNumber(totals.get(selected.id) ?? 0)}
            </span>{" "}
            Abschlüsse in dieser Woche · @{selected.username}
          </p>
        )}
      </div>

      {groups.length > 0 && (
        <EntryGrid
          editing={editing}
          days={days}
          groups={groups}
          rowHeader="Produkt"
          footerLabel="Summe je Tag"
          statusOf={statusOf}
          onCommit={(productId, dayIndex, qty) => {
            if (effectiveId !== null) onCommit(effectiveId, productId, dayIndex, qty);
          }}
          scrollable
        />
      )}
    </div>
  );
}
