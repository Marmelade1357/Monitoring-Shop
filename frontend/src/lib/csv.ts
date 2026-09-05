/** Zelle für CSV mit Semikolon-Trenner (deutsches Excel) absichern. */
function escapeCell(value: string | number): string {
  const s = String(value);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV-Text mit BOM (damit Excel UTF-8 erkennt) erzeugen und als Datei herunterladen. */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const text = "\uFEFF" + rows.map((r) => r.map(escapeCell).join(";")).join("\r\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
