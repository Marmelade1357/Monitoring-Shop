// Eigener Bestätigungs-Dialog statt window.confirm()/window.alert() - diese native
// Browser-Dialoge funktionieren auf manchen Handys nicht zuverlässig, insbesondere wenn
// die App als installierte PWA (Startbildschirm-App, "standalone") läuft (z.B. iOS Safari
// zeigt dort window.confirm/alert/prompt teils gar nicht an).
export default function ConfirmModal({
  message,
  confirmLabel = "Bestätigen",
  danger = false,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <p style={{ margin: 0, whiteSpace: "pre-line" }}>{message}</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" type="button" onClick={onCancel}>
            Abbrechen
          </button>
          <button
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            style={{ marginTop: 0 }}
            type="button"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
