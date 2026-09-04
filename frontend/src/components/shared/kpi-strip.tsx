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
        "-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-1 scroll-px-3 [scrollbar-width:none]",
        "md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0",
        columns === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
        "[&>*]:min-w-[11rem] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:min-w-0",
        className
      )}
    >
      {children}
    </div>
  );
}
