import { useId, useState, type ChangeEvent, type DragEvent } from "react";
import { ImagePlusIcon, UploadIcon } from "lucide-react";
import { cn } from "cn";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import {
  PROVISIONIERUNG_ACCEPT,
  useObjectUrl,
  useUploadProvisionierung,
  validateProvisionierungFile,
} from "./use-provisionierung";

interface UploadDropzoneProps {
  /** Text der Hauptzeile, z. B. "Bild ersetzen" statt "Bild hochladen". */
  label?: string;
  compact?: boolean;
  className?: string;
  onUploaded?: () => void;
  onUploadingChange?: (uploading: boolean) => void;
}

/**
 * Drag-&-Drop-Fläche + Klick-Auswahl für das Provisionierungs-Bild.
 * Prüft Typ/Größe client-seitig, zeigt Fortschritt (Spinner) und meldet Erfolg per Toast.
 */
export function UploadDropzone({
  label = "Bild hochladen",
  compact,
  className,
  onUploaded,
  onUploadingChange,
}: UploadDropzoneProps) {
  const inputId = useId();
  const [selected, setSelected] = useState<File | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const preview = useObjectUrl(selected);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = useUploadProvisionierung();

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (upload.isPending) return;
    const problem = validateProvisionierungFile(file);
    setError(problem);
    if (problem) return;
    upload.reset();
    setPreviewReady(false);
    setSelected(file);
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    handleFile(e.target.files?.[0]);
    e.target.value = "";
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  }

  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center transition-colors",
          "hover:border-primary/50 hover:bg-primary/5 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
          dragging ? "border-primary bg-primary/10" : "border-border bg-muted/30",
          compact ? "px-4 py-4" : "px-6 py-10",
          upload.isPending && "pointer-events-none opacity-70"
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          {upload.isPending ? (
            <Spinner className="size-5" />
          ) : dragging ? (
            <UploadIcon className="size-5" />
          ) : (
            <ImagePlusIcon className="size-5" />
          )}
        </span>
        <span className="text-sm font-medium">
          {upload.isPending ? "Wird hochgeladen…" : dragging ? "Jetzt loslassen" : label}
        </span>
        {!compact && (
          <span className="text-xs text-muted-foreground">
            Datei hierher ziehen oder klicken · PNG, JPEG, WEBP oder GIF · max. 8 MB
          </span>
        )}
        <input
          id={inputId}
          type="file"
          accept={PROVISIONIERUNG_ACCEPT}
          onChange={onChange}
          disabled={upload.isPending}
          className="sr-only"
        />
      </label>
      {selected && preview && (
        <div className="mt-4 space-y-4">
          <figure className="rounded-lg border bg-muted/20 p-3">
            <img
              src={preview}
              onLoad={() => setPreviewReady(true)}
              onError={() => {
                setPreviewReady(false);
                setError("Das Bild konnte nicht gelesen werden. Bitte eine andere Datei auswählen.");
              }}
              alt="Vorschau des ausgewählten Provisionsplans"
              className="mx-auto max-h-64 max-w-full object-contain"
            />
            <figcaption className="mt-3 break-all text-sm text-muted-foreground">
              {selected.name} · {(selected.size / 1024 / 1024).toFixed(1)} MB
            </figcaption>
          </figure>
          <p className="text-sm text-muted-foreground">
            Prüfe die Vorschau. Erst mit „Plan veröffentlichen“ wird das bisherige Bild für alle Mitarbeiter
            ersetzt.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={upload.isPending}
              onClick={() => {
                setSelected(null);
                upload.reset();
                setError(null);
              }}
            >
              Verwerfen
            </Button>
            <Button
              disabled={upload.isPending || !previewReady || !!error}
              onClick={() => {
                onUploadingChange?.(true);
                upload.mutate(selected, {
                  onSuccess: () => {
                    setSelected(null);
                    onUploadingChange?.(false);
                    onUploaded?.();
                  },
                  onError: () => onUploadingChange?.(false),
                });
              }}
            >
              {upload.isPending && <Spinner />}
              {upload.isPending
                ? "Wird veröffentlicht…"
                : upload.isError
                  ? "Erneut veröffentlichen"
                  : "Plan veröffentlichen"}
            </Button>
          </div>
          {upload.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              Das Bild wird übertragen. Bitte diesen Dialog geöffnet lassen.
            </p>
          )}
        </div>
      )}
      {(error || upload.isError) && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error ||
            `${errorMessage(upload.error, "Hochladen fehlgeschlagen.")} Deine Auswahl bleibt für einen erneuten Versuch erhalten.`}
        </p>
      )}
    </div>
  );
}
