import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { currentIsoWeek, shiftIsoWeek, todayIso } from "@/lib/iso-week";
import type { HistoryResponse, TodayChangedEntry, WeekSummary, WeekSummaryItem } from "@/types/api";

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function formatRange(dates: string[]) {
  if (dates.length === 0) return "";
  const fmt = (iso: string) =>
    new Date(iso + "T00:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit" });
  return `${fmt(dates[0])} – ${fmt(dates[dates.length - 1])}`;
}

type Row = { kind: "group"; groupName: string } | { kind: "item"; item: HistoryResponse["items"][number] };

// "bis Ziel" statt einer statischen Zielzahl: zeigt, wie viel dem TEAM (nicht nur einem
// selbst) noch bis zum Wochenziel fehlt - zählt mit jedem Eintrag runter. Ohne gesetztes
// Ziel (0) gibt es nichts zum Runterzählen, dann nur ein neutraler Strich. Ist das Ziel
// erreicht oder überschritten, wird das runterzählende "noch X" sinnlos (bzw. negativ) -
// stattdessen ein klar positives "erreicht"-Signal statt einer 0 oder Minuszahl.
function TargetCell({ item }: { item: WeekSummaryItem | undefined }) {
  if (!item || item.targetQty <= 0) return <span className="muted">–</span>;
  if (item.remainingToTarget <= 0) return <span className="target-reached">✓ erreicht</span>;
  return <span className="muted">{item.remainingToTarget}</span>;
}

// Team-Gesamtsumme des Produkts diese Woche (alle Mitarbeiter zusammen) - für die
// "Woche"-Spalte. Solange die Wochenübersicht noch lädt oder das Produkt dort (noch) nicht
// auftaucht, ein neutraler Strich statt einer irreführenden 0.
function TeamWeekCell({ item }: { item: WeekSummaryItem | undefined }) {
  if (!item) return <span className="muted">–</span>;
  return <>{item.sumQty}</>;
}

