import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { classificationMetricsTab } from "@/components/testing/classificationMetricsTab";
import { RunDetailTabs } from "@/components/testing/RunDetailTabs";

describe("test run detail", () => {
  it("shows classification metrics in a top-level tab only when metrics exist", () => {
    const metrics = {
      per_class: {},
      macro_precision: 0,
      macro_recall: 0,
      macro_f1: 0,
      confusion_matrix: {},
      total: 0,
    };
    const tab = classificationMetricsTab(metrics, null);
    render(
      <RunDetailTabs
        tabs={[
          { key: "cases", label: "Avance de casos", content: <p>Casos</p> },
          { key: "durations", label: "Tiempos de ejecución", content: <p>Tiempos</p> },
          ...(tab ? [tab] : []),
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Resultados de clasificación" }));
    expect(screen.getByRole("tabpanel", { name: "Resultados de clasificación" })).toBeVisible();
    expect(screen.getByText("Modelo vs. Analista")).toBeInTheDocument();

    expect(classificationMetricsTab(null, null)).toBeNull();
  });
});
