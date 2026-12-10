import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeployRequestsPanel } from "@/components/configuracion/DeployRequestsPanel";
import type { ConfigurationDeployRequest } from "@/lib/api/configurations.functions";
import type { TestRunResponse } from "@/lib/api/testing.functions";

vi.mock("@/lib/api/testing.functions", () => ({
  getTestRun: vi.fn().mockResolvedValue({
    ground_truth_metrics: {
      macro_precision: 0.8,
      macro_recall: 0.7,
      macro_f1: 0.75,
    },
    analyst_agreement_metrics: null,
  }),
}));

const make = (
  id: string,
  over: Partial<ConfigurationDeployRequest>,
): ConfigurationDeployRequest => ({
  id,
  target_configuration_id: "cfg",
  target_version: 1,
  current_configuration_id: null,
  current_version: null,
  title: `Solicitud ${id}`,
  message: `Mensaje ${id}`,
  changes: [],
  requested_by: "ana",
  requested_at: "2026-11-01T10:00:00Z",
  status: "pending",
  approved_by: null,
  approved_at: null,
  ...over,
});

const requests = [
  make("a", {
    title: "Ajuste de umbral",
    requested_by: "carlos",
    requested_at: "2026-11-01T10:00:00Z",
  }),
  make("b", {
    title: "Nuevo prompt",
    requested_by: "ana",
    requested_at: "2026-11-03T10:00:00Z",
    status: "approved",
    approved_by: "luis",
  }),
  make("c", {
    title: "Umbral de monto",
    requested_by: "beto",
    requested_at: "2026-11-02T10:00:00Z",
  }),
];

const testRun = (configurationId = "cfg", version = 1, id = "run-cfg-v1"): TestRunResponse => ({
  id,
  name: "Prueba",
  dataset_name: "Dataset",
  status: "COMPLETED",
  total: 10,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:01:00Z",
  finished_at: "2026-11-01T10:01:00Z",
  config: {
    prompt_overrides: {},
    model_overrides: {},
    max_feedback_iterations: 1,
    configuration_ref: { configuration_id: configurationId, version },
    schema_version: null,
  },
  sample_size: null,
  sample_distribution: null,
  succeeded: 8,
  failed: 2,
  result: "failed",
});

function titles() {
  return screen
    .getAllByTestId("deploy-request-row")
    .map((row) => within(row).getAllByText(/./)[0].textContent);
}

function renderPanel(onApprove = vi.fn()) {
  render(
    <DeployRequestsPanel
      requests={requests}
      testRuns={[testRun()]}
      isLoading={false}
      isError={false}
      error={null}
      isStale={() => false}
      approving={false}
      onApprove={onApprove}
      canViewDetails
    />,
  );
  return onApprove;
}

describe("DeployRequestsPanel", () => {
  it("lists newest first by default", () => {
    renderPanel();
    expect(titles()).toEqual(["Nuevo prompt", "Umbral de monto", "Ajuste de umbral"]);
  });

  it("filters by title", () => {
    renderPanel();
    fireEvent.change(screen.getByPlaceholderText("Buscar por título…"), {
      target: { value: "umbral" },
    });
    expect(titles()).toEqual(["Umbral de monto", "Ajuste de umbral"]);
    fireEvent.change(screen.getByPlaceholderText("Buscar por título…"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText(/Ninguna solicitud coincide/)).toBeTruthy();
  });

  it("sorts by requester and toggles direction", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Solicitante" }));
    expect(titles()).toEqual(["Nuevo prompt", "Umbral de monto", "Ajuste de umbral"]); // ana, beto, carlos
    fireEvent.click(screen.getByRole("button", { name: "Solicitante" }));
    expect(titles()).toEqual(["Ajuste de umbral", "Umbral de monto", "Nuevo prompt"]);
  });

  it("collapses and approves only pending requests", () => {
    const onApprove = renderPanel();
    expect(screen.getAllByRole("button", { name: /Aprobar y desplegar/ })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: /Aprobar y desplegar/ })[0]);
    expect(onApprove).toHaveBeenCalledWith("c");
    fireEvent.click(screen.getByRole("button", { name: /Contraer/ }));
    expect(screen.queryByTestId("deploy-request-row")).toBeNull();
  });

  it("blocks approval and explains when the requested version has no finished test", () => {
    const request = make("untested", {
      target_configuration_id: "cfg-untested",
      target_version: 3,
    });
    render(
      <DeployRequestsPanel
        requests={[request]}
        testRuns={[]}
        isLoading={false}
        isError={false}
        error={null}
        isStale={() => false}
        approving={false}
        onApprove={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /Aprobar y desplegar/ })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("No hay una prueba terminada");
  });

  it("opens a deploy detail with version, segments, author, reason and active comparison", async () => {
    const request = make("detail", {
      title: "Actualiza detector",
      target_version: 4,
      current_configuration_id: "cfg-live",
      current_version: 3,
      message: "Se validó el detector para tarjetas.",
      requested_by: "Carla",
      changes: [
        { path: "segments.tarjetas.agent.detector.prompt", previous: "Antes", proposed: "Ahora" },
      ],
    });
    render(
      <DeployRequestsPanel
        requests={[request]}
        testRuns={[testRun("cfg", 4)]}
        isLoading={false}
        isError={false}
        error={null}
        isStale={() => false}
        approving={false}
        onApprove={vi.fn()}
        canViewDetails
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("cfg:v4")).toBeInTheDocument();
    expect(within(dialog).getByText("tarjetas")).toBeInTheDocument();
    expect(within(dialog).getByText("Carla")).toBeInTheDocument();
    expect(within(dialog).getByText("Se validó el detector para tarjetas.")).toBeInTheDocument();
    expect(within(dialog).getByText("cfg-live:v3")).toBeInTheDocument();
    expect(within(dialog).getByText("Antes")).toBeInTheDocument();
    expect(within(dialog).getByText("Ahora")).toBeInTheDocument();
    expect(
      await within(dialog).findByText(/Métricas \(resultado real\): precisión 80.0%/),
    ).toBeTruthy();
  });
});

