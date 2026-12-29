import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDaysIcon, PencilIcon, RepeatIcon, UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import { DraftBar } from "./draft-bar";
import { HelperDialog } from "./helper-dialog";
import { PlanDayView } from "./plan-day-view";
import { PlanTable, type PlanViewProps } from "./plan-table";
import { isUnplanned } from "./plan-utils";
import { usePlanDraft } from "./use-plan-draft";
import { usePlanWeek } from "./use-wochenplan";

export default function WochenplanPage() {
  const { week } = useWeekParam();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const query = usePlanWeek(week);
  const [editing, setEditing] = useState(false);
  const [addingHelper, setAddingHelper] = useState(false);
  const draft = usePlanDraft(week, () => setEditing(false));
  const isAdmin = user?.role === "admin";
  const editable = isAdmin && editing;
  const plan = draft.plan ?? query.data;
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
            isAdmin
              ? "Füge zuerst die Personen hinzu, die du einplanen möchtest."
              : "Der Plan wird vom Admin gepflegt."
          }
          action={
            isAdmin && (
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
      onWeekShift: (person, shiftId) => draft.change({ type: "weekShift", personId: person.id, shiftId }),
      onClearHelper: (person) => draft.change({ type: "clearHelper", personId: person.id }),
      onDayChange: (person, day, change) =>
        draft.change({ type: "day", personId: person.id, date: day.date, ...change }),
      onLongChange: (person, day, long) =>
        draft.change({ type: "longDay", personId: person.id, date: day.date, long }),
      onVacation: (person, day, range) =>
        draft.change(
          range
            ? { type: "vacation", personId: person.id, date: day.date, ...range }
            : { type: "removeVacation", personId: person.id, date: day.date }
        ),
    };
    const isEmpty = isUnplanned(plan);
    return (
      <>
        {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
        {isEmpty && (
          <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            {isAdmin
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
            Mindestbesetzung der Schicht nicht erreicht
          </li>
          {plan.people.some((p) => p.isTrainee) && <li>Azubis zählen bei der Anwesenheit nicht mit</li>}
          <li className="hidden md:block">
            Std. = Wochenarbeitszeit ohne Pausen (30 Min. pro Arbeitstag). Feiertag, Urlaub, Abwesend, 24.12.
            und 31.12. zählen als voller Tag.
          </li>
        </ul>
      </>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        description={
          editable
            ? "Wochenschicht wählen, dann den Rolltag setzen. Das Team sieht Änderungen erst nach dem Speichern."
            : isAdmin
              ? "Der Gesamtplan für das Team. Über „Bearbeiten“ probierst du Änderungen in Ruhe aus."
              : "Der Gesamtplan für das Team. Deine eigene Zeile ist hervorgehoben."
        }
        actions={
          <>
            <WeekPicker upcomingWeeks={8} />
            {isAdmin && !editing && !!plan?.people.length && (
              <Button variant="outline" className="h-11 md:h-8" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" />
                Bearbeiten
              </Button>
            )}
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
        <HelperDialog
          plan={plan}
          days={days}
          onAdd={draft.addHelper}
          onClose={() => setAddingHelper(false)}
        />
      )}
      {editable && (
        <DraftBar
          draft={draft}
          onCancel={() => {
            draft.discard();
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
