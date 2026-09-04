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
            "shrink-0 rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
            className
          )}
          aria-label="Hinweis zur Berechnung"
        >
          <InfoIcon className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Enthält automatisch Erstkarte PK und Zweitkarte PK.</TooltipContent>
    </Tooltip>
  );
}
