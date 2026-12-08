import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Field } from "@/components/configuracion/shared/FormControls";
import { apiFieldError, fieldErrorFor } from "@/lib/api/fieldErrors";

const duplicate = new Error(
  '/api/v0/library/channels -> 409: {"detail":"Ya existe un canal con el nombre \\"Tarjetas\\".","code":"duplicate_value","field":"name","value":"Tarjetas"}',
);

describe("fieldErrors", () => {
  it("reads the duplicate-value conflict of a failed save", () => {
    expect(apiFieldError(duplicate)).toEqual({
      field: "name",
      message: 'Ya existe un canal con el nombre "Tarjetas".',
    });
    expect(fieldErrorFor(duplicate, "name")).toBe('Ya existe un canal con el nombre "Tarjetas".');
    expect(fieldErrorFor(duplicate, "code", "name")).toBeDefined();
    expect(fieldErrorFor(duplicate, "value")).toBeUndefined();
  });

  it("ignores other errors", () => {
    expect(apiFieldError(new Error('/api/v0/x -> 409: {"detail":"stale version"}'))).toBeNull();
    expect(apiFieldError(new Error("/api/v0/x -> 500: Internal Server Error"))).toBeNull();
    expect(apiFieldError(new Error("network down"))).toBeNull();
    expect(apiFieldError(null)).toBeNull();
  });

  it("renders the message inline under the field", () => {
    render(
      <Field label="Nombre" error={fieldErrorFor(duplicate, "name")}>
        <input aria-label="Nombre" />
      </Field>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Ya existe un canal con el nombre "Tarjetas".',
    );
  });

  it("renders nothing without an error", () => {
    render(
      <Field label="Nombre">
        <input aria-label="Nombre" />
      </Field>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
