import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { api, setToken } from "@/lib/api";
import { useEntryMutations, weekKeys } from "@/features/absaetze/use-absaetze";
import type { HistoryResponse } from "@/types/api";

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
const week = { isoYear: 2026, isoWeek: 36 };
const history: HistoryResponse = {
  ...week,
  dates: ["2026-08-31"],
  items: [
    {
      productId: 1,
      name: "Test",
      groupName: "Test",
      isComputed: false,
      total: 0,
      dayQuantities: [0, 0, 0, 0, 0, 0],
      ownDayQuantities: [0, 0, 0, 0, 0, 0],
    },
  ],
};

describe("Geordnete Speicherung", () => {
  it("sendet Folgewerte in Reihenfolge und schreibt erst bestätigte Werte in den Cache", async () => {
    setToken("test-session");
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(weekKeys.history(week), history);
    let finishFirst!: (value: unknown) => void;
    const put = vi
      .spyOn(api, "put")
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = resolve;
          })
      )
      .mockResolvedValueOnce({
        date: "2026-08-31",
        changed: [{ productId: 1, quantity: 5, ownQuantity: 5, teamQuantity: 5 }],
      });
    const { result } = renderHook(() => useEntryMutations(week), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    let first!: Promise<unknown>;
    let second!: Promise<unknown>;
    act(() => {
      first = result.current.setQuantity.mutateAsync({ productId: 1, dayIndex: 0, quantity: 3 });
      second = result.current.setQuantity.mutateAsync({ productId: 1, dayIndex: 0, quantity: 5 });
    });
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(client.getQueryData<HistoryResponse>(weekKeys.history(week))?.items[0].total).toBe(0);
    await act(async () => {
      finishFirst({
        date: "2026-08-31",
        changed: [{ productId: 1, quantity: 3, ownQuantity: 3, teamQuantity: 3 }],
      });
      await Promise.all([first, second]);
    });
    expect(put.mock.calls.map((call) => (call[1] as { quantity: number }).quantity)).toEqual([3, 5]);
    expect(client.getQueryData<HistoryResponse>(weekKeys.history(week))?.items[0].ownTotal).toBe(5);
  });
  it("ein Fehler rollt keine unabhängigen bestätigten Daten zurück", async () => {
    setToken("test-session");
    const client = new QueryClient();
    client.setQueryData(weekKeys.history(week), history);
    vi.spyOn(api, "put").mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useEntryMutations(week), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await act(async () => {
      await result.current.setQuantity
        .mutateAsync({ productId: 1, dayIndex: 0, quantity: 3 })
        .catch(() => {});
    });
    expect(client.getQueryData(weekKeys.history(week))).toEqual(history);
  });
});
