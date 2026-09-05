import type { ReactNode } from "react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface KpiCardProps {
  label: string;
  value: ReactNode;
  /** Kleine Zusatzzeile unter dem Wert (z. B. "von 22 Produkten"). */
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "primary" | "success" | "warning" | "destructive";
  loading?: boolean;
  className?: string;
}

const toneClass: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

export function KpiCard({ label, value, hint, icon, tone = "default", loading, className }: KpiCardProps) {
  return (
    <Card className={cn("gap-2 px-4 py-4 shadow-none", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon && <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>}
      </div>
      {loading ? (
        <Skeleton className="h-8 w-20" />
      ) : (
        <div
          className={cn("text-2xl font-semibold leading-none tracking-tight tabular-nums", toneClass[tone])}
        >
          {value}
        </div>
      )}
      {hint && (
        <div className="text-xs text-muted-foreground">
          {loading ? <Skeleton className="h-3 w-24" /> : hint}
        </div>
      )}
    </Card>
  );
}
