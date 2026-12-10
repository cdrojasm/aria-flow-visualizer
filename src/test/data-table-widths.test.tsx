import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataTable } from "@/components/ui/DataTable";

describe("DataTable column width limits", () => {
  it("applies a configured maximum width to its header and cells", () => {
    render(
      <DataTable
        storageKey="test-bounded-columns"
        columns={[
          {
            key: "description",
            label: "Descripción",
            minWidth: 120,
            maxWidth: 280,
            render: (row: { description: string }) => (
              <span title={row.description}>{row.description}</span>
            ),
          },
        ]}
        rows={[{ description: "Texto largo de base de conocimiento" }]}
        rowKey={(row) => row.description}
      />,
    );

    expect(screen.getByRole("columnheader", { name: /Descripción/ })).toHaveStyle({
      maxWidth: "280px",
    });
    expect(screen.getByRole("cell")).toHaveStyle({ maxWidth: "280px" });
  });
});
