import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useLocation } from "react-router-dom";

const STORAGE_KEY = "monitoring-shop-collapsed-categories";

function readCollapsed(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

/** Zusammenklapp-Zustand pro Kategorie, geräteweit gemerkt. */
export function useCollapsedCategories() {
  const { pathname } = useLocation();
  const storageKey = `${STORAGE_KEY}:${pathname}`;
  const [collapsed, setCollapsed] = useState<Set<string>>(() => readCollapsed(storageKey));

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(collapsed)));
    } catch {
      // Speichern ist optional.
    }
  }, [collapsed, storageKey]);

  const toggle = useCallback((name: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  return { isCollapsed: (name: string) => collapsed.has(name), toggle };
}

interface CategorySectionProps {
  name: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  /** Rechts neben dem Titel, z. B. Summen. */
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function CategorySection({
  name,
  count,
  open,
  onToggle,
  meta,
  children,
  className,
}: CategorySectionProps) {
  return (
    <Collapsible open={open} onOpenChange={onToggle} className={cn("space-y-2", className)}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="group flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-semibold transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronDownIcon className="size-4 transition-transform duration-200 group-data-[state=closed]:-rotate-90" />
          <span>{name}</span>
          {count !== undefined && (
            <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
              {count}
            </span>
          )}
          {meta && <span className="ml-auto font-normal normal-case tabular-nums">{meta}</span>}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
