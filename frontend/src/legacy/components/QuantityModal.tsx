import { FormEvent, useState } from "react";

// Eigener Dialog zum Korrigieren einer Menge statt window.prompt() - siehe ConfirmModal.tsx
// für den Grund (funktioniert auf manchen Handys/als installierte PWA nicht zuverlässig).
export default function QuantityModal({
  title,
  hint,
  initialValue,
  onSubmit,
  onCancel,
}: {
  title: string;
  hint?: string;
  initialValue: number;
  onSubmit: (value: number) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(String(initialValue));

  function submit(e: FormEvent) {
    e.preventDefault();
    const quantity = Math.max(0, Math.round(Number(value) || 0));
    onSubmit(quantity);
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={submit}>
          <p style={{ margin: 0, whiteSpace: "pre-line" }}>{title}</p>
          {hint && (
            <p className="muted" style={{ marginTop: 6 }}>
              {hint}
            </p>
          )}
          <input
            type="number"
            inputMode="numeric"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            style={{ marginTop: 10 }}
          />
          <div className="modal-actions">
            <button className="btn btn-secondary" type="button" onClick={onCancel}>
              Abbrechen
            </button>
            <button className="btn btn-primary" style={{ marginTop: 0 }} type="submit">
              Speichern
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
