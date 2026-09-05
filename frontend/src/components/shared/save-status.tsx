import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { cn } from "cn";
import { Spinner } from "@/components/ui/spinner";

type Status = "idle" | "saving" | "saved" | "error";

/**
 * Globaler Speicher-Indikator (PageHeader): "Speichert…" solange Mutationen laufen,
 * danach kurz "Gespeichert". Fehler werden an der Zelle und per Toast gezeigt.
 * Abonniert den MutationCache direkt, statt bei jedem Render zu zählen.
 */
export function SaveStatus({ className }: { className?: string }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const cache = queryClient.getMutationCache();
    const isWrite = (m: ReturnType<typeof cache.getAll>[number]) =>
      m.options.mutationKey?.[0] === "entries" || m.options.mutationKey?.[0] === "admin";
    const countPending = () =>
      cache.getAll().filter((m) => isWrite(m) && m.state.status === "pending").length;
    let wasPending = countPending() > 0;
    let failed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const unsubscribe = cache.subscribe((event) => {
      if (event.type === "updated" && isWrite(event.mutation)) {
        if (event.action.type === "pending" && !wasPending) failed = false;
        if (event.action.type === "error") failed = true;
      }
      const pending = countPending() > 0;
      if (pending) {
        clearTimeout(timer);
        setStatus("saving");
      } else if (wasPending) {
        setStatus(failed ? "error" : "saved");
        clearTimeout(timer);
        if (!failed) timer = setTimeout(() => setStatus("idle"), 2000);
      }
      wasPending = pending;
    });

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [queryClient]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex h-6 items-center gap-1.5 text-xs text-muted-foreground transition-opacity duration-200",
        status === "idle" ? "opacity-0" : "opacity-100",
        className
      )}
    >
      {status === "saving" && (
        <>
          <Spinner className="size-3.5" />
          <span>Speichert…</span>
        </>
      )}
      {status === "saved" && (
        <>
          <span className="flex size-3.5 items-center justify-center rounded-full bg-success text-success-foreground">
            <CheckIcon className="size-2.5" strokeWidth={3} />
          </span>
          <span>Gespeichert</span>
        </>
      )}
      {status === "error" && (
        <>
          <CircleAlertIcon className="size-4 text-destructive" />
          <span className="text-destructive">Nicht alles gespeichert</span>
        </>
      )}
    </div>
  );
}
