import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AccionPropuesta, NOT_EXECUTED } from "@/components/AccionPropuesta";
import { EditorBorrador } from "@/components/EditorBorrador";
import { Markdown } from "@/components/Markdown";
import { PanelDecision } from "@/components/PanelDecision";
import { TablaRegistros } from "@/components/TablaRegistros";
import { ApiError } from "@/lib/api";

vi.mock("@/components/Providers", () => ({
  useCatalog: () => ({ rightLabel: (id: string) => ({ access: "Acceso", erasure: "Supresión / cancelación" })[id] ?? id }),
}));

describe("PanelDecision", () => {
  it("exige revisor, decisión, justificación y confirmación", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    render(<PanelDecision approver="Oficial DPO" onDecide={onDecide} />);
    const submit = screen.getByRole("button", { name: "Registrar decisión" });
    expect(submit).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Aprobar" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Rechazar" })).not.toBeChecked();

    await user.type(screen.getByLabelText("Persona que decide"), "Revisora");
    await user.click(screen.getByRole("radio", { name: "Aprobar" }));
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText("Justificación"), "Procede tras revisar conservación");
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onDecide).toHaveBeenCalledWith({ reviewer: "Revisora", decision: "APPROVED", note: "Procede tras revisar conservación" });
  });

  it("muestra el error de la API (p. ej. un 409) sin cambiar nada", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockRejectedValue(new ApiError(409, "transicion_no_permitida", "No se puede decidir un caso en estado IDENTITY_PENDING."));
    render(<PanelDecision approver="DPO" onDecide={onDecide} />);
    await user.type(screen.getByLabelText("Persona que decide"), "R");
    await user.click(screen.getByRole("radio", { name: "Rechazar" }));
    await user.type(screen.getByLabelText("Justificación"), "x");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Registrar decisión" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("IDENTITY_PENDING");
  });

  it("se puede completar solo con el teclado", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    render(<PanelDecision approver="DPO" onDecide={onDecide} />);
    await user.tab();
    await user.keyboard("Revisora");
    await user.tab();
    await user.keyboard(" ");
    await user.tab();
    await user.keyboard("Justificado");
    await user.tab();
    await user.keyboard(" ");
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onDecide).toHaveBeenCalledWith({ reviewer: "Revisora", decision: "APPROVED", note: "Justificado" });
  });
});

describe("AccionPropuesta", () => {
  it("siempre muestra «No ejecutada», también si la API dijera lo contrario", () => {
    const actions = [
      { type: "access" as const, description: "Preparar copia", executed: false as const },
      { type: "erasure" as const, description: "Proponer supresión", executed: true as unknown as false },
    ];
    render(<AccionPropuesta actions={actions} />);
    const labels = screen.getAllByTestId("no-ejecutada");
    expect(labels).toHaveLength(2);
    labels.forEach((label) => expect(label).toHaveTextContent(NOT_EXECUTED));
  });
});

describe("EditorBorrador", () => {
  it("muestra los avisos de acción ejecutada que devuelve la API", async () => {
    const check = vi.fn().mockResolvedValue({ warnings: ["Ya eliminamos sus datos."] });
    render(<EditorBorrador value="Ya eliminamos sus datos." onChange={() => undefined} checkWarnings={check} />);
    expect(await screen.findByTestId("avisos-borrador")).toHaveTextContent("Ya eliminamos sus datos.");
    expect(check).toHaveBeenCalledWith("Ya eliminamos sus datos.");
  });

  it("no muestra avisos si el texto es una propuesta", async () => {
    const check = vi.fn().mockResolvedValue({ warnings: [] });
    render(<EditorBorrador value="Proponemos suprimir tras la aprobación." onChange={() => undefined} checkWarnings={check} />);
    await waitFor(() => expect(check).toHaveBeenCalled());
    expect(screen.queryByTestId("avisos-borrador")).toBeNull();
  });
});

describe("Markdown", () => {
  it("no interpreta HTML crudo ni carga imágenes", () => {
    const { container } = render(<Markdown text={'# Título\n\n<script>alert(1)</script><b>negrita</b>\n\n![x](http://externo.example.test/x.png)'} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { name: "Título" })).toBeInTheDocument();
  });
});

describe("TablaRegistros", () => {
  it("identidad pendiente: tabla vacía y motivo visible", () => {
    render(<TablaRegistros records={[]} identityStatus="pending" />);
    expect(screen.getByTestId("registros-vacios")).toHaveTextContent("la identidad no está verificada");
  });
});
