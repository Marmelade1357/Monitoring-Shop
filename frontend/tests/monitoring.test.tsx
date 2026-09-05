import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { GoalProgress } from "@/components/shared/goal-progress";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProductTable } from "@/features/wochenmonitoring/product-table";
import { CustomersKpi } from "@/features/wochenmonitoring/customers-kpi";
import type { WeekSummaryItem } from "@/types/api";

const item: WeekSummaryItem = {
  productId: 1,
  key: "test",
  name: "Magenta Test",
  groupName: "Mobilfunk",
  isComputed: false,
  targetQty: 10,
  customerRateGoal: 50,
  dayQuantities: [1, 2, 0, 0, 0, 0],
  sumQty: 3,
  remainingToTarget: 7,
  pctTarget: 0.3,
  customerRate: 60,
  pctCustomerRate: 50 / 60,
};
function Location() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="Adresse">{location.search}</output>
      <button onClick={() => navigate(-1)}>Zurück</button>
    </>
  );
}

describe("Wochenmonitoring", () => {
  it("Übererfüllung bleibt semantisch innerhalb des ARIA-Wertebereichs", () => {
    render(<GoalProgress pct={1.5} />);
    const progress = screen.getByRole("progressbar");
    expect(progress.getAttribute("aria-valuenow")).toBe("100");
    expect(progress.getAttribute("aria-valuetext")).toBe("150 % des Wochenziels");
  });
  it("Produktdetails behalten die Woche und unterstützen Browser-Zurück", () => {
    render(
      <MemoryRouter initialEntries={["/wochenmonitoring?kw=2026-W35"]}>
        <TooltipProvider>
          <ProductTable
            groups={[{ name: "Mobilfunk", items: [item] }]}
            days={[]}
            sort={{ key: "order", dir: "asc" }}
            onSort={vi.fn()}
          />
          <Location />
        </TooltipProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Details zu Magenta Test" }));
    expect(screen.getByLabelText("Adresse").textContent).toBe("?kw=2026-W35&produkt=1");
    expect(
      screen.getByRole("button", { name: "Details zu Magenta Test" }).getAttribute("aria-expanded")
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Zurück" }));
    expect(screen.getByLabelText("Adresse").textContent).toBe("?kw=2026-W35");
  });
  it("behält Kundenentwurf und Popover bei einem Speicherfehler", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Netzwerkfehler"));
    render(<CustomersKpi value={12} loading={false} editable onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Kundenanzahl dieser Woche ändern" }));
    const input = screen.getByLabelText("Kunden in dieser Woche") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Netzwerkfehler");
    expect(input.value).toBe("24");
    expect(save).toHaveBeenCalledWith(24);
  });
});
