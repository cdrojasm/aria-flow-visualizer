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
    watchlistCompareFields: { "blacklist-1": "customer_id" },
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

const watchlist = (id: string, name: string) => ({
  id,
  name,
  description: "",
  list_type: "blacklist",
  active: true,
  element_count: 0,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

const state = () =>
  JSON.parse(screen.getByTestId("watchlist-state").textContent ?? "{}") as ToolPickerFields;

describe("listas negras y blancas", () => {
  it("muestra un campo de comparación por cada lista seleccionada", async () => {
    server.use(
      http.get("*/api/v0/watchlists", () =>
        HttpResponse.json([
          watchlist("blacklist-1", "Documentos"),
          watchlist("blacklist-2", "Correos"),
        ]),
      ),
    );
    render(<Harness />);
    const first = await screen.findByLabelText("Campo de comparación de Documentos");
    expect((first as HTMLSelectElement).value).toBe("customer_id");

    fireEvent.click(screen.getByRole("button", { name: "Correos" }));
    const second = screen.getByLabelText("Campo de comparación de Correos");
    expect((second as HTMLSelectElement).value).toBe("");
    fireEvent.change(second, { target: { value: "customer_id" } });
    expect(state().watchlistCompareFields).toEqual({
      "blacklist-1": "customer_id",
      "blacklist-2": "customer_id",
    });

    fireEvent.click(screen.getByRole("button", { name: "Documentos" }));
    expect(state().watchlistIds).toEqual(["blacklist-2"]);
    expect(state().watchlistCompareFields).toEqual({ "blacklist-2": "customer_id" });
  });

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
      expect(value.watchlistCompareFields).toEqual({});
    });
  });
});
