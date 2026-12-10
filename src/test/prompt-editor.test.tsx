import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PromptEditor } from "@/components/configuracion/shared/PromptEditor";

describe("PromptEditor", () => {
  it("highlights variables without changing the text metrics", () => {
    render(<PromptEditor value="antes {campo} después" onChange={() => undefined} />);

    const highlight = screen.getByText("{campo}");
    const pre = highlight.closest("pre");
    const textarea = screen.getByRole("textbox");

    expect(highlight).toHaveClass("bg-primary/10");
    expect(highlight).not.toHaveClass("font-medium");
    expect(highlight).not.toHaveClass("px-0.5");
    expect(pre).toHaveClass("overflow-y-auto");
    expect(pre).toHaveStyle({ scrollbarGutter: "stable" });
    expect(textarea).toHaveStyle({ scrollbarGutter: "stable" });
  });
});
