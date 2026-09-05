import { describe, expect, it } from "vitest";
import { readEntryDrafts, updateEntryDrafts, settleEntryDraft } from "@/features/absaetze/entry-drafts";

describe("Erfassungsentwürfe", () => {
  it("alte Antworten dürfen neuere Eingaben weder löschen noch als Fehler markieren", () => {
    const key = "draft-order";
    updateEntryDrafts(key, () => ({
      "1:0": { productId: 1, dayIndex: 0, quantity: 5, revision: 2, status: "saving" },
    }));
    settleEntryDraft(key, "1:0", 1);
    settleEntryDraft(key, "1:0", 1, "Alte Antwort");
    expect(readEntryDrafts(key)["1:0"].quantity).toBe(5);
    expect(readEntryDrafts(key)["1:0"].status).toBe("saving");
    settleEntryDraft(key, "1:0", 2);
    expect(readEntryDrafts(key)).toEqual({});
  });
  it("Fehler behalten Entwurf und werden erst nach Bestätigung entfernt", () => {
    const key = "draft-error";
    updateEntryDrafts(key, () => ({
      "1:0": { productId: 1, dayIndex: 0, quantity: 5, revision: 1, status: "saving" },
    }));
    settleEntryDraft(key, "1:0", 1, "Nicht verbunden");
    expect(readEntryDrafts(key)["1:0"]).toMatchObject({ quantity: 5, status: "error" });
    expect(JSON.parse(sessionStorage.getItem(key)!)["1:0"].quantity).toBe(5);
  });
  it("wiederhergestellte ausstehende Werte brauchen eine bewusste Bestätigung", () => {
    const key = "draft-restored";
    sessionStorage.setItem(
      key,
      JSON.stringify({ "1:0": { productId: 1, dayIndex: 0, quantity: 5, revision: 1, status: "saving" } })
    );
    expect(readEntryDrafts(key)["1:0"].status).toBe("error");
    expect(readEntryDrafts("other-user")).toEqual({});
  });
});
