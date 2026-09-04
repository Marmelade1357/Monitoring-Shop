import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { currentIsoWeek, shiftIsoWeek, todayIso } from "@/lib/iso-week";
import type { WeekBreakdown } from "@/types/api";

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function WeekPicker({
  week,
  onChange,
}: {
  week: { isoYear: number; isoWeek: number };
  onChange: (w: { isoYear: number; isoWeek: number }) => void;
}) {
  return (
    <div className="week-nav">
      <button onClick={() => onChange(shiftIsoWeek(week.isoYear, week.isoWeek, -1))}>‹</button>
      <div className="label">
        KW {week.isoWeek} · {week.isoYear}
      </div>
      <button onClick={() => onChange(shiftIsoWeek(week.isoYear, week.isoWeek, 1))}>›</button>
    </div>
  );
}

// Aufschlüsselung je Mitarbeiter (nur für Admin) - wer hat wie viel eingetragen.
// Jede Tageszelle ist direkt editierbar (kein Dialog) - z.B. wenn ein Vertrag storniert
// wurde und der Absatz wieder abgezogen werden muss. Wirkt sich automatisch auf Postpaid
// aus, falls Erstkarte/Zweitkarte PK korrigiert werden.
export default function Breakdown() {
  const [week, setWeek] = useState(currentIsoWeek());
  const [data, setData] = useState<WeekBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const today = todayIso();

  function reload() {
    setLoading(true);
    api
      .get<WeekBreakdown>(`/admin/week/breakdown?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`)
      .then(setData)
      .finally(() => setLoading(false));
  }

  useEffect(reload, [week]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }

  function applyLocal(userId: number, productId: number, dayIndex: number, quantity: number) {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.productId !== productId) return item;
          return {
            ...item,
            byUser: item.byUser.map((u) => {
              if (u.userId !== userId) return u;
              const dayQuantities = u.dayQuantities.slice();
              dayQuantities[dayIndex] = quantity;
              return { ...u, dayQuantities, total: dayQuantities.reduce((a, b) => a + b, 0) };
            }),
          };
        }),
      };
    });
  }

  function applyChanged(
    userId: number,
    dayIndex: number,
    changed: { productId: number; quantity: number }[]
  ) {
    setData((prev) => {
      if (!prev) return prev;
      const byProductId = new Map(changed.map((c) => [c.productId, c.quantity]));
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (!byProductId.has(item.productId)) return item;
          return {
            ...item,
            byUser: item.byUser.map((u) => {
              if (u.userId !== userId) return u;
              const dayQuantities = u.dayQuantities.slice();
              dayQuantities[dayIndex] = byProductId.get(item.productId)!;
              return { ...u, dayQuantities, total: dayQuantities.reduce((a, b) => a + b, 0) };
            }),
          };
        }),
      };
    });
  }

  function onCellChange(userId: number, productId: number, dayIndex: number, value: string) {
    if (!data) return;
    const quantity = Math.max(0, Math.round(Number(value) || 0));
    applyLocal(userId, productId, dayIndex, quantity);
    const date = data.dates[dayIndex];
    const key = `${userId}:${productId}:${dayIndex}`;
    clearTimeout(debounceTimers.current[key]);
    debounceTimers.current[key] = setTimeout(async () => {
      try {
        const res = await api.put<{ date: string; changed: { productId: number; quantity: number }[] }>(
          "/admin/entries",
          { userId, productId, date, quantity }
        );
        applyChanged(userId, dayIndex, res.changed);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Fehler beim Speichern.");
        reload();
      }
    }, 500);
  }

  return (
    <div className="page">
      <WeekPicker week={week} onChange={setWeek} />
      <p className="muted">Ein Tageswert lässt sich direkt bearbeiten (z.B. nach einer Stornierung).</p>
      {loading && <div className="muted">Lädt…</div>}
      {!loading && data && data.users.length === 0 && (
        <div className="muted">Noch keine Mitarbeiter angelegt.</div>
      )}
      {!loading &&
        data &&
        data.items.map((item) => {
          const sorted = [...item.byUser].sort((a, b) => b.total - a.total);
          const productTotal = sorted.reduce((a, u) => a + u.total, 0);
          if (productTotal === 0) return null;
          return (
            <div className="card" key={item.productId}>
              <div className="name" style={{ marginBottom: 8 }}>
                {item.name} <span className="muted">· gesamt {productTotal}</span>
                {item.isComputed && <span className="muted"> · inkl. Erstkarte + Zweitkarte PK</span>}
              </div>
              <div className="table-scroll">
                <table className="week-table breakdown-table">
                  <thead>
                    <tr>
                      <th className="col-name">Mitarbeiter</th>
                      {DAY_LABELS.map((d, i) => (
                        <th key={i} className={data.dates[i] === today ? "today-col" : undefined}>
                          {d}
                        </th>
                      ))}
                      <th>Woche</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted
                      .filter((u) => u.total > 0)
                      .map((u) => (
                        <tr key={u.userId}>
                          <td className="col-name">{u.displayName}</td>
                          {u.dayQuantities.map((q, i) => (
                            <td key={i} className={data.dates[i] === today ? "today-col" : undefined}>
                              <input
                                type="number"
                                inputMode="numeric"
                                className="cell-input cell-input-sm"
                                value={q}
                                onChange={(e) => onCellChange(u.userId, item.productId, i, e.target.value)}
                              />
                            </td>
                          ))}
                          <td className="col-total">{u.total}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
