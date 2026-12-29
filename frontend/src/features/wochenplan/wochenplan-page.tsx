import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDaysIcon, RepeatIcon, UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import { HelperDialog } from "./helper-dialog";
import { PlanDayView } from "./plan-day-view";
import { MIN_PER_SHIFT } from "./plan-utils";
import { PlanTable, type PlanViewProps } from "./plan-table";
import {
  useClearHelperWeek,
  usePlanWeek,
  useSetLongDay,
  useSetPlanDay,
  useSetWeekShift,
} from "./use-wochenplan";

export default function WochenplanPage() {
  const { week } = useWeekParam();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const query = usePlanWeek(week);
  const setWeekShift = useSetWeekShift(week);
  const clearHelper = useClearHelperWeek(week);
  const [addingHelper, setAddingHelper] = useState(false);
  const setDay = useSetPlanDay();
  const setLongDay = useSetLongDay();
  const editable = user?.role === "admin";
  const plan = query.data;
  const days = useMemo(() => describeWeekDays(plan?.dates ?? []), [plan?.dates]);

  function content() {
    if (!plan) {
      if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
      return <TableSkeleton rows={5} cols={8} />;
    }
    if (plan.people.length === 0)
      return (
        <EmptyState
          icon={<CalendarDaysIcon />}
          title="Noch niemand im Wochenplan"
          description={
            editable
              ? "Füge zuerst die Personen hinzu, die du einplanen möchtest."
              : "Der Plan wird vom Admin gepflegt."
          }
          action={
            editable && (
              <Button asChild>
                <Link to="/admin/wochenplan">Personen hinzufügen</Link>
              </Button>
            )
          }
        />
      );

    const view: PlanViewProps = {
      plan,
      days,
      userId: user?.id,
      editable,
      onWeekShift: (person, shiftId) => setWeekShift.mutate({ personId: person.id, shiftId }),
      onClearHelper: (person) => clearHelper.mutate({ personId: person.id }),
      onDayChange: (person, day, change) => setDay.mutate({ personId: person.id, date: day.date, change }),
      onLongChange: (person, day, long) => setLongDay.mutate({ personId: person.id, date: day.date, long }),
    };
    const isEmpty = plan.people.every((p) => p.days.every((d) => d === null));
    return (
      <>
        {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
        {isEmpty && (
          <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            {editable
              ? "Für diese Woche ist noch nichts eingetragen."
              : "Der Plan für diese Woche steht noch nicht."}
          </p>
        )}
        {isMobile ? (
          <PlanDayView key={`${plan.isoYear}-${plan.isoWeek}`} {...view} />
        ) : (
          <PlanTable key={`${plan.isoYear}-${plan.isoWeek}`} {...view} />
        )}
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="h-3.5 w-4.5 rounded border-[1.5px] border-current" aria-hidden="true" />
            Langer Tag (automatisch der letzte Arbeitstag der Woche)
          </li>
          <li className="flex items-center gap-1.5">
            <RepeatIcon className="size-3.5" aria-hidden="true" />
            Andere Schicht als in der restlichen Woche
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3.5 rounded bg-destructive" aria-hidden="true" />
            Weniger als {MIN_PER_SHIFT} Personen in der Schicht
          </li>
          <li className="hidden md:block">Std. = Wochenarbeitszeit ohne Pausen (30 Min. pro Arbeitstag)</li>
        </ul>
      </>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        description={
          editable
            ? "Wochenschicht wählen, dann den Rolltag setzen. Jeder Tag lässt sich einzeln ändern."
            : "Der Gesamtplan für das Team. Deine eigene Zeile ist hervorgehoben."
        }
        actions={
          <>
            <WeekPicker upcomingWeeks={8} />
            {editable && plan && (
              <Button variant="outline" className="h-11 md:h-8" onClick={() => setAddingHelper(true)}>
                <UserPlusIcon data-icon="inline-start" />
                Aushilfe eintragen
              </Button>
            )}
          </>
        }
        className="mb-0"
      />
      {content()}
      {addingHelper && plan && (
        <HelperDialog plan={plan} days={days} onClose={() => setAddingHelper(false)} />
      )}
    </div>
  );
}
