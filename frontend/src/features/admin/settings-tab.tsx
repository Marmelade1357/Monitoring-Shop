import { Link } from "react-router-dom";
import { ArrowUpRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SettingsTab() {
  return (
    <div className="page-stack max-w-3xl">
      <section className="rounded-xl border bg-card p-6">
        <h2 className="text-lg font-semibold">Provisionsplan verwalten</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Bild prüfen, ersetzen und eine lesbare Textfassung pflegen. Der aktuelle Stand und die
          Veröffentlichung sind direkt beim Plan zusammengeführt.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/provisionierung">
            Zur Provisionierung <ArrowUpRightIcon />
          </Link>
        </Button>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Persönliche Einstellungen</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Farbschema und Passwort findest du im Benutzermenü unten in der Seitenleiste. Auf dem Smartphone
          öffnest du dafür „Mehr“.
        </p>
      </section>
    </div>
  );
}
