import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ResolutionMethodsPanel } from "@/components/configuracion/ResolutionMethodsPanel";
import {
  MagicPromptButton,
  enabledToolNames,
} from "@/components/configuracion/shared/MagicPromptButton";

const generatePrompt = vi.fn(async () => ({ prompt: "Analiza {monto}", variables: ["monto"] }));
vi.mock("@/lib/api/promptGeneration.functions", () => ({
  generatePrompt: (...args: unknown[]) => generatePrompt(...(args as [])),
}));
const createResolutionMethod = vi.fn(async () => ({}));
vi.mock("@/lib/api/resolutionMethod.functions", () => ({
  listResolutionMethods: async () => [],
  createResolutionMethod: (...args: unknown[]) => createResolutionMethod(...(args as [])),
  updateResolutionMethod: vi.fn(),
  deleteResolutionMethod: vi.fn(),
}));

describe("botón de generación de prompts", () => {
  it("envía las variables y herramientas activas y permite deshacer", async () => {
    const onGenerated = vi.fn();
    render(
      <MagicPromptButton
        step="Detector"
        prompt="anterior"
        variables={["monto", "canal"]}
        tools={enabledToolNames({ calculatorEnabled: true, watchlistEnabled: false })}
        onGenerated={onGenerated}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Generar prompt con IA: Detector" }));

    expect(generatePrompt).toHaveBeenCalledWith({
      data: expect.objectContaining({
        variables: ["monto", "canal"],
        tools: ["Calculadora"],
        currentPrompt: "anterior",
      }),
    });
    expect(onGenerated).toHaveBeenCalledWith("Analiza {monto}", ["monto"]);
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(onGenerated).toHaveBeenLastCalledWith("anterior", []);
  });
});

describe("pestaña Métodos de resolución", () => {
  it("crea un método con descripción y campos JSON", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResolutionMethodsPanel />
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Nuevo método" }));
    await userEvent.type(screen.getByLabelText("Nombre"), "Voicebot");
    await userEvent.type(screen.getByLabelText("Descripción"), "Llama al cliente");
    await userEvent.click(screen.getByRole("button", { name: "+ Agregar campo" }));
    await userEvent.type(screen.getByLabelText("Nombre del campo 1"), "phone");
    await userEvent.click(screen.getByRole("button", { name: "Guardar método" }));

    await waitFor(() =>
      expect(createResolutionMethod).toHaveBeenCalledWith({
        data: {
          value: "Voicebot",
          resolutionTag: "scale_to_analyst",
          description: "Llama al cliente",
          parameters: [{ name: "phone", type: "string", description: "", required: false }],
        },
      }),
    );
  });
});
