import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { VectorStoreInstancePicker } from "@/components/configuracion/shared/FormControls";

const server = setupServer(
  http.get("*/api/v0/vector-store-instances", () =>
    HttpResponse.json([
      {
        id: "instance-1",
        version: 7,
        name: "Pagos",
        description: "",
        created_at: "",
        created_by: "",
        updated_at: "",
        updated_by: "",
        latest_generation: 2,
        production_generations: [],
      },
    ]),
  ),
  http.get("*/api/v0/vector-store-instances/instance-1/generations", () =>
    HttpResponse.json([{ generation: 2, status: "ready", in_production: false }]),
  ),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("selector del índice construido", () => {
  it("explica la carga inmutable y nombra las opciones como índices", async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <VectorStoreInstancePicker
          instanceId="instance-1"
          onInstanceIdChange={() => undefined}
          generation={2}
          onGenerationChange={() => undefined}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByLabelText("Índice construido")).toBeTruthy();
    expect(
      screen.getByText(/carga inmutable de los documentos asociados a esta configuración/i),
    ).toBeTruthy();
    expect(screen.getByRole("option", { name: "Construir índice al guardar" })).toBeTruthy();
    expect(screen.queryByLabelText("Generación de Vector Store")).toBeNull();
  });
});
