import { useState } from "react";
import { ImageOffIcon, ImageUpIcon, MaximizeIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { useAuth } from "@/hooks/use-auth";
import { formatSqliteDateTime } from "@/lib/format";
import { ImageZoomDialog } from "./image-zoom-dialog";
import { UploadDropzone } from "./upload-dropzone";
import { PlanText } from "./plan-text";
import { useObjectUrl, useProvisionierungImage } from "./use-provisionierung";

/** Bild-Upload für Admins - vom Viewer aus, ohne Umweg über Admin > Einstellungen. */
function ReplaceDialog({ hasImage }: { hasImage: boolean }) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!uploading) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <ImageUpIcon data-icon="inline-start" />
          {hasImage ? "Bild ersetzen" : "Bild hochladen"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!uploading}>
        <DialogHeader>
          <DialogTitle>{hasImage ? "Bild ersetzen" : "Bild hochladen"}</DialogTitle>
          <DialogDescription>
            Wähle ein Bild und prüfe die Vorschau. Nach dem Veröffentlichen sehen alle Mitarbeiter die neue
            Version.
          </DialogDescription>
        </DialogHeader>
        <UploadDropzone
          label={hasImage ? "Neues Bild wählen" : "Bild wählen"}
          onUploaded={() => setOpen(false)}
          onUploadingChange={setUploading}
        />
      </DialogContent>
    </Dialog>
  );
}

export default function ProvisionierungPage() {
  const { user } = useAuth();
  const image = useProvisionierungImage();
  const url = useObjectUrl(image.data?.blob);
  const [zoomOpen, setZoomOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const stand = image.data?.updatedAt ? `Stand ${formatSqliteDateTime(image.data.updatedAt)}` : null;

  return (
    <div className="page-stack">
      <PageHeader
        description="Der aktuelle Provisionsplan, hochgeladen von der Team-Leitung."
        actions={isAdmin ? <ReplaceDialog hasImage={!!image.data} /> : undefined}
        className="mb-0"
      />

      {image.isPending ? (
        <Skeleton className="aspect-[4/3] w-full rounded-xl md:aspect-[16/9]" />
      ) : image.isError && !image.data ? (
        <ErrorState error={image.error} onRetry={() => void image.refetch()} />
      ) : image.data && url ? (
        <figure className="space-y-3">
          <figcaption className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">{stand ?? "Aktueller Provisionsplan"}</span>
            <Button variant="outline" onClick={() => setZoomOpen(true)}>
              <MaximizeIcon /> Vollbild & Zoom
            </Button>
          </figcaption>
          {image.isError && (
            <p role="alert" className="text-sm text-destructive">
              Aktualisierung fehlgeschlagen. Angezeigt wird der zuletzt geladene Plan.{" "}
              <button type="button" className="underline" onClick={() => void image.refetch()}>
                Erneut laden
              </button>
            </p>
          )}
          {/* Klick öffnet die Vollbild-Ansicht; als Button, damit es auch per Tastatur geht. */}
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border bg-muted/30 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <img
              src={url}
              alt="Provisionierungsplan"
              loading="lazy"
              className="mx-auto max-h-[70dvh] w-auto object-contain"
            />
            <span className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-lg bg-background/90 px-2.5 py-1.5 text-xs font-medium shadow-sm ring-1 ring-border transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 md:opacity-0">
              <MaximizeIcon className="size-3.5" aria-hidden="true" />
              Vollbild
            </span>
          </button>
          <p className="text-sm text-muted-foreground">
            Bild öffnen, um Details zu vergrößern. In der Vollbildansicht stehen Zoomtasten und Zurücksetzen
            bereit.
          </p>
        </figure>
      ) : (
        <EmptyState
          icon={<ImageOffIcon />}
          title="Noch kein Bild hochgeladen"
          description={
            isAdmin
              ? "Lade den aktuellen Provisionsplan hoch - alle Mitarbeiter sehen ihn dann hier."
              : "Sobald ein Admin den Provisionsplan hochlädt, erscheint er hier."
          }
          action={isAdmin ? <ReplaceDialog hasImage={false} /> : undefined}
        />
      )}

      {image.data && (
        <PlanText
          isAdmin={isAdmin}
          displayedImageHash={image.data.imageHash}
          onReloadImage={() => void image.refetch()}
        />
      )}
      {url && (
        <ImageZoomDialog
          src={url}
          alt="Provisionierungsplan"
          open={zoomOpen}
          onOpenChange={setZoomOpen}
          caption={stand ?? undefined}
        />
      )}
    </div>
  );
}
