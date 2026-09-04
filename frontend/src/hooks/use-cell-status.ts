import { useCallback, useEffect, useRef, useState } from "react";
import type { CellStatus } from "@/components/shared/number-cell";

const SAVED_VISIBLE_MS = 1400;
const ERROR_VISIBLE_MS = 4000;

/**
 * Verwaltet den Speicherstatus je Zelle (Key frei wählbar, z. B. "productId:dayIndex").
 * `track(key, promise)` setzt "saving", dann "saved" (blendet nach 1,4 s aus) oder "error".
 */
export function useCellStatus() {
  const [statuses, setStatuses] = useState<Record<string, CellStatus>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  const set = useCallback((key: string, status: CellStatus) => {
    setStatuses((prev) => {
      if (status === "idle") {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: status };
    });
  }, []);

  const track = useCallback(
    (key: string, promise: Promise<unknown>) => {
      clearTimeout(timers.current[key]);
      set(key, "saving");
      promise
        .then(() => {
          set(key, "saved");
          timers.current[key] = setTimeout(() => set(key, "idle"), SAVED_VISIBLE_MS);
        })
        .catch(() => {
          set(key, "error");
          timers.current[key] = setTimeout(() => set(key, "idle"), ERROR_VISIBLE_MS);
        });
    },
    [set]
  );

  const statusOf = useCallback((key: string): CellStatus => statuses[key] ?? "idle", [statuses]);

  return { statusOf, track };
}
