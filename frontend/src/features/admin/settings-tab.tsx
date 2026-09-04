import { ImageOffIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/shared/states";
import { UploadDropzone } from "@/features/provisionierung/upload-dropzone";
import { useObjectUrl, useProvisionierungImage } from "@/features/provisionierung/use-provisionierung";
import { formatSqliteDateTime } from "@/lib/format";

export default function SettingsTab() {
  const image = useProvisionierungImage();
  const url = useObjectUrl(image.data?.blob);

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle>Provisionierung</CardTitle>
          <CardDescription>
            Dieses Bild sehen alle Mitarbeiter unter „Provisionierung“ - z. B. der aktuelle Provisionsplan als Foto oder
            Screenshot.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {image.isPending ? (
            <Skeleton className="aspect-[4/3] w-full rounded-lg" />
          ) : image.isError ? (
            <ErrorState error={image.error} onRetry={() => void image.refetch()} />
          ) : image.data && url ? (
            <figure className="space-y-2">
              <div className="overflow-hidden rounded-lg border bg-muted/30">
                <img src={url} alt="Aktuelles Provisionierungs-Bild" className="mx-auto max-h-80 w-auto object-contain" />
              </div>
              <figcaption className="text-xs text-muted-foreground">
                Aktuelles Bild
                {image.data.updatedAt && ` · Stand ${formatSqliteDateTime(image.data.updatedAt)}`}
              </figcaption>
            </figure>
          ) : (
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
              <ImageOffIcon className="size-5 shrink-0" aria-hidden="true" />
              Noch kein Bild hochgeladen.
            </div>
          )}
          <UploadDropzone label={image.data ? "Bild ersetzen" : "Bild hochladen"} />
        </CardContent>
      </Card>

      <Card className="border-dashed shadow-none">
        <CardHeader>
          <CardTitle className="text-muted-foreground">Weitere Einstellungen</CardTitle>
          <CardDescription>
            Hier ist Platz für Künftiges, z. B. Team-Name oder Feiertagsregeln. Farbschema und Passwort findest du im
            Benutzermenü.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
