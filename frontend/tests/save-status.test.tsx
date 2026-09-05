import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { SaveStatus } from "@/components/shared/save-status";

describe("Speicherbestätigung", () => {
  it("zeigt nach einer fehlgeschlagenen Mutation niemals Gespeichert", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SaveStatus />
      </QueryClientProvider>
    );
    const mutation = client.getMutationCache().build(client, {
      mutationKey: ["entries", 2026, 36],
      mutationFn: async () => {
        throw new Error("offline");
      },
    });
    await act(async () => {
      await mutation.execute(undefined).catch(() => {});
    });
    expect(screen.getByRole("status").textContent).toBe("Nicht alles gespeichert");
    expect(screen.queryByText("Gespeichert")).toBeNull();
  });
});
