import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { JsonTree } from "@/components/testing/JsonTree";
import { TooltipProvider } from "@/components/ui/tooltip";

describe("long values in test run details", () => {
  it("truncates a 520-character value, exposes the full value, and copies it", async () => {
    const longValue = "x".repeat(520);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <TooltipProvider>
        <JsonTree value={longValue} label="mensaje" />
      </TooltipProvider>,
    );

    const displayedValue = screen.getByTitle(longValue);
    expect(displayedValue).toHaveClass("truncate");

    fireEvent.click(screen.getByRole("button", { name: "Copiar valor completo" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(longValue));
  });
});
