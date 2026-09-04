import type { ReactNode } from "react";
import "./legacy.css";

/**
 * Übergangs-Wrapper für noch nicht neu gebaute Seiten: kapselt das alte Stylesheet
 * unter `.legacy`, damit es die neuen shadcn-Komponenten nicht beeinflusst.
 */
export function LegacyPage({ children }: { children: ReactNode }) {
  return <div className="legacy">{children}</div>;
}
