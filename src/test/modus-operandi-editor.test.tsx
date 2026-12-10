import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModusOperandiEditor } from "@/components/agent/ModusOperandiEditor";

const draft = {
  title: "Soporte remoto",
  narrative: "Llamada que pide instalar una app.",
  taxonomy_library_id: "tax-1",
  evolved_variables: ["canal", "dispositivo"],
  playbook: {
    strategy: "Validar por voicebot.",
    resolution: { resolution_tag: "send_to_voicebot", resolution_method_id: null },
    if_no_voicebot: { resolution_tag: "scale_to_analyst", resolution_method_id: null },
    if_no_analyst: { resolution_tag: "block_soft", resolution_method_id: null },
  },
};
const taxonomies = [
  { id: "tax-1", name: "Toma de control" },
  { id: "tax-2", name: "Ingeniería social" },
];

function setup() {
  const onSave = vi.fn();
  render(
    <ModusOperandiEditor
      draft={draft}
      taxonomies={taxonomies}
      saving={false}
      error=""
      onSave={onSave}
      onCancel={() => undefined}
    />,
  );
  return onSave;
}

describe("ModusOperandiEditor", () => {
  it("cannot save until something changes", () => {
    setup();
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  });

  it("sends only the edited fields", () => {
    const onSave = setup();
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Soporte remoto v2" } });
    fireEvent.change(screen.getByLabelText("Taxonomía"), { target: { value: "tax-2" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(onSave).toHaveBeenCalledWith({
      title: "Soporte remoto v2",
      taxonomy_library_id: "tax-2",
    });
  });

  it("sends the whole playbook when one fallback changes", () => {
    const onSave = setup();
    fireEvent.change(screen.getByLabelText("Si no hay analista"), {
      target: { value: "block_hard" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    const sent = onSave.mock.calls[0][0] as { playbook: Record<string, unknown> };
    expect(Object.keys(sent)).toEqual(["playbook"]);
    expect(sent.playbook).toMatchObject({
      strategy: "Validar por voicebot.",
      if_no_analyst: { resolution_tag: "block_hard", resolution_method_id: null },
    });
  });
});
