import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { defaultToolPickerFields, type ToolPickerFields } from "@/data/configs";
import { AgentToolsFields } from "@/components/configuracion/shared/FormControls";

const server = setupServer(http.get("*/api/v0/watchlists", () => HttpResponse.json([])));

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function Harness() {
  const [value, setValue] = useState<ToolPickerFields>({
    ...defaultToolPickerFields(),
    watchlistEnabled: true,
    watchlistIds: ["blacklist-1"],
    watchlistCompareField: "customer_id",
  });

  return (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AgentToolsFields
        value={value}
        onChange={(patch) => setValue({ ...value, ...patch })}
        pool={["customer_id"]}
      />
      <output data-testid="watchlist-state">{JSON.stringify(value)}</output>
    </QueryClientProvider>
  );
}

describe("listas negras y blancas", () => {
  it("apaga el interruptor y limpia su selección en un solo cambio", async () => {
    render(<Harness />);
    await screen.findByText("Listas negras y blancas");
    const toggle = screen.getAllByRole("switch")[0];
    fireEvent.click(toggle);

    await waitFor(() => {
      const value = JSON.parse(
        screen.getByTestId("watchlist-state").textContent ?? "{}",
      ) as ToolPickerFields;
      expect(value.watchlistEnabled).toBe(false);
      expect(value.watchlistIds).toEqual([]);
      expect(value.watchlistCompareField).toBeNull();
    });
  });
});
