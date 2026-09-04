import type { ReactNode } from "react";
import { BrandMark } from "@/components/shared/brand";

/**
 * Rahmen für Login/Registrierung: zentrierte Karte, darüber Marke.
 * Auf großen Bildschirmen links eine ruhige Markenfläche, rechts das Formular.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,white_0,transparent_45%),radial-gradient(circle_at_80%_90%,white_0,transparent_40%)]"
        />
        <div className="relative flex items-center gap-3">
          <BrandMark className="bg-white/15 text-white ring-1 ring-white/30" />
          <span className="text-lg font-semibold tracking-tight">Absatz-Monitoring</span>
        </div>
        <div className="relative max-w-md space-y-4">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-balance">
            Jeden Abschluss sofort im Blick – für dich und das ganze Team.
          </h2>
          <p className="text-sm/relaxed text-white/80">
            Tageswerte eintragen, Wochenziele verfolgen, Quartalsende im Auge behalten. Alles auf einer Seite,
            auf jedem Gerät im Shop.
          </p>
        </div>
        <p className="relative text-xs text-white/60">Interne Anwendung · Zugang nur für Mitarbeiter</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-sm">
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
