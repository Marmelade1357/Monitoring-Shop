import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ImagePlusIcon, UploadIcon } from "lucide-react";
import { cn } from "cn";
import { Spinner } from "@/components/ui/spinner";
import { PROVISIONIERUNG_ACCEPT, useUploadProvisionierung, validateProvisionierungFile } from "./use-provisionierung";

interface UploadDropzoneProps {
  /** Text der Hauptzeile, z. B. "Bild ersetzen" statt "Bild hochladen". */
  label?: string;
  compact?: boolean;
  className?: string;
  onUploaded?: () => void;
}

/**
 * Drag-&-Drop-Fläche + Klick-Auswahl für das Provisionierungs-Bild.
 * Prüft Typ/Größe client-seitig, zeigt Fortschritt (Spinner) und meldet Erfolg per Toast.
 */
export function UploadDropzone({ label = "Bild hochladen", compact, className, onUploaded }: UploadDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = useUploadProvisionierung();

  function handleFile(file: File | undefined) {
    if (!file) return;
    const problem = validateProvisionierungFile(file);
    setError(problem);
    if (problem) return;
    upload.mutate(file, { onSuccess: onUploaded });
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
          {upload.isPending ? <Spinner className="size-5" /> : dragging ? <UploadIcon className="size-5" /> : <ImagePlusIcon className="size-5" />}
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
          ref={inputRef}
          id={inputId}
          type="file"
          accept={PROVISIONIERUNG_ACCEPT}
          onChange={onChange}
          disabled={upload.isPending}
          className="sr-only"
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
