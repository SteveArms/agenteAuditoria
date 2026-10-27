import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AccionPropuesta, NOT_EXECUTED } from "@/components/AccionPropuesta";
import { EditorBorrador } from "@/components/EditorBorrador";
import { EstadoCaso } from "@/components/EstadoCaso";
import { FuentesRag } from "@/components/FuentesRag";
import { Markdown } from "@/components/Markdown";
import { MotivosHitl } from "@/components/MotivosHitl";
import { PanelDecision } from "@/components/PanelDecision";
import { TablaRegistros } from "@/components/TablaRegistros";
import { ApiError, type RagChunk, type RecordItem } from "@/lib/api";

vi.mock("@/components/Providers", () => ({
  useCatalog: () => ({
    rightLabel: (id: string) => ({ access: "Acceso", erasure: "Supresión / cancelación" })[id] ?? id,
    stateLabel: (id: string) => ({ APPROVAL_REQUIRED: "Requiere aprobación humana" })[id] ?? id,
  }),
}));

describe("EstadoCaso", () => {
  it("muestra solo la etiqueta en español y conserva el estado en data-status", () => {
    render(<EstadoCaso status="APPROVAL_REQUIRED" />);
    const badge = screen.getByTestId("estado-caso");
    expect(badge).toHaveTextContent(/^Requiere aprobación humana$/);
    expect(badge).toHaveAttribute("data-status", "APPROVAL_REQUIRED");
  });
});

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
  it("al recibir una carta nueva abre la vista previa y destaca la sección de la carta", async () => {
    const check = vi.fn().mockResolvedValue({ warnings: [] });
    const text = "# Borrador\n\n## Carta al titular (borrador, no enviada)\n\nEstimado/a titular:\n\n## Resultado preliminar";
    const { rerender } = render(<EditorBorrador value={text} onChange={() => undefined} checkWarnings={check} />);
    expect(screen.getByRole("tab", { name: "Editar Markdown" })).toHaveAttribute("aria-selected", "true");
    rerender(<EditorBorrador value={text} onChange={() => undefined} checkWarnings={check} previewSignal={1} />);
    expect(await screen.findByRole("heading", { name: "Carta al titular (borrador, no enviada)" })).toHaveClass("letter-heading");
    expect(screen.getByRole("heading", { name: "Resultado preliminar" })).not.toHaveClass("letter-heading");
    expect(screen.getByRole("tab", { name: "Vista previa" })).toHaveAttribute("aria-selected", "true");
  });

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

describe("TablaRegistros con datos", () => {
  const record: RecordItem = {
    record_id: "crm-001", source_system: "crm-demo", category: "contact", sensitive: true,
    data: { email: "persona@example.test" }, redacted_fields: ["manager_email"], confidential_fields: [], restrictions: [],
  };

  it("muestra cada dato como clave y valor, y marca lo sensible y lo retirado", () => {
    render(<TablaRegistros records={[record]} identityStatus="verified" />);
    const list = screen.getByTestId("tabla-registros");
    expect(list).toHaveTextContent("email");
    expect(list).toHaveTextContent("persona@example.test");
    expect(screen.getByText("Sensible")).toHaveClass("badge");
    expect(screen.getByTestId("campos-redactados")).toHaveTextContent("manager_email");
  });
});

