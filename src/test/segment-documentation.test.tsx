import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { SegmentDocumentationSection } from "@/components/configuracion/SegmentDocumentationSection";
import { defaultDocumentationConfig, type DocumentationConfig } from "@/data/configs";

vi.mock("@/hooks/useVariableCatalog", () => ({ useVariableCatalog: () => ({ variables: [] }) }));

describe("documentation strategy", () => {
  it("renders only the selected editor and preserves both prompt values when switching", async () => {
    const user = userEvent.setup();
    let value: DocumentationConfig = {
      ...defaultDocumentationConfig(),
      template: "Plantilla guardada",
      agentPrompt: "Agente guardado",
    };
    const queryClient = new QueryClient();
    const onChange = vi.fn((next: DocumentationConfig) => {
      value = next;
      rerender(
        <QueryClientProvider client={queryClient}>
          <SegmentDocumentationSection value={value} onChange={onChange} extraVariables={[]} />
        </QueryClientProvider>,
      );
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SegmentDocumentationSection value={value} onChange={onChange} extraVariables={[]} />
      </QueryClientProvider>,
    );

    expect(screen.getByPlaceholderText(/Alerta clasificada/)).toHaveValue("Plantilla guardada");
    expect(screen.queryByText("Agente de documentación")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Agente" }));
    expect(screen.getByPlaceholderText(/Redacta un resumen/)).toHaveValue("Agente guardado");
    expect(screen.queryByText("Plantilla estática")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Plantilla" }));
    expect(screen.getByPlaceholderText(/Alerta clasificada/)).toHaveValue("Plantilla guardada");
  });
});
