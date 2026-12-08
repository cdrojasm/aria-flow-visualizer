import { describe, expect, it } from "vitest";

import { canCancelRun, canDeleteRun, runStatusLabel } from "@/components/testing/runLifecycle";
import type { TestRunStatus } from "@/lib/api/testing.functions";

const ALL: TestRunStatus[] = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLING",
  "CANCELLED",
  "DELETING",
];

describe("ciclo de vida de una prueba", () => {
  it("cancelar solo aplica a pruebas con casos por correr", () => {
    expect(ALL.filter(canCancelRun)).toEqual(["PENDING", "RUNNING"]);
  });

  it("borrar solo aplica a pruebas terminadas o canceladas, nunca a la vez que cancelar", () => {
    expect(ALL.filter(canDeleteRun)).toEqual(["SUCCEEDED", "FAILED", "CANCELLED"]);
    expect(ALL.some((status) => canCancelRun(status) && canDeleteRun(status))).toBe(false);
  });

  it("muestra la cancelación y el borrado en curso", () => {
    expect(runStatusLabel("CANCELLING")).toBe("Cancelando…");
    expect(runStatusLabel("DELETING")).toBe("Borrando…");
    expect(runStatusLabel("RUNNING")).toBe("RUNNING");
  });
});
