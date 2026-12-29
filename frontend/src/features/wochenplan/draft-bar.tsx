import { useEffect } from "react";
import { useBlocker } from "react-router-dom";
import { Undo2Icon } from "lucide-react";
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
import { Spinner } from "@/components/ui/spinner";
import type { usePlanDraft } from "./use-plan-draft";

interface DraftBarProps {
  draft: ReturnType<typeof usePlanDraft>;
  onCancel: () => void;
}

/** Leiste im Bearbeitungsmodus. Fragt nach, bevor ein Entwurf durch Wegklicken verloren geht. */
export function DraftBar({ draft, onCancel }: DraftBarProps) {
  const { count, isDirty, isSaving, isUpdating } = draft;
  const blocker = useBlocker(
    ({ currentLocation: from, nextLocation: to }) =>
      isDirty && (from.pathname !== to.pathname || from.search !== to.search)
  );

  useEffect(() => {
    if (!isDirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [isDirty]);

  return (
    <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-sm md:bottom-4 md:px-4">
      <p className="mr-auto w-full text-sm font-medium md:w-auto" role="status">
        {count === 0
          ? "Entwurf · noch nichts geändert"
          : `Entwurf · ${count} ${count === 1 ? "Änderung" : "Änderungen"}, noch nicht gespeichert`}
      </p>
      <Button
        variant="ghost"
        aria-label="Rückgängig"
        disabled={count === 0 || isUpdating || isSaving}
        onClick={draft.undo}
      >
        <Undo2Icon data-icon="inline-start" />
        <span className="hidden sm:inline">Rückgängig</span>
      </Button>
      <Button variant="outline" className="ml-auto md:ml-0" disabled={isSaving} onClick={onCancel}>
        Abbrechen
      </Button>
      <Button disabled={count === 0 || isUpdating || isSaving} onClick={draft.save}>
        {isSaving && <Spinner data-icon="inline-start" />}
        Speichern
      </Button>

      <AlertDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.state === "blocked" && blocker.reset()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Änderungen verwerfen?</AlertDialogTitle>
            <AlertDialogDescription>
              Dein Entwurf für diese Woche ist noch nicht gespeichert und geht sonst verloren.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Weiter bearbeiten</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                draft.discard();
                blocker.proceed?.();
              }}
            >
              Verwerfen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
