import { cn } from "cn";

/** Markenzeichen: Magenta-Kachel mit drei aufsteigenden Balken (Absatz-Wachstum). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground",
        className
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-5"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
      >
        <path d="M5 19V14" />
        <path d="M12 19V9" />
        <path d="M19 19V4" />
      </svg>
    </div>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col leading-none", className)}>
      <span className="truncate text-sm font-semibold tracking-tight">Absatz-Monitoring</span>
      <span className="truncate text-[11px] text-muted-foreground">Wochenziele im Team</span>
    </div>
  );
}
