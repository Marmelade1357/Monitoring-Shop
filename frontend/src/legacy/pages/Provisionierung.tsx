import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Zeigt das vom Admin hochgeladene Provisionierungs-Bild an (für alle eingeloggten
// Nutzer). Der Upload selbst läuft über Admin > Einstellungen.
export default function Provisionierung() {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let url: string | null = null;
    setLoading(true);
    setMissing(false);
    api
      .getBlob("/provisionierung")
      .then(({ blob }) => {
        url = URL.createObjectURL(blob);
        setImgUrl(url);
      })
      .catch(() => setMissing(true))
      .finally(() => setLoading(false));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <div className="page">
      {loading && <div className="muted">Lädt…</div>}
      {!loading && missing && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Noch kein Bild hochgeladen. Ein Admin kann es unter „Admin“ → „Einstellungen“ hinzufügen.
          </p>
        </div>
      )}
      {!loading && imgUrl && (
        <div className="card provisionierung-card">
          <img src={imgUrl} alt="Provisionierungsplan" />
        </div>
      )}
    </div>
  );
}
