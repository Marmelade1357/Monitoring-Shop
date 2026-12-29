import { useState, type ReactNode } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  TreePalmIcon,
  UserPlusIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorState, TableSkeleton } from "@/components/shared/states";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ShiftDot } from "@/features/wochenplan/day-cell";
import {
  useOrderPlanItems,
  usePlanSettings,
  useRemovePlanItem,
  type PlanList,
  type PlanSettingsPerson,
  type PlanShift,
} from "@/features/wochenplan/use-wochenplan";
import { DAY_LABELS } from "@/lib/format";
import { PersonDialog, ShiftDialog } from "./plan-dialogs";
import { VacationDialog } from "./vacation-dialog";

type Editing =
  { list: "shifts"; item: PlanShift | null } | { list: "people"; item: PlanSettingsPerson | null } | null;

export default function PlanTab() {
  const settings = usePlanSettings();
  const remove = useRemovePlanItem();
  const [editing, setEditing] = useState<Editing>(null);
  const [confirm, setConfirm] = useState<{ list: PlanList; id: number; name: string } | null>(null);
  const [vacationId, setVacationId] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!settings.data) {
    if (settings.isError)
      return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
    return <TableSkeleton rows={5} cols={4} />;
  }
  const { shifts, people, helpers } = settings.data;
  const vacationPerson = people.find((p) => p.id === vacationId);
  const close = () => setEditing(null);
  const askRemove = (list: PlanList, item: { id: number; name: string }) => {
    setConfirm({ list, id: item.id, name: item.name });
    setConfirmOpen(true);
  };

  return (
    <div className="page-stack">
      <Section
        title="Schichten"
        description="Stehen im Wochenplan zur Auswahl. Bereits eingetragene Tage bleiben beim Löschen erhalten."
        action={
          <Button onClick={() => setEditing({ list: "shifts", item: null })}>
            <PlusIcon data-icon="inline-start" />
            Schicht anlegen
          </Button>
        }
        empty={shifts.length === 0 && "Noch keine Schichten angelegt."}
      >
        {shifts.map((shift) => (
          <li key={shift.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 md:px-6">
            <span className="flex min-w-0 flex-1 basis-32 items-center gap-2.5 font-medium">
              <ShiftDot hue={shift.colorHue} />
              <span className="truncate">{shift.name}</span>
            </span>
            <dl className="flex gap-6 text-sm">
              <Times label="Normal" value={`${shift.start}–${shift.end}`} />
              <Times label="Mindestens" value={shift.minStaff > 0 ? `${shift.minStaff} Pers.` : "Egal"} />
              <Times
                label="Langer Tag"
                value={shift.longStart ? `${shift.longStart}–${shift.longEnd}` : "Keiner"}
              />
            </dl>
            <RowActions
              list="shifts"
              items={shifts}
              item={shift}
              onEdit={() => setEditing({ list: "shifts", item: shift })}
              onRemove={() => askRemove("shifts", shift)}
            />
          </li>
        ))}
      </Section>

      <Section
        title="Personen im Plan"
        description="Auch Personen ohne Konto sind möglich. Die Reihenfolge gilt für den Wochenplan."
        action={
          <Button onClick={() => setEditing({ list: "people", item: null })}>
            <UserPlusIcon data-icon="inline-start" />
            Person hinzufügen
          </Button>
        }
        empty={people.length === 0 && "Noch niemand im Wochenplan."}
      >
        {people.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            items={people}
            onVacation={() => setVacationId(person.id)}
            onEdit={() => setEditing({ list: "people", item: person })}
            onRemove={() => askRemove("people", person)}
          />
        ))}
      </Section>

      {helpers.length > 0 && (
        <Section
          title="Aushilfen"
          description="Werden direkt im Wochenplan eingetragen und stehen dort beim nächsten Mal als Vorschlag bereit."
          empty={false}
        >
          {helpers.map((helper) => (
            <PersonRow
              key={helper.id}
              person={helper}
              onEdit={() => setEditing({ list: "people", item: helper })}
              onRemove={() => askRemove("people", helper)}
            />
          ))}
        </Section>
      )}

      {editing?.list === "shifts" && <ShiftDialog shift={editing.item} shifts={shifts} onClose={close} />}
      {editing?.list === "people" && (
        <PersonDialog
          person={editing.item}
          isHelper={helpers.some((h) => h.id === editing.item?.id)}
          people={[...people, ...helpers]}
          onClose={close}
        />
      )}
      {vacationPerson && <VacationDialog person={vacationPerson} onClose={() => setVacationId(null)} />}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.list === "shifts" ? "Schicht löschen?" : "Person aus dem Plan entfernen?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.list === "shifts"
                ? `„${confirm.name}“ steht danach nicht mehr zur Auswahl. Bereits eingetragene Tage bleiben erhalten.`
                : `Alle geplanten Tage von ${confirm?.name} ab morgen werden gelöscht. Vergangene Wochen und das Login-Konto bleiben erhalten.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => confirm && remove.mutate(confirm)}>
              {confirm?.list === "shifts" ? "Löschen" : "Entfernen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PersonRow({
  person,
  items,
  onVacation,
  onEdit,
  onRemove,
}: {
  person: PlanSettingsPerson;
  items?: PlanSettingsPerson[];
  onVacation?: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-6">
      <UserAvatar name={person.name} />
      <span className="min-w-0 flex-1 basis-32 leading-tight">
        <span className="block truncate font-medium">{person.name}</span>
        <span className="text-xs text-muted-foreground">
          {person.username ? `Konto: @${person.username}` : "Ohne Konto"}
          {person.isTrainee &&
            ` · Azubi${person.schoolDays.length ? `, Schule ${person.schoolDays.map((i) => DAY_LABELS[i]).join(", ")}` : ""}`}
        </span>
      </span>
      {onVacation && (
        <Button variant="outline" size="sm" aria-label={`Urlaub von ${person.name}`} onClick={onVacation}>
          <TreePalmIcon data-icon="inline-start" />
          Urlaub
        </Button>
      )}
      <RowActions list="people" items={items} item={person} onEdit={onEdit} onRemove={onRemove} />
    </li>
  );
}

function Section({
  title,
  description,
  action,
  empty,
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  empty: string | false;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b p-4 md:px-6 md:py-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {empty ? (
        <p className="p-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">{children}</ul>
      )}
    </section>
  );
}

function Times({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-22">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function RowActions({
  list,
  items,
  item,
  onEdit,
  onRemove,
}: {
  list: PlanList;
  /** Ohne Liste keine Sortierung (Aushilfen). */
  items?: { id: number }[];
  item: { id: number; name: string };
  onEdit: () => void;
  onRemove: () => void;
}) {
  const order = useOrderPlanItems();
  const index = (items ?? []).findIndex((i) => i.id === item.id);

  function move(delta: -1 | 1) {
    if (!items) return;
    const ids = items.map((i) => i.id);
    [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
    order.mutate({ list, ids });
  }

  return (
    <span className="ml-auto flex">
      {items && (
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`${item.name} nach oben`}
            disabled={index === 0 || order.isPending}
            onClick={() => move(-1)}
          >
            <ArrowUpIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`${item.name} nach unten`}
            disabled={index === items.length - 1 || order.isPending}
            onClick={() => move(1)}
          >
            <ArrowDownIcon />
          </Button>
        </>
      )}
      <Button variant="ghost" size="icon" aria-label={`${item.name} bearbeiten`} onClick={onEdit}>
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="text-destructive hover:text-destructive"
        aria-label={list === "shifts" ? `${item.name} löschen` : `${item.name} entfernen`}
        onClick={onRemove}
      >
        <Trash2Icon />
      </Button>
    </span>
  );
}
