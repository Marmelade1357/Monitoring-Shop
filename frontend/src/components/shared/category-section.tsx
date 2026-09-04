import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const STORAGE_KEY = "monitoring-shop-collapsed-categories";

function readCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

/** Zusammenklapp-Zustand pro Kategorie, geräteweit gemerkt. */
export function useCollapsedCategories() {
  const [collapsed, setCollapsed] = useState<Set<string>>(readCollapsed);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(collapsed)));
    } catch {
      // Speichern ist optional.
    }
  }, [collapsed]);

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
          className="group flex h-9 w-full items-center gap-2 rounded-md px-1 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronDownIcon className="size-4 transition-transform duration-200 group-data-[state=closed]:-rotate-90" />
          <span>{name}</span>
          {count !== undefined && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">{count}</span>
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
