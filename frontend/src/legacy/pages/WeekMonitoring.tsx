import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import ProgressBar from "../components/ProgressBar";
import QuantityModal from "../components/QuantityModal";
import { currentIsoWeek, shiftIsoWeek, todayIso } from "@/lib/iso-week";
import type { WeekSummary } from "@/types/api";

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function formatRange(dates: string[]) {
  if (dates.length === 0) return "";
  const fmt = (iso: string) =>
    new Date(iso + "T00:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit" });
  return `${fmt(dates[0])} – ${fmt(dates[dates.length - 1])}`;
}

// "Wochenmonitoring": anonymisierter Team-Fortschritt der Woche (alle Mitarbeiter
// zusammen) - der eigene Wochenanteil steht jetzt direkt editierbar unter "Meine Woche".
// Admins können hier direkt die Kundenanzahl der Woche korrigieren (statt nur im
// Admin-Panel).
export default function WeekMonitoring() {
  const { user } = useAuth();
  const [week, setWeek] = useState(currentIsoWeek());
  const [team, setTeam] = useState<WeekSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [editCustomers, setEditCustomers] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const today = todayIso();

  function reload() {
    setLoading(true);
    api
      .get<WeekSummary>(`/week/summary?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`)
      .then(setTeam)
      .finally(() => setLoading(false));
  }

  useEffect(reload, [week]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }

  async function saveCustomers(count: number) {
    setEditCustomers(false);
    if (!team || count === team.customersInWeek) return;
    try {
      await api.put("/admin/week/customers", {
        isoYear: week.isoYear,
        isoWeek: week.isoWeek,
        customerCount: count,
      });
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Fehler beim Speichern.");
    }
  }

  const grouped = useMemo(() => {
    if (!team) return [];
    const map = new Map<string, WeekSummary["items"]>();
    for (const item of team.items) {
      if (!map.has(item.groupName)) map.set(item.groupName, []);
      map.get(item.groupName)!.push(item);
    }
    return Array.from(map.entries());
  }, [team]);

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
          {team && <div className="muted">{formatRange(team.dates)}</div>}
        </div>
        <button onClick={() => setWeek((w) => shiftIsoWeek(w.isoYear, w.isoWeek, 1))} disabled={!!isCurrent}>
          ›
        </button>
      </div>

      {team &&
        (user?.role === "admin" ? (
          <button
            type="button"
            className="kunden-banner kunden-banner-editable"
            onClick={() => setEditCustomers(true)}
          >
            <span>Kunden in dieser KW</span>
            <strong>{team.customersInWeek}</strong>
          </button>
        ) : (
          <div className="kunden-banner">
            <span>Kunden in dieser KW</span>
            <strong>{team.customersInWeek}</strong>
          </div>
        ))}

      {loading && <div className="muted">Lädt…</div>}

      {!loading &&
        grouped.map(([groupName, groupItems]) => (
          <div key={groupName}>
            <div className="group-title">{groupName}</div>
            {groupItems.map((item) => (
              <div className="card summary-card" key={item.productId}>
                <div className="header">
                  <span className="name">
                    {item.name}
                    {item.isComputed && <span className="muted"> · inkl. Erstkarte + Zweitkarte PK</span>}
                  </span>
                  <span className="fraction">
                    {item.sumQty} / {item.targetQty}
                  </span>
                </div>
                <ProgressBar pct={item.pctTarget} />
                <div className="day-chips">
                  {item.dayQuantities.map((q, i) => (
                    <div className={team?.dates[i] === today ? "day-chip today-chip" : "day-chip"} key={i}>
                      {DAY_LABELS[i]}
                      <strong>{q}</strong>
                    </div>
                  ))}
                </div>
                <div className="meta-row">
                  <span>
                    {item.remainingToTarget > 0
                      ? `Noch ${item.remainingToTarget} bis Ziel`
                      : "Ziel erreicht ✓"}
                  </span>
                  <span>
                    Kundenrate: {item.customerRate} (Soll {item.customerRateGoal})
                    {item.pctCustomerRate !== null ? ` · ${Math.round(item.pctCustomerRate * 100)}%` : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}

      {editCustomers && team && (
        <QuantityModal
          title="Kunden in dieser Kalenderwoche"
          initialValue={team.customersInWeek}
          onSubmit={saveCustomers}
          onCancel={() => setEditCustomers(false)}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