describe("FuentesRag", () => {
  const chunk: RagChunk = {
    rank: 1, score: 0.032787, chunk_id: "demo-01", source: "demo-questions.md", section: "Qué es una solicitud DSAR", sha256: "x",
    excerpt: "Una solicitud DSAR permite ejercer derechos.",
  };

  it("en modo limpio muestra sección y fragmento, sin archivo ni puntaje", () => {
    render(<FuentesRag chunks={[chunk]} method="híbrido" clean />);
    const sources = screen.getByTestId("fuentes-rag");
    expect(sources).toHaveTextContent("Qué es una solicitud DSAR");
    expect(sources).toHaveTextContent("Una solicitud DSAR permite ejercer derechos.");
    expect(sources).not.toHaveTextContent("demo-questions.md");
    expect(sources).not.toHaveTextContent("0.032787");
    expect(sources).not.toHaveTextContent("híbrido");
  });

  it("en modo limpio reconstruye las tablas aplanadas del fragmento", () => {
    const table = { ...chunk, excerpt: "| Estado | Significado | |---|---| | `RECEIVED` | Solicitud registrada. |" };
    render(<FuentesRag chunks={[table]} clean />);
    expect(screen.getByRole("columnheader", { name: "Significado" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Solicitud registrada." })).toBeInTheDocument();
    expect(screen.getByTestId("fuentes-rag")).not.toHaveTextContent("|---|");
  });

  it("sin modo limpio conserva el detalle de depuración", () => {
    render(<FuentesRag chunks={[chunk]} />);
    expect(screen.getByTestId("fuentes-rag")).toHaveTextContent("demo-questions.md · puntaje 0.032787");
  });
});

describe("MotivosHitl", () => {
  it("lista los motivos sin repetir la etiqueta de estado de la cabecera", () => {
    render(<MotivosHitl hitl={{ required: true, reasons: ["Hay datos sensibles."], approver: "DPO" }} />);
    const block = screen.getByTestId("motivos-hitl");
    expect(block).toHaveTextContent("Hay datos sensibles.");
    expect(block).toHaveTextContent("DPO");
    expect(block).not.toHaveTextContent("Requiere aprobación humana");
  });
});

describe("Markdown", () => {
  it("no añade un segundo <h1> a la página: el título del documento baja a <h2>", () => {
    render(<Markdown text={"# Borrador de respuesta\n\n## Carta al titular (borrador)\n\ntexto"} />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Borrador de respuesta" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Carta al titular/ })).toHaveClass("letter-heading");
  });
});

describe("Handoffs", () => {
  const item = { case_id: "DSAR-API-AAAAAAAAAAAA", to_agent: "evidencia", control_ref: "A.3.14", action: "archivar_expediente",
                 payload: {}, requires_hitl: false, sha256: "a".repeat(64), created_at: "2026-10-25T00:00:00+00:00" };

  it("indica a qué expediente pertenece cada handoff cuando se listan todos", async () => {
    const { Handoffs } = await import("@/components/Handoffs");
    render(<Handoffs items={[item]} showCase />);
    expect(screen.getByRole("columnheader", { name: "Caso" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "DSAR-API-AAAAAAAAAAAA" })).toHaveAttribute("href", "/casos/DSAR-API-AAAAAAAAAAAA");
  });

  it("en la pantalla de un expediente no repite el caso", async () => {
    const { Handoffs } = await import("@/components/Handoffs");
    render(<Handoffs items={[item]} />);
    expect(screen.queryByRole("columnheader", { name: "Caso" })).not.toBeInTheDocument();
  });
});

describe("TablaPlazos", () => {
  const base = { days: 15, day_type: "business", deadline_at: "2026-11-16", legal_deadline_at: "2026-11-23", legal_days: 20,
                 source: "política interna (más estricta que la ley)", legal_basis: "D.S. 016-2024-JUS, art. 69.2" };
  const extended = {
    ...base, deadline_at: "2026-12-07", legal_deadline_at: "2026-12-23", extended: true,
    extension: { days: 15, max_days: 20, original_deadline_at: "2026-11-16", legal_ceiling_at: "2026-12-23",
                 reason: "Complejidad de la solicitud", decided_by: "Oficial DPO", decided_at: "2026-10-26",
                 decided_at_utc: "2026-10-26T03:01:37+00:00", basis: "D.S. 016-2024-JUS, art. 71; la ampliación requiere HITL" },
  };
  const view = async (item: object, todayLocal?: string) => {
    const { TablaPlazos } = await import("@/components/TablaPlazos");
    return render(<TablaPlazos deadlines={{ access: item as never }} nearest="2026-11-16" todayLocal={todayLocal} />);
  };

  it("sin prórroga: fecha, plazo y, si la política acorta la ley, el plazo legal sin atribuírselo a la política", async () => {
    await view(base);
    const card = screen.getByTestId("plazo-access");
    expect(card).toHaveTextContent("2026-11-16");
    expect(card).toHaveTextContent("15 días hábiles");
    expect(screen.getByTestId("mas-estricto")).toHaveTextContent("Más estricto que la ley");
    expect(screen.getByTestId("plazo-legal")).toHaveTextContent("20 días hábiles, vence 2026-11-23");
    expect(screen.queryByText("Prorrogado")).not.toBeInTheDocument();
  });

  it("con prórroga: solo lo necesario para validarla (días y máximo, tope legal y quién la decidió)", async () => {
    await view(extended);
    const card = screen.getByTestId("plazo-access");
    expect(screen.getByText("Prorrogado")).toBeInTheDocument();
    expect(screen.getByTestId("prorroga-resumen")).toHaveTextContent("+15 días hábiles (máximo 20) · vencía 2026-11-16");
    // El tope legal es el plazo legal + un plazo igual (23/11 + 20 días hábiles), no el plazo legal + los días concedidos.
    expect(screen.getByTestId("plazo-legal")).toHaveTextContent("2026-12-23");
    expect(screen.getByTestId("nota-prorroga")).toHaveTextContent("Decidida por Oficial DPO el 25/10/2026 22:01 (UTC\u22125)");
    expect(card).not.toHaveTextContent("Complejidad de la solicitud");
    expect(card).not.toHaveTextContent("requiere HITL");
  });

  it("en expedientes anteriores solo muestra el día de la decisión, aclarando que es UTC", async () => {
    const legacy = { ...extended.extension } as Record<string, unknown>;
    delete legacy.decided_at_utc;
    delete legacy.max_days;
    delete legacy.legal_ceiling_at;
    await view({ ...extended, extension: legacy });
    expect(screen.getByTestId("nota-prorroga")).toHaveTextContent("el 2026-10-26 (UTC)");
    expect(screen.getByTestId("prorroga-resumen")).toHaveTextContent("+15 días hábiles");
    // Sin tope calculado por el motor no se inventa uno a partir del plazo legal movido con la regla anterior.
    expect(screen.queryByTestId("plazo-legal")).not.toBeInTheDocument();
  });

  it("muestra cuánto falta solo si se conoce el día de hoy", async () => {
    const { TablaPlazos } = await import("@/components/TablaPlazos");
    const { rerender } = render(<TablaPlazos deadlines={{ access: base as never }} nearest="2026-11-16" />);
    expect(screen.queryByTestId("dias-restantes")).not.toBeInTheDocument();
    rerender(<TablaPlazos deadlines={{ access: base as never }} nearest="2026-11-16" todayLocal="2026-10-26" />);
    expect(screen.getByTestId("dias-restantes")).toHaveTextContent("en 21 días");
    rerender(<TablaPlazos deadlines={{ access: base as never }} nearest="2026-11-16" todayLocal="2026-11-18" />);
    expect(screen.getByTestId("dias-restantes")).toHaveTextContent("vencido hace 2 días");
  });
});

describe("FormularioPolitica", () => {
  const profiles = [{ id: "PE-LEY29733", label: "Perú", day_type: "business", day_type_label: "días hábiles", jurisdiction: "PE",
                      extension: true, supported_rights: ["access", "erasure"], legal_days: { access: 20, erasure: 10 } }];
  const label = (id: string) => ({ access: "Acceso", erasure: "Supresión / cancelación" })[id] ?? id;
  const base = { name: "Org", version: "1.0", legal_profile: "PE-LEY29733", internal_response_days_by_right: { access: 15 },
                 approvers: { default: "DPO" }, systems_to_query: ["crm-demo"], extra: 1 };

  async function view(policy: Record<string, unknown>) {
    const { FormularioPolitica } = await import("@/components/FormularioPolitica");
    const onChange = vi.fn();
    render(<FormularioPolitica policy={policy} profiles={profiles as never} rightLabel={label} onChange={onChange} />);
    return onChange;
  }

  it("muestra el plazo legal de cada derecho del perfil y avisa si el interno lo supera", async () => {
    await view({ ...base, internal_response_days_by_right: { access: 25 } });
    expect(screen.getByTestId("legal-access")).toHaveTextContent("Plazo legal: 20 días hábiles. El plazo interno lo supera");
    expect(screen.getByTestId("legal-erasure")).toHaveTextContent("Plazo legal: 10 días hábiles");
    expect(screen.getByTestId("legal-erasure")).not.toHaveTextContent("supera");
  });

  it("al editar conserva los campos que el formulario no conoce y vacía un plazo para volver al legal", async () => {
    const onChange = await view(base);
    await userEvent.clear(screen.getByLabelText("Acceso"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ extra: 1, internal_response_days_by_right: {} }));
    await userEvent.type(screen.getByLabelText("Aprobador para supresión / cancelación"), "A");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ approvers: { default: "DPO", erasure: "A" } }));
  });

  it("interpreta las listas separadas por coma", async () => {
    const onChange = await view(base);
    // El campo es controlado y este onChange es un simulacro: se envía el valor completo de una vez.
    fireEvent.change(screen.getByLabelText("Sistemas a consultar (separados por coma)"), { target: { value: "a-demo, b-demo" } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ systems_to_query: ["a-demo", "b-demo"] }));
  });
});
