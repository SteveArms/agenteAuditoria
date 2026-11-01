import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import InboundPage from "@/app/correos/[id]/page";
import InboxPage from "@/app/page";
import OutboxPage from "@/app/salida/[id]/page";
import type { CaseRow, InboundMessage, InboundRow, OutboxItem } from "@/lib/api";
import { deadlineCounts, groupInbox } from "@/lib/inbox";
import { originOf } from "@/lib/labels";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  params: { id: "1" },
  listCases: vi.fn(),
  listInbound: vi.fn(),
  listOutbox: vi.fn(),
  syncMail: vi.fn(),
  loadDemoMail: vi.fn(),
  inbound: vi.fn(),
  confirmInbound: vi.fn(),
  outbox: vi.fn(),
  sendOutbox: vi.fn(),
  health: vi.fn(),
  setReviewer: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }), useParams: () => mocks.params }));

vi.mock("@/components/Providers", () => ({
  useCatalog: () => ({
    catalog: { rights: [{ id: "access", label: "Acceso" }, { id: "erasure", label: "Supresión" }] },
    rightLabel: (id: string) => ({ access: "Acceso", erasure: "Supresión" })[id] ?? id,
    stateLabel: (id: string) => id,
  }),
  useSettings: () => ({ reviewer: "Revisora Demo", setReviewer: mocks.setReviewer }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api")>();
  return { ...original, api: { ...original.api, ...mocks } };
});

const caseRow = (id: string, status: string, deadline: string, open = true): CaseRow => ({
  case_id: id, status, request_types: ["access"], policy_id: "PE-LEY29733", org_version: null, deadline_at: deadline,
  approver: "DPO", updated_at: "2030-01-01T00:00:00+00:00", open, origin: "EMAIL",
});
const inboundRow = (id: number, status: InboundRow["status"]): InboundRow => ({
  id, message_id: `<${id}@example.test>`, sender: "persona@example.test", subject: `Correo ${id}`,
  received_at: "2030-01-01T15:00:00+00:00", status, reason: status === "triaje" ? "Derechos distintos" : null,
  case_id: null, attempts: 1, analysis_s: 0.5, decided_by: null, updated_at: "2030-01-01T15:00:00+00:00",
});
const draft: OutboxItem = {
  id: 7, case_id: "DSAR-EMAIL-AAAAAAAAAAAA", kind: "identidad", to_address: "persona@example.test",
  subject: "[DSAR-EMAIL-AAAAAAAAAAAA] Verificación", body: "Estimado/a titular:", status: "borrador",
  created_at: "2030-01-01T15:00:00+00:00", updated_at: "2030-01-01T15:00:00+00:00", warnings: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.id = "1";
  mocks.health.mockResolvedValue({ status: "ok", environment: "development", now: "2030-01-01T15:00:00+00:00",
                                   mail: { source: "folder", send_enabled: false }, rag: { method: "bm25" } });
});

describe("agrupación de la bandeja", () => {
  const cases = [caseRow("DSAR-EMAIL-000000000001", "IDENTITY_PENDING", "2029-12-30"),
                 caseRow("DSAR-API-000000000002", "APPROVAL_REQUIRED", "2030-01-03"),
                 caseRow("DSAR-API-000000000003", "APPROVED", "2029-12-01", false)];
  const inbound = [inboundRow(1, "triaje"), inboundRow(2, "recibido"), inboundRow(3, "en_analisis"), inboundRow(4, "registrado")];

  it("reparte cada elemento en la pestaña que le toca", () => {
    const inbox = groupInbox(cases, inbound, [draft, { ...draft, id: 8, status: "enviado" }]);
    expect(inbox.triaje.map((item) => item.id)).toEqual([1]);
    expect(inbox.analisis.map((item) => item.id)).toEqual([2, 3]);
    expect(inbox.identidad).toHaveLength(1);
    expect(inbox.decision).toHaveLength(1);
    expect(inbox.cerradas).toHaveLength(1);
    expect(inbox.enviar.map((item) => item.id)).toEqual([7]);
    // «Todos»: los correos sin expediente y todos los expedientes, sin filtrar, del más reciente al más antiguo.
    expect(inbox.todos.map((item) => item.kind)).toEqual(["mail", "mail", "mail", "mail", "case", "case", "case"]);
    const newer = { ...caseRow("DSAR-EMAIL-00000000000A", "IDENTITY_PENDING", "2030-02-01"), updated_at: "2030-01-02T00:00:00+00:00" };
    expect(groupInbox([newer], inbound, []).todos[0]).toEqual({ kind: "case", row: newer });
    expect(groupInbox(cases, [{ ...inboundRow(5, "registrado"), case_id: "DSAR-EMAIL-000000000001" }], []).todos).toHaveLength(3);
  });

  it("cuenta solo los plazos abiertos", () => {
    expect(deadlineCounts(cases, "2030-01-01")).toEqual({ overdue: 1, dueSoon: 1 });
    expect(originOf("DSAR-EMAIL-000000000001")).toBe("EMAIL");
  });
});

describe("pantallas de correo", () => {
  it("la bandeja muestra «Todos» primero y revisa el buzón por lotes hasta vaciar la cola", async () => {
    mocks.listCases.mockResolvedValue([caseRow("DSAR-EMAIL-000000000001", "IDENTITY_PENDING", "2030-01-10")]);
    mocks.listInbound.mockResolvedValue([inboundRow(1, "triaje")]);
    mocks.listOutbox.mockResolvedValue([draft]);
    mocks.syncMail
      .mockResolvedValueOnce({ fetched: { recibido: 12 }, processed: { triaje: 10 }, pending: 2 })
      .mockResolvedValueOnce({ fetched: {}, processed: { registrado: 2 }, pending: 0 });
    render(<InboxPage />);

    const table = await screen.findByTestId("bandeja-solicitudes");
    expect(screen.getByTestId("pestana-todos")).toHaveAttribute("aria-pressed", "true");
    expect(within(table).getByRole("link", { name: "Correo 1" })).toHaveAttribute("href", "/correos/1");
    expect(within(table).getByRole("link", { name: "DSAR-EMAIL-000000000001" })).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("pestana-enviar"));
    expect(within(screen.getByTestId("bandeja-solicitudes")).getByRole("link", { name: "Verificación de identidad" }))
      .toHaveAttribute("href", "/salida/7");
    await userEvent.click(screen.getByRole("button", { name: "Revisar buzón" }));
    await waitFor(() => expect(screen.getByText("Buzón revisado: 12 nuevos, 12 analizados, 0 en cola.")).toBeInTheDocument());
    expect(mocks.syncMail).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("link", { name: "Registrar solicitud recibida por otro canal" })).toHaveAttribute("href", "/solicitudes/nueva");
  });

  it("el triaje propone los derechos del modelo y registra con lo que confirma la persona", async () => {
    const message: InboundMessage = { ...inboundRow(1, "triaje"), body: "Quiero mis datos", attachments: [],
      proposal: { keywords: ["access"], evasion: null, subject_email: "persona@example.test",
                  model: { rights: ["access", "erasure"], subject_email: null, missing_info: [], confidence: "alta", is_dsar: true } } };
    mocks.inbound.mockResolvedValue(message);
    mocks.confirmInbound.mockResolvedValue({ ...message, status: "registrado", case_id: "DSAR-EMAIL-000000000009" });
    render(<InboundPage />);

    const form = await screen.findByTestId("triaje");
    expect(within(form).getByLabelText("Persona que revisa")).toHaveValue("Revisora Demo");
    expect(within(form).getByLabelText("Supresión")).toBeChecked();
    await userEvent.click(within(form).getByLabelText("Supresión"));
    await userEvent.click(within(form).getByRole("button", { name: "Registrar solicitud" }));
    await waitFor(() => expect(mocks.confirmInbound).toHaveBeenCalledWith(1, {
      reviewer: "Revisora Demo", request_types: ["access"], subject_email: "persona@example.test" }));
    expect(mocks.push).toHaveBeenCalledWith("/casos/DSAR-EMAIL-000000000009");
    expect(screen.getByTestId("cuerpo-correo")).toHaveTextContent("Quiero mis datos");
  });

  it("sin el envío activado el botón Enviar está desactivado y lo explica", async () => {
    mocks.params.id = "7";
    mocks.outbox.mockResolvedValue(draft);
    render(<OutboxPage />);
    const editor = await screen.findByTestId("editor-salida");
    await screen.findByTestId("envio-desactivado");
    expect(within(editor).getByRole("button", { name: "Enviar correo" })).toBeDisabled();
    expect(mocks.sendOutbox).not.toHaveBeenCalled();
  });

  it("con el envío activado, una persona envía el borrador", async () => {
    mocks.params.id = "7";
    mocks.health.mockResolvedValue({ status: "ok", environment: "development", now: "2030-01-01T15:00:00+00:00",
                                     mail: { source: "folder", send_enabled: true }, rag: { method: "bm25" } });
    mocks.outbox.mockResolvedValue(draft);
    mocks.sendOutbox.mockResolvedValue({ ...draft, status: "enviado", sent_at: "2030-01-01T16:00:00+00:00", decided_by: "Revisora Demo" });
    render(<OutboxPage />);
    const editor = await screen.findByTestId("editor-salida");
    const send = within(editor).getByRole("button", { name: "Enviar correo" });
    await waitFor(() => expect(send).toBeEnabled());
    await userEvent.click(send);
    await waitFor(() => expect(screen.getByTestId("estado-salida")).toHaveTextContent("Enviado"));
    expect(mocks.sendOutbox).toHaveBeenCalledWith(7, "Revisora Demo");
  });
});