describe("DeployRequestsPanel columns", () => {
  it("keeps each header aligned with its cell", () => {
    renderPanel();
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(headers.slice(0, 4)).toEqual(["Solicitud", "Solicitante", "Recientes", "Estado"]);
    const cells = within(screen.getAllByTestId("deploy-request-row")[0]).getAllByRole("cell");
    expect(cells[1].textContent).toBe("ana"); // Solicitante
    expect(cells[2].textContent).toMatch(/\d/); // fecha
    expect(cells[3].textContent).toMatch(/Aprobada/); // Estado
  });
});

describe("DeployRequestsPanel reject and withdraw", () => {
  const closed = [
    make("p", { title: "Pendiente propia", requested_by_me: true }),
    make("r", {
      title: "Rechazada",
      status: "rejected",
      closed_by: "release",
      close_reason: "Obsoleta",
    }),
    make("w", { title: "Retirada", status: "withdrawn", closed_by: "ana" }),
  ];

  it("shows a badge per status and filters by status", () => {
    render(
      <DeployRequestsPanel
        requests={closed}
        testRuns={[testRun()]}
        isLoading={false}
        isError={false}
        error={null}
        isStale={() => false}
        approving={false}
        onApprove={vi.fn()}
      />,
    );
    expect(screen.getAllByText("Rechazada").length).toBeGreaterThan(0);
    expect(screen.getByText("«Obsoleta»")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filtrar por estado"), {
      target: { value: "withdrawn" },
    });
    expect(titles()).toEqual(["Retirada"]);
    fireEvent.change(screen.getByLabelText("Filtrar por estado"), {
      target: { value: "approved" },
    });
    expect(screen.getByText("Ninguna solicitud tiene ese estado.")).toBeTruthy();
  });

  it("requires a reason to reject and sends it", async () => {
    const onReject = vi.fn().mockResolvedValue(undefined);
    render(
      <DeployRequestsPanel
        requests={closed}
        testRuns={[testRun()]}
        isLoading={false}
        isError={false}
        error={null}
        isStale={() => false}
        approving={false}
        onApprove={vi.fn()}
        canReject
        onReject={onReject}
      />,
    );
    // Closed requests offer no actions; only the pending one can be rejected.
    expect(screen.getAllByRole("button", { name: /Rechazar/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Rechazar/ }));
    const confirm = screen.getByRole("button", { name: "Confirmar rechazo" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "  Ya no aplica " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(onReject).toHaveBeenCalledWith("p", "Ya no aplica"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("lets the requester withdraw without approving and shows backend errors", async () => {
    const onWithdraw = vi.fn().mockRejectedValue(new Error("La solicitud ya fue aprobada"));
    render(
      <DeployRequestsPanel
        requests={closed}
        testRuns={[testRun()]}
        isLoading={false}
        isError={false}
        error={null}
        isStale={() => false}
        approving={false}
        onApprove={vi.fn()}
        canApprove={false}
        canWithdraw={(request) => Boolean(request.requested_by_me)}
        onWithdraw={onWithdraw}
      />,
    );
    expect(screen.queryByRole("button", { name: /Aprobar y desplegar/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Retirar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar retiro" }));
    await waitFor(() => expect(onWithdraw).toHaveBeenCalledWith("p", null));
    expect(await screen.findByText("La solicitud ya fue aprobada")).toBeTruthy();
  });
});
