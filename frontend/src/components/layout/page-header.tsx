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
    <div className={cn("mb-6 flex flex-col gap-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {(title || description) && (
          <div className="min-w-0 max-w-2xl space-y-1">
            {title && <h2 className="text-lg font-semibold tracking-tight">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
        )}
        {actions && <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