it("en desarrollo, cargar correos de demostración empieza el análisis sin otro clic", async () => {
  mocks.listCases.mockResolvedValue([]);
  mocks.listInbound.mockResolvedValue([]);
  mocks.listOutbox.mockResolvedValue([]);
  mocks.loadDemoMail.mockResolvedValue({ seed: 1, queued: { recibido: 47, descartado: 3 }, pending: 47 });
  mocks.syncMail.mockResolvedValue({ fetched: {}, processed: { registrado: 40, triaje: 7 }, pending: 0 });
  render(<InboxPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Cargar 50 correos de demostración" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Buzón revisado: 0 nuevos, 47 analizados, 0 en cola."));
  expect(mocks.loadDemoMail).toHaveBeenCalledWith(50);
  expect(mocks.syncMail).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole("button", { name: "Cargar 25 correos de demostración" }));
  await waitFor(() => expect(mocks.loadDemoMail).toHaveBeenLastCalledWith(25));
});

it("cada correo muestra su estado al lado: en cola, analizando o en triaje", async () => {
  mocks.listCases.mockResolvedValue([]);
  mocks.listInbound.mockResolvedValue([inboundRow(1, "recibido"), inboundRow(2, "en_analisis"), inboundRow(3, "triaje")]);
  mocks.listOutbox.mockResolvedValue([]);
  render(<InboxPage />);
  const table = await screen.findByTestId("bandeja-solicitudes");
  expect(within(table).getAllByTestId("estado-correo").map((badge) => badge.textContent)).toEqual(["En cola", "Analizando", "En triaje"]);
  expect(screen.getByTestId("pestana-analisis")).toHaveTextContent("En cola");
});

