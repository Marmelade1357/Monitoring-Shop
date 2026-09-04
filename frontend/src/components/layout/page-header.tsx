import type { ReactNode } from "react";
import { cn } from "cn";

interface PageHeaderProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Rechts: WeekPicker, Filter, Buttons … */
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** Kopfbereich einer Seite: Titel/Beschreibung links, Aktionen rechts, umbrechend auf Mobil. */
export function PageHeader({ title, description, actions, className, children }: PageHeaderProps) {
  return (
    <div className={cn("mb-4 flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {(title || description) && (
          <div className="min-w-0">
            {title && <h2 className="text-lg font-semibold tracking-tight">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
        )}
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
