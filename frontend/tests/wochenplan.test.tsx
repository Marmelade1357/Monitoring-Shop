import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { WeekPicker } from "@/components/shared/week-picker";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HelperDialog } from "@/features/wochenplan/helper-dialog";
import { PlanTable } from "@/features/wochenplan/plan-table";
import { attendance, isUnplanned } from "@/features/wochenplan/plan-utils";
import { usePlanDraft, type PlanChange } from "@/features/wochenplan/use-plan-draft";
import type { PlanDay, PlanPerson, PlanWeek } from "@/features/wochenplan/use-wochenplan";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekSearch } from "@/lib/week-params";

const off = (kind: "roll" | "vacation" | "school"): PlanDay => ({
  kind,
  shiftId: null,
  shiftName: null,
  colorHue: null,
  start: null,
  end: null,
  longStart: null,
  longEnd: null,
  isLong: false,
  isException: false,
  vacation: null,
});
const early: PlanDay = {
  ...off("roll"),
  kind: "shift",
  shiftId: 1,
  shiftName: "Früh",
  colorHue: 70,
  start: "09:30",
  end: "17:30",
  longStart: "09:30",
  longEnd: "18:00",
};
const late: PlanDay = { ...early, shiftId: 2, shiftName: "Spät", start: "12:30", end: "20:30" };
const custom: PlanDay = { ...off("roll"), kind: "custom", start: "12:00", end: "17:00" };
const person = (id: number, name: string, days: (PlanDay | null)[]): PlanPerson => ({
  id,
  name,
  userId: id,
  active: true,
  isHelper: false,
  isTrainee: false,
  baseShiftId: 1,
  missingRollDay: false,
  netMinutes: 2280,
  days,
});
const shift = { longStart: null, longEnd: null, active: true, minStaff: 2 };
const plan: PlanWeek = {
  isoYear: 2027,
  isoWeek: 3,
  dates: ["2027-01-18", "2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22", "2027-01-23"],
  shifts: [
    { ...shift, id: 1, name: "Früh", start: "09:30", end: "17:30", colorHue: 70 },
    { ...shift, id: 2, name: "Spät", start: "12:30", end: "20:30", colorHue: 245 },
  ],
  people: [
    person(1, "Anna", [early, late, early, early, { ...early, isLong: true, end: "18:00" }, off("roll")]),
    person(2, "Ben", [early, late, off("vacation"), null, early, custom]),
  ],
};
const days = describeWeekDays(plan.dates);

function renderTable(editable: boolean) {
  const handlers = {
    onWeekShift: vi.fn(),
    onClearHelper: vi.fn(),
    onDayChange: vi.fn(),
    onLongChange: vi.fn(),
    onVacation: vi.fn(),
  };
  render(<PlanTable plan={plan} days={days} userId={2} editable={editable} {...handlers} />);
  return handlers;
}

