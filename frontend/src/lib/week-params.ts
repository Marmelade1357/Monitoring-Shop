import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { currentIsoWeek, shiftIsoWeek } from "./iso-week";

export interface IsoWeekRef {
  isoYear: number;
  isoWeek: number;
}

const KW_RE = /^(\d{4})-W(\d{1,2})$/;

export function parseWeekParam(raw: string | null): IsoWeekRef | null {
  if (!raw) return null;
  const m = KW_RE.exec(raw);
  if (!m) return null;
  const isoYear = Number(m[1]);
  const isoWeek = Number(m[2]);
  if (isoWeek < 1 || isoWeek > 53) return null;
  return { isoYear, isoWeek };
}

export function formatWeekParam(w: IsoWeekRef): string {
  return `${w.isoYear}-W${String(w.isoWeek).padStart(2, "0")}`;
}

export function isSameWeek(a: IsoWeekRef, b: IsoWeekRef): boolean {
  return a.isoYear === b.isoYear && a.isoWeek === b.isoWeek;
}

/**
 * Gemeinsamer Wochen-Kontext für alle Wochenseiten über `?kw=2026-W36`.
 * Ohne Parameter = aktuelle Kalenderwoche. Seitenwechsel behalten den Parameter,
 * weil die Navigation ihn mitnimmt (siehe useWeekSearch).
 */
export function useWeekParam() {
  const [params, setParams] = useSearchParams();
  const kw = params.get("kw");
  const week = useMemo(() => parseWeekParam(kw) ?? currentIsoWeek(), [kw]);
  const now = currentIsoWeek();

  const setWeek = useCallback(
    (next: IsoWeekRef) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (isSameWeek(next, currentIsoWeek())) p.delete("kw");
          else p.set("kw", formatWeekParam(next));
          return p;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const shift = useCallback(
    (delta: number) => setWeek(shiftIsoWeek(week.isoYear, week.isoWeek, delta)),
    [week, setWeek]
  );

  const isCurrent = isSameWeek(week, now);
  // Zukünftige Wochen sind nur im Wochenplan wählbar, sonst gibt es dort nichts einzutragen.
  const isFuture = week.isoYear > now.isoYear || (week.isoYear === now.isoYear && week.isoWeek > now.isoWeek);

  return { week, setWeek, shift, isCurrent, isFuture, goToCurrent: () => setWeek(now) };
}

/**
 * Liefert den aktuellen `?kw=`-Suffix, damit Nav-Links die Woche mitnehmen. Eine zukünftige
 * Woche (nur im Wochenplan wählbar) wird nicht auf andere Seiten übertragen.
 */
export function useWeekSearch(): string {
  const [params] = useSearchParams();
  const kw = params.get("kw");
  const week = parseWeekParam(kw);
  const now = currentIsoWeek();
  if (!week || week.isoYear * 100 + week.isoWeek > now.isoYear * 100 + now.isoWeek) return "";
  return `?kw=${kw}`;
}
