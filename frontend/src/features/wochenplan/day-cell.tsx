import type { ComponentProps } from "react";
import { PlusIcon, RepeatIcon } from "lucide-react";
import { cn } from "cn";
import { CUSTOM_HUE, OFF_LABEL, shiftColor } from "./plan-utils";
import type { PlanDay } from "./use-wochenplan";

export function ShiftDot({ hue, className }: { hue: number; className?: string }) {
  const color = shiftColor(hue, "solid");
  return (
    <span
      aria-hidden="true"
      style={color.style}
      className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", color.className, className)}
    />
  );
}

function CellContent({
  day,
  holiday,
  editable,
}: {
  day: PlanDay | null;
  holiday: string | null;
  editable: boolean;
}) {
  if (!day) {
    if (holiday)
      return (
        <>
          Feiertag
          <span className="max-w-full truncate px-1 text-[11px]">{holiday}</span>
        </>
      );
    return editable ? <PlusIcon className="size-4" aria-hidden="true" /> : "–";
  }
  if (day.kind !== "shift" && day.kind !== "custom") return OFF_LABEL[day.kind];
  return (
    <>
      <span className="tabular-nums">
        {day.start}–{day.end}
      </span>
      <span className="flex max-w-full items-center gap-1 px-1 text-[11px] font-medium">
        {day.isException && <RepeatIcon className="size-3 shrink-0" aria-hidden="true" />}
        <span className="truncate">{day.kind === "custom" ? "Eigene Zeit" : day.shiftName}</span>
        {day.isLong && <span>lang</span>}
      </span>
    </>
  );
}

interface DayCellProps {
  day: PlanDay | null;
  holiday: string | null;
  className?: string;
}

function cellProps({ day, holiday, className }: DayCellProps) {
  const working = day?.kind === "shift" || day?.kind === "custom";
  const color = working ? shiftColor(day.colorHue ?? CUSTOM_HUE, "tone") : null;
  return {
    style: color?.style,
    className: cn(
      "flex min-h-[50px] w-full flex-col items-center justify-center rounded-lg border border-transparent text-[13px] leading-snug font-medium whitespace-nowrap",
      color?.className,
      day?.isLong && "border-current font-bold",
      day && !working && "bg-muted text-muted-foreground",
      day?.kind === "school" && "bg-sky-100 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200",
      day?.kind === "roll" && "bg-neutral-500 text-white dark:bg-neutral-600",
      !day && holiday && "bg-hatched text-warning",
      !day && !holiday && "border-dashed border-border text-muted-foreground",
      className
    ),
  };
}

/** Nur-Lese-Zelle für Mitarbeiter. */
export function DayCell(props: DayCellProps) {
  return (
    <div {...cellProps(props)}>
      <CellContent day={props.day} holiday={props.holiday} editable={false} />
    </div>
  );
}

/** Bearbeitbare Zelle (Admin) - reicht Button-Props durch, damit sie als Popover-Trigger taugt. */
export function DayCellButton({
  day,
  holiday,
  className,
  ...props
}: DayCellProps & ComponentProps<"button">) {
  const cell = cellProps({ day, holiday, className });
  return (
    <button
      type="button"
      {...props}
      style={cell.style}
      className={cn(
        cell.className,
        "transition-shadow outline-none hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:ring-2 aria-expanded:ring-ring"
      )}
    >
      <CellContent day={day} holiday={holiday} editable />
    </button>
  );
}
