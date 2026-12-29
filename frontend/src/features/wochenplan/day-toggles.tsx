import { cn } from "cn";

interface DayTogglesProps {
  days: { index: number; label: string; name: string; hint?: string }[];
  selected: number[];
  onChange: (selected: number[]) => void;
  /** Id der Überschrift. */
  labelledBy: string;
}

/** Mehrfachauswahl Mo–Sa als Reihe von Umschaltern. */
export function DayToggles({ days, selected, onChange, labelledBy }: DayTogglesProps) {
  function toggle(index: number) {
    onChange(
      selected.includes(index)
        ? selected.filter((i) => i !== index)
        : [...selected, index].sort((a, b) => a - b)
    );
  }

  return (
    <div className="grid grid-cols-6 gap-1.5" role="group" aria-labelledby={labelledBy}>
      {days.map((day) => (
        <button
          key={day.index}
          type="button"
          aria-pressed={selected.includes(day.index)}
          aria-label={day.name}
          onClick={() => toggle(day.index)}
          className={cn(
            "min-h-12 rounded-lg border text-sm leading-tight font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selected.includes(day.index)
              ? "border-transparent bg-primary text-primary-foreground"
              : "hover:bg-muted"
          )}
        >
          {day.label}
          {day.hint && <span className="block text-[11px] font-normal tabular-nums">{day.hint}</span>}
        </button>
      ))}
    </div>
  );
}