describe("Wochenplan", () => {
  it("zählt Anwesende je Tag und Schicht und markiert fehlende Mindestbesetzung", () => {
    const { total, rows } = attendance(plan, days);
    expect(total).toEqual([2, 2, 1, 1, 2, 1]);
    expect(rows.map((r) => [r.label, r.counts])).toEqual([
      ["Früh", [2, 0, 1, 1, 2, 0]],
      ["Spät", [0, 2, 0, 0, 0, 0]],
      ["Sonstige", [0, 0, 0, 0, 0, 1]],
    ]);
    expect(rows[0].understaffed).toEqual([false, true, true, true, false, true]);
    expect(rows[1].understaffed).toEqual([true, false, true, true, true, true]);
    expect(rows[2].understaffed).not.toContain(true);
    // Ohne Mindestbesetzung: ausgeblendet, solange niemand eingetragen ist, und nie rot.
    const middle = {
      ...shift,
      id: 3,
      name: "Mittel",
      start: "11:00",
      end: "19:00",
      colorHue: 160,
      minStaff: 0,
    };
    const labels = (p: PlanWeek) => attendance(p, days).rows.map((r) => r.label);
    const withMiddle = { ...plan, shifts: [...plan.shifts, middle] };
    expect(labels(withMiddle)).toEqual(["Früh", "Spät", "Sonstige"]);
    const clara = person(3, "Clara", [
      { ...early, shiftId: 3, shiftName: "Mittel" },
      null,
      null,
      null,
      null,
      null,
    ]);
    const used = { ...withMiddle, people: [...plan.people, clara] };
    expect(labels(used)).toEqual(["Früh", "Spät", "Mittel", "Sonstige"]);
    expect(attendance(used, days).rows[2].understaffed).not.toContain(true);
    const empty = { ...plan, people: [person(1, "Anna", [null, null, null, null, null, null])] };
    expect(attendance(empty, days).rows.flatMap((r) => r.understaffed)).not.toContain(true);
  });

  it("zählt Azubis nicht mit und behandelt feste Schultage nicht als Planung", () => {
    const trainee = {
      ...person(3, "Azubi", [early, off("school"), late, early, early, null]),
      isTrainee: true,
    };
    const withTrainee = { ...plan, people: [...plan.people, trainee] };
    expect(attendance(withTrainee, days)).toEqual(attendance(plan, days));
    const onlySchool = { ...trainee, days: [null, off("school"), null, null, null, null] };
    expect(isUnplanned({ ...plan, people: [onlySchool] })).toBe(true);
    expect(isUnplanned(plan)).toBe(false);
  });

  it("trägt Urlaub von-bis über die Zelle ein", () => {
    const { onVacation } = renderTable(true);
    fireEvent.click(screen.getByRole("button", { name: /^Anna, Mittwoch/ }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("button", { name: "Schule" })).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: /^Urlaub von/ }));
    fireEvent.change(dialog.getByLabelText("Urlaub bis"), { target: { value: "2027-02-05" } });
    fireEvent.click(dialog.getByRole("button", { name: "Eintragen" }));
    expect(onVacation).toHaveBeenCalledWith(plan.people[0], days[2], {
      start: "2027-01-20",
      end: "2027-02-05",
    });
  });

  it("zeigt Mitarbeitern den Plan ohne Bearbeitung und hebt die eigene Zeile hervor", () => {
    renderTable(false);
    expect(screen.getByText("Ben (du)")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
  });

  it("Admins setzen einen einzelnen Tag über die Zelle", () => {
    const { onDayChange } = renderTable(true);
    fireEvent.click(screen.getByRole("button", { name: /^Anna, Mittwoch/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Spät/ }));
    expect(onDayChange).toHaveBeenCalledWith(plan.people[0], days[2], { kind: "shift", shiftId: 2 });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("trägt eine Aushilfe an einzelnen Tagen ein", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ helpers: [] })))
    );
    const onClose = vi.fn();
    const onAdd = vi
      .fn()
      .mockRejectedValueOnce(new Error("Steht schon im Plan"))
      .mockResolvedValue(undefined);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <HelperDialog plan={plan} days={days} onAdd={onAdd} onClose={onClose} />
      </QueryClientProvider>
    );
    const submit = screen.getByRole("button", { name: "Eintragen" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Elif" } });
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Dienstag/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Freitag/ }));
    fireEvent.click(submit);
    await screen.findByRole("alert");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onAdd.mock.calls[1][0]).toEqual({ name: "Elif", days: [1, 4], shiftId: 1 });
    vi.unstubAllGlobals();
  });

  describe("Entwurf", () => {
    type Request = { url: string; method: string; body: { changes: PlanChange[] } | null };

    function setup() {
      const requests: Request[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          requests.push({
            url,
            method: init?.method ?? "GET",
            body: init?.body ? JSON.parse(init.body as string) : null,
          });
          return new Response(JSON.stringify(plan));
        })
      );
      const onSaved = vi.fn();
      const client = new QueryClient();
      const { result } = renderHook(() => usePlanDraft({ isoYear: 2027, isoWeek: 3 }, onSaved), {
        wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
      });
      return { result, requests, onSaved };
    }
    const roll = (personId: number): PlanChange => ({
      type: "day",
      personId,
      date: "2027-01-20",
      kind: "roll",
    });

    afterEach(() => vi.unstubAllGlobals());

    it("sammelt schnelle Änderungen, nimmt die letzte zurück und speichert erst auf Wunsch", async () => {
      const { result, requests, onSaved } = setup();
      act(() => {
        result.current.change(roll(1));
        result.current.change(roll(2));
      });
      await waitFor(() => expect(result.current.count).toBe(2));
      act(() => result.current.undo());
      await waitFor(() => expect(result.current.count).toBe(1));
      expect(requests.every((r) => r.url.endsWith("/week/preview"))).toBe(true);

      act(() => result.current.save());
      await waitFor(() => expect(onSaved).toHaveBeenCalled());
      expect(requests.at(-1)).toMatchObject({ method: "PUT", body: { changes: [roll(1)] } });
      expect(result.current.isDirty).toBe(false);
    });

    it("verwirft beim Abbrechen auch noch laufende Änderungen", async () => {
      const { result, requests } = setup();
      act(() => {
        result.current.change(roll(1));
        result.current.change(roll(2));
        result.current.discard();
      });
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(result.current.isUpdating).toBe(false);
      expect(result.current).toMatchObject({ count: 0, plan: null });
      expect(requests.some((r) => r.method === "PUT")).toBe(false);
    });
  });

  it("lässt nur im Wochenplan in die Zukunft blättern und nimmt sie nicht auf andere Seiten mit", () => {
    const Search = () => <output aria-label="Suffix">{useWeekSearch()}</output>;
    const view = (upcomingWeeks?: number, url = "/") =>
      render(
        <MemoryRouter initialEntries={[url]}>
          <TooltipProvider>
            <WeekPicker upcomingWeeks={upcomingWeeks} />
            <Search />
          </TooltipProvider>
        </MemoryRouter>
      );
    const next = () => screen.getByRole("button", { name: "Nächste Woche" }) as HTMLButtonElement;
    const { unmount } = view();
    expect(next().disabled).toBe(true);
    unmount();
    const second = view(8);
    expect(next().disabled).toBe(false);
    second.unmount();
    view(undefined, "/?kw=2099-W03");
    expect(next().disabled).toBe(true);
    expect(screen.getByLabelText("Suffix").textContent).toBe("");
  });
});
