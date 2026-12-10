import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { OutputLabelsInput } from "@/components/configuracion/shared/OutputLabelsInput";

function Harness() {
  const [labels, setLabels] = useState(["fraude", "legítima"]);
  return (
    <>
      <OutputLabelsInput labels={labels} onChange={setLabels} placeholder="Etiquetas" />
      <output data-testid="labels">{JSON.stringify(labels)}</output>
    </>
  );
}

describe("output labels input", () => {
  it("keeps punctuation while typing and normalizes the list on blur", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("textbox");

    await user.clear(input);
    await user.type(input, "fraude, legítima");
    expect(input).toHaveValue("fraude, legítima");
    expect(screen.getByTestId("labels")).toHaveTextContent('["fraude","legítima"]');

    await user.tab();
    expect(screen.getByTestId("labels")).toHaveTextContent('["fraude","legítima"]');
  });
});
