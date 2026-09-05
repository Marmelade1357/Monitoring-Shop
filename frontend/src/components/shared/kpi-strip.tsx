import type { ReactNode } from "react";
import { cn } from "cn";

interface KpiStripProps {
  children: ReactNode;
  /** Spalten ab lg (Standard 4). */
  columns?: 3 | 4;
  className?: string;
}

/**
 * KPI-Streifen: mobil horizontal scrollbar mit Snap (Kacheln bleiben lesbar groß),
 * ab md ein Raster. Der negative Rand lässt die Kacheln bis zum Bildschirmrand laufen.
 */
export function KpiStrip({ children, columns = 4, className }: KpiStripProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 min-[400px]:grid-cols-2",
        columns === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
        "[&>*]:min-w-0",
        className
      )}
    >
      {children}
    </div>
  );
}