it("un expediente suspendido muestra hasta cuándo responde el titular y se puede reanudar", async () => {
  const { ReanudarTramite } = await import("@/components/ReanudarTramite");
  const onResumed = vi.fn();
  const resume = vi.spyOn((await import("@/lib/api")).api, "resume").mockResolvedValue({ case_id: "DSAR-EMAIL-AAAAAAAAAAAA" } as never);
  const pkg = { case_id: "DSAR-EMAIL-AAAAAAAAAAAA", status: "ON_HOLD",
                suspension: { type: "request_correction", started_at: "2030-01-02", due_at: "2030-01-09",
                              basis: "D.S. 016-2024-JUS, art. 66.2", decided_by: "Revisora" } } as never;
  render(<ReanudarTramite pkg={pkg} onResumed={onResumed} />);
  expect(screen.getByText("Subsanación pedida al titular")).toBeInTheDocument();
  expect(screen.getByText("2030-01-09")).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Motivo"), "El titular envió el dato");
  await userEvent.click(screen.getByRole("button", { name: "Reanudar trámite" }));
  await waitFor(() => expect(onResumed).toHaveBeenCalled());
  expect(resume).toHaveBeenCalledWith("DSAR-EMAIL-AAAAAAAAAAAA", { reviewer: "Revisora Demo", note: "El titular envió el dato" });
});
