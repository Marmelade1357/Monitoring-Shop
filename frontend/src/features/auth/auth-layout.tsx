import type { ReactNode } from "react";
import { BrandMark } from "@/components/shared/brand";

/**
 * Rahmen für Login/Registrierung: zentrierte Karte, darüber Marke.
 * Auf großen Bildschirmen links eine ruhige Markenfläche, rechts das Formular.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(320px,0.8fr)_1.2fr]">
      <aside className="hidden border-r bg-muted/40 lg:flex lg:flex-col lg:justify-between lg:gap-12 lg:p-12">
        <div className="relative flex items-center gap-3">
          <BrandMark />
          <span className="text-lg font-semibold tracking-tight">Absatz-Monitoring</span>
        </div>
        <div className="relative max-w-md space-y-4">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-balance">
            Der gemeinsame Überblick für euren Shop.
          </h2>
          <p className="text-base/relaxed text-muted-foreground">
            Verkäufe erfassen, Wochenziele vergleichen und Informationen im Team teilen.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">Interne Anwendung · Zugang für Mitarbeiter</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-[440px]">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark />
            <span className="text-base font-semibold tracking-tight">Absatz-Monitoring</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
