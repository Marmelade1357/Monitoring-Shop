import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { provisionierungKey } from "./use-provisionierung";

interface PlanTextData {
  text: string;
  updatedAt: string | null;
  imageHash: string | null;
}
const textKey = [...provisionierungKey, "text"];

function TextEditor({
  data,
  onSaved,
  onSavingChange,
}: {
  data: PlanTextData;
  onSaved: () => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const { user } = useAuth();
  const [text, setText] = useLocalStorage(
    `monitoring-plan-text:${user?.id}:${data.imageHash}`,
    data.text,
    (raw): raw is string => typeof raw === "string"
  );
  const [imageHash] = useState(data.imageHash);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.put("/provisionierung/text", { text, imageHash }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: textKey });
      onSaved();
    },
    onSettled: () => onSavingChange(false),
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (save.isPending) return;
        onSavingChange(true);
        save.mutate();
      }}
    >
      <label htmlFor="plan-text" className="block text-sm font-medium">
        Inhalt des aktuellen Plans
      </label>
      <Textarea
        id="plan-text"
        value={text}
        disabled={save.isPending}
        onChange={(e) => setText(e.target.value)}
        maxLength={50000}
        rows={12}
        className="max-h-[45dvh] min-h-56 resize-y"
        aria-describedby="plan-text-help"
      />
      <p id="plan-text-help" className="text-sm text-muted-foreground">
        Übertrage alle relevanten Beträge, Voraussetzungen und Ausnahmen mit verständlichen Überschriften.
        Nach einem Bildwechsel muss die Textfassung erneut geprüft und veröffentlicht werden. Dein Entwurf
        bleibt für dein Konto und dieses Bild in diesem Browser erhalten.
      </p>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)} Dein Entwurf bleibt hier erhalten.
        </p>
      )}
      <div className="flex justify-end">
        <Button disabled={save.isPending || text === data.text} type="submit">
          {save.isPending ? "Wird gespeichert…" : "Text veröffentlichen"}
        </Button>
      </div>
    </form>
  );
}

export function PlanText({
  isAdmin,
  displayedImageHash,
  onReloadImage,
}: {
  isAdmin: boolean;
  displayedImageHash: string | null;
  onReloadImage: () => void;
}) {
  const query = useQuery({
    queryKey: textKey,
    queryFn: () => api.get<PlanTextData>("/provisionierung/text"),
  });
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const matchesImage = !!displayedImageHash && query.data?.imageHash === displayedImageHash;
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6" aria-labelledby="plan-text-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plan-text-title" className="text-base font-semibold">
          Provisionsplan als Text
        </h2>
        {isAdmin && query.data?.imageHash && matchesImage && (
          <Dialog
            open={open}
            onOpenChange={(next) => {
              if (!saving) setOpen(next);
            }}
          >
            <DialogTrigger asChild>
              <Button variant="outline">
                {query.data.text ? "Text bearbeiten" : "Textfassung ergänzen"}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" showCloseButton={!saving}>
              <DialogHeader>
                <DialogTitle>Textfassung des Provisionsplans</DialogTitle>
                <DialogDescription>
                  Die veröffentlichte Textfassung ist für das ganze Team lesbar und mit Hilfstechnologien
                  zugänglich.
                </DialogDescription>
              </DialogHeader>
              <TextEditor
                key={query.data.imageHash}
                data={query.data}
                onSavingChange={setSaving}
                onSaved={() => {
                  setOpen(false);
                  setSaved(true);
                }}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>
      {saved && (
        <p role="status" className="text-sm text-success">
          Textfassung veröffentlicht.
        </p>
      )}
      {query.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Textfassung wird geladen…
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Textfassung konnte nicht geladen werden.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Erneut laden
          </button>
        </p>
      ) : !matchesImage ? (
        <p role="status" className="text-sm text-muted-foreground">
          Bild und Textfassung werden abgeglichen.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              onReloadImage();
              void query.refetch();
            }}
          >
            Aktuellen Plan laden
          </button>
        </p>
      ) : query.data?.text ? (
        <div className="max-w-3xl whitespace-pre-wrap break-words text-sm/7">{query.data.text}</div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Für dieses Bild ist noch keine geprüfte Textfassung hinterlegt.{" "}
          {isAdmin
            ? "Ergänze den vollständigen Inhalt, damit alle Mitarbeiter den Plan lesen können."
            : "Bitte wende dich an die Team-Leitung, wenn du den Inhalt als Text benötigst."}
        </p>
      )}
    </section>
  );
}
