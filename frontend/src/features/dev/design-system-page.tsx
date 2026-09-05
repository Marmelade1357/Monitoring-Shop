import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoalProgress } from "@/components/shared/goal-progress";
import { NumberCell, type CellStatus } from "@/components/shared/number-cell";
import { KpiCard } from "@/components/shared/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { useTheme } from "next-themes";

/** Development-only reference, intentionally absent from the production navigation. */
export default function DesignSystemPage() {
  const [value, setValue] = useState(12);
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <div className="page-stack">
      <PageHeader
        title="Komponentenübersicht"
        description="Entwicklungsansicht für Abstände, Zustände, Tastatur und Themes. Keine produktiven Daten."
      />
      <div className="workspace-toolbar">
        <Button variant="outline" onClick={() => setTheme("light")}>
          Helles Theme prüfen
        </Button>
        <Button variant="outline" onClick={() => setTheme("dark")}>
          Dunkles Theme prüfen
        </Button>
      </div>
      <div className="max-w-3xl">
        {[resolvedTheme ?? "light"].map((theme) => (
          <section key={theme}>
            <div className="space-y-6 rounded-xl border bg-background p-6 text-foreground">
              <h2 className="text-xl font-semibold">{theme === "dark" ? "Dunkel" : "Hell"}</h2>
              <div className="workspace-toolbar">
                <Button>Primäre Aktion</Button>
                <Button variant="outline">Sekundäre Aktion</Button>
                <Button disabled>Nicht verfügbar</Button>
                <Button variant="destructive">Entfernen</Button>
              </div>
              <div className="space-y-2">
                <Label htmlFor={theme + "-example"}>Sichtbares Feldlabel</Label>
                <Input id={theme + "-example"} placeholder="Beispiel eingeben" />
                <p className="text-xs text-muted-foreground">Hilfetext erklärt die erwartete Eingabe.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <KpiCard label="Bestätigte Abschlüsse" value="24" hint="Eigene direkte Einträge" />
                <KpiCard label="Wird geladen" value="" loading />
              </div>
              <div className="space-y-4">
                <GoalProgress pct={0.3} showValue />
                <GoalProgress pct={1.2} showValue />
                <GoalProgress pct={null} showValue />
              </div>
              <div className="grid grid-cols-2 gap-4">
                {(["idle", "saving", "saved", "error"] as CellStatus[]).map((status) => (
                  <div key={status} className="space-y-2">
                    <p className="text-xs text-muted-foreground">{status}</p>
                    <NumberCell
                      value={value}
                      status={status}
                      onCommit={setValue}
                      ariaLabel={theme + " Zahlenfeld " + status}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
