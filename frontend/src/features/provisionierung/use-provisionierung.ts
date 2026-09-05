import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError, errorMessage } from "@/lib/api";

export const provisionierungKey = ["provisionierung"] as const;

export interface ProvisionierungImage {
  blob: Blob;
  /** SQLite-Zeitstempel (UTC) des letzten Uploads, falls das Backend ihn liefert. */
  updatedAt: string | null;
  imageHash: string | null;
}

export const PROVISIONIERUNG_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
export const PROVISIONIERUNG_MAX_BYTES = 8 * 1024 * 1024;

/** Aktuelles Provisionierungs-Bild; `null`, wenn noch keins hochgeladen wurde. */
export function useProvisionierungImage() {
  return useQuery({
    queryKey: provisionierungKey,
    queryFn: async (): Promise<ProvisionierungImage | null> => {
      try {
        return await api.getBlob("/provisionierung");
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Objekt-URL zu einem Blob, wird beim Wechsel/Unmount wieder freigegeben. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

/** Prüft Typ und Größe vor dem Upload - liefert eine Fehlermeldung oder null. */
export function validateProvisionierungFile(file: File): string | null {
  if (!PROVISIONIERUNG_ACCEPT.split(",").includes(file.type))
    return "Nur PNG, JPEG, WEBP oder GIF sind erlaubt.";
  if (file.size > PROVISIONIERUNG_MAX_BYTES) return "Die Datei ist größer als 8 MB.";
  return null;
}

export function useUploadProvisionierung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => api.putBlob("/admin/provisionierung", file),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: provisionierungKey });
      toast.success("Bild gespeichert", { description: "Alle Mitarbeiter sehen jetzt die neue Version." });
    },
    onError: (err) => toast.error("Hochladen fehlgeschlagen", { description: errorMessage(err) }),
  });
}
