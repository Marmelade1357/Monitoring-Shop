import { InfoIcon } from "lucide-react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Kleines Info-Icon für automatisch berechnete Produkte (z. B. Postpaid). */
export function ComputedHint({ className }: { className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
            className
          )}
          aria-label="Hinweis zur Berechnung"
        >
          <InfoIcon className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">
        Enthält direkte Einträge und automatisch mitgezählte Produktbestandteile. Beim Bearbeiten gibst du die
        gewünschte Gesamtsumme ein; sie kann nicht kleiner als die Summe der Bestandteile sein.
      </TooltipContent>
    </Tooltip>
  );
}
