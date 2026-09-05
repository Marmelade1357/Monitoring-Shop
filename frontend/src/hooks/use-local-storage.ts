import { useCallback, useState } from "react";

/**
 * useState mit Persistenz in localStorage (JSON). Für UI-Präferenzen wie Ansicht/Filter.
 * Fehler beim Lesen/Schreiben (Privatmodus, volle Quota) werden still ignoriert.
 */
export function useLocalStorage<T>(key: string, initial: T, validate?: (raw: unknown) => raw is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed: unknown = JSON.parse(raw);
      if (validate && !validate(parsed)) return initial;
      return parsed as T;
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // optional
        }
        return resolved;
      });
    },
    [key]
  );

  return [value, set] as const;
}