// "Aktuelle Absätze": die eigene Eingabe für die ganze Kalenderwoche auf einen Blick, wie
// in der Excel-Vorlage - jede Zelle (Mo-Sa) ist direkt antippbar und speichert automatisch
// (kein Dialog, kein Umweg - einfach die Zahl eintippen). Zukünftige Tage sind gesperrt,
// man kann nichts im Voraus eintragen. Rechts davon drei Referenzspalten (nicht editierbar,
// aus der Wochenübersicht): "Woche" = Team-Gesamtsumme des Produkts diese Woche, "meine
// Absätze" = nur der eigene Anteil daran, "bis Ziel" = was dem Team bis zum Wochenziel fehlt.
export default function MyWeek() {
  const [week, setWeek] = useState(currentIsoWeek());
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [team, setTeam] = useState<WeekSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  function reload() {
    setLoading(true);
    Promise.all([
      api.get<HistoryResponse>(`/entries/history?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
      api.get<WeekSummary>(`/week/summary?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
    ])
      .then(([h, t]) => {
        setHistory(h);
        setTeam(t);
      })
      .finally(() => setLoading(false));
  }

  useEffect(reload, [week]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1600);
  }

  // Statt einzelner Maps eine pro Produkt-ID indizierte Kopie der ganzen Team-Zeile - so
  // stehen targetQty/sumQty/remainingToTarget an einer Stelle zur Verfügung (für die
  // "bis Ziel"-Spalte).
  const teamByProductId = useMemo(() => {
    const map = new Map<number, WeekSummaryItem>();
    if (team) for (const item of team.items) map.set(item.productId, item);
    return map;
  }, [team]);

  const rows = useMemo<Row[]>(() => {
    if (!history) return [];
    const out: Row[] = [];
    const seen = new Set<string>();
    for (const item of history.items) {
      if (!seen.has(item.groupName)) {
        seen.add(item.groupName);
        out.push({ kind: "group", groupName: item.groupName });
      }
      out.push({ kind: "item", item });
    }
    return out;
  }, [history]);

  function applyLocal(productId: number, dayIndex: number, quantity: number) {
    setHistory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.productId !== productId) return item;
          const dayQuantities = item.dayQuantities.slice();
          dayQuantities[dayIndex] = quantity;
          return { ...item, dayQuantities, total: dayQuantities.reduce((a, b) => a + b, 0) };
        }),
      };
    });
  }

  function applyChanged(dayIndex: number, changed: TodayChangedEntry[]) {
    setHistory((prev) => {
      if (!prev) return prev;
      const byId = new Map(changed.map((c) => [c.productId, c.quantity]));
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (!byId.has(item.productId)) return item;
          const dayQuantities = item.dayQuantities.slice();
          dayQuantities[dayIndex] = byId.get(item.productId)!;
          return { ...item, dayQuantities, total: dayQuantities.reduce((a, b) => a + b, 0) };
        }),
      };
    });
  }

  function onCellChange(productId: number, dayIndex: number, value: string) {
    if (!history) return;
    const quantity = Math.max(0, Math.round(Number(value) || 0));
    applyLocal(productId, dayIndex, quantity);
    const date = history.dates[dayIndex];
    const key = `${productId}:${dayIndex}`;
    clearTimeout(debounceTimers.current[key]);
    debounceTimers.current[key] = setTimeout(async () => {
      try {
        const res = await api.put<{ date: string; changed: TodayChangedEntry[] }>("/entries", {
          productId,
          date,
          quantity,
        });
        applyChanged(dayIndex, res.changed);
        // Teamsumme im Hintergrund nachziehen (nicht blockierend) - nur die Referenzspalte.
        api
          .get<WeekSummary>(`/week/summary?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`)
          .then(setTeam)
          .catch(() => {});
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Konnte nicht gespeichert werden.");
        reload();
      }
    }, 400);
  }

  const maxDate = todayIso();
  const isCurrent =
    team &&
    (() => {
      const now = currentIsoWeek();
      return team.isoYear === now.isoYear && team.isoWeek === now.isoWeek;
    })();

  return (
    <div className="page">
      <div className="week-nav">
        <button onClick={() => setWeek((w) => shiftIsoWeek(w.isoYear, w.isoWeek, -1))}>‹</button>
        <div>
          <div className="label">
            KW {week.isoWeek} · {week.isoYear}
          </div>
          {history && <div className="muted">{formatRange(history.dates)}</div>}
        </div>
        <button onClick={() => setWeek((w) => shiftIsoWeek(w.isoYear, w.isoWeek, 1))} disabled={!!isCurrent}>
          ›
        </button>
      </div>

      {loading && <div className="muted">Lädt…</div>}

      {!loading && history && (
        <div className="table-scroll">
          <table className="week-table">
            <thead>
              <tr>
                <th className="col-name">Produkt</th>
                {DAY_LABELS.map((d, i) => (
                  <th key={d} className={history.dates[i] === maxDate ? "today-col" : undefined}>
                    {d}
                    <div className="th-date">{history.dates[i].slice(5).replace("-", ".")}</div>
                  </th>
                ))}
                <th>Woche</th>
                <th>meine Absätze</th>
                <th>bis Ziel</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.kind === "group" ? (
                  <tr className="group-row" key={`g-${row.groupName}`}>
                    <td colSpan={DAY_LABELS.length + 4}>{row.groupName}</td>
                  </tr>
                ) : (
                  <tr key={row.item.productId}>
                    <td className="col-name">
                      {row.item.name}
                      {row.item.isComputed && (
                        <span className="muted"> · inkl. Erstkarte + Zweitkarte PK</span>
                      )}
                    </td>
                    {row.item.dayQuantities.map((q, i) => {
                      const date = history.dates[i];
                      const editable = date <= maxDate;
                      return (
                        <td key={i} className={date === maxDate ? "today-col" : undefined}>
                          <input
                            type="number"
                            inputMode="numeric"
                            className="cell-input"
                            value={q}
                            disabled={!editable}
                            onChange={(e) => onCellChange(row.item.productId, i, e.target.value)}
                          />
                        </td>
                      );
                    })}
                    <td className="col-total">
                      <TeamWeekCell item={teamByProductId.get(row.item.productId)} />
                    </td>
                    <td className="col-total">{row.item.total}</td>
                    <td className="col-total">
                      <TargetCell item={teamByProductId.get(row.item.productId)} />
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
