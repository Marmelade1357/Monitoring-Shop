import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NumberCell } from "@/components/shared/number-cell";

describe("Zahleneingabe", () => {
  it("behält Ziffern und speichert Enter + Blur nur einmal", async () => {
    const commit = vi.fn();
    render(<NumberCell value={2} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    const user = userEvent.setup();
    await user.click(input);
    await user.clear(input);
    await user.type(input, "12");
    expect(input.value).toBe("12");
    await user.keyboard("{Enter}{Tab}");
    expect(commit.mock.calls).toEqual([[12]]);
  });
  it("Escape verwirft den Entwurf ohne Speicheraufruf", async () => {
    const commit = vi.fn();
    render(<NumberCell value={2} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    const user = userEvent.setup();
    await user.click(input);
    await user.clear(input);
    await user.type(input, "7");
    await user.keyboard("{Escape}");
    expect(input.value).toBe("2");
    expect(commit).not.toHaveBeenCalled();
  });
  it("schnelle Pfeiltasten bauen auf der aktuellen Eingabe auf", () => {
    const commit = vi.fn();
    render(<NumberCell value={2} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(commit.mock.calls).toEqual([[3], [4]]);
  });
  it("überschreibt bearbeiteten Text nicht durch Live-Daten", () => {
    const commit = vi.fn();
    const { rerender } = render(<NumberCell value={2} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "7" } });
    rerender(<NumberCell value={4} onCommit={commit} ariaLabel="Produkt Montag" />);
    expect(input.value).toBe("7");
    fireEvent.blur(input);
    expect(commit).toHaveBeenCalledWith(7);
  });
  it("behält fehlgeschlagene Werte und bietet Wiederholen", () => {
    const commit = vi.fn();
    const { rerender } = render(<NumberCell value={2} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.blur(input);
    rerender(<NumberCell value={2} status="error" onCommit={commit} ariaLabel="Produkt Montag" />);
    expect(input.value).toBe("7");
    fireEvent.click(screen.getByRole("button", { name: /erneut speichern/ }));
    expect(commit.mock.calls).toEqual([[7], [7]]);
  });
  it("verhindert ungenau darstellbare Ganzzahlen", () => {
    const commit = vi.fn();
    render(<NumberCell value={0} onCommit={commit} ariaLabel="Produkt Montag" />);
    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "99999999999999999999" } });
    fireEvent.blur(input);
    expect(commit).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });
});
