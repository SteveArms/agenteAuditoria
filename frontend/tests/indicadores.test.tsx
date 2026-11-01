import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import IndicatorsPage from "@/app/indicadores/page";
import InboxPage from "@/app/page";
import type { Indicators, InboundRow } from "@/lib/api";

const mocks = vi.hoisted(() => ({
  indicators: vi.fn(),
  listCases: vi.fn(),
  listInbound: vi.fn(),
  listOutbox: vi.fn(),
  health: vi.fn(),
  reopenInbound: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({}) }));
vi.mock("@/components/Providers", () => ({
  useCatalog: () => ({ rightLabel: (id: string) => ({ access: "Acceso" })[id] ?? id, stateLabel: (id: string) => id }),
  useSettings: () => ({ reviewer: "Revisora Demo", setReviewer: vi.fn() }),
}));
vi.mock("@/lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api")>();
  return { ...original, api: { ...original.api, ...mocks } };
});

const REPORT: Indicators = {
  as_of: "2030-01-10", cases_total: 12,
  by_status: [{ key: "REVIEW", count: 3 }, { key: "APPROVED", count: 9 }],
  by_right: [{ key: "access", count: 10 }], by_origin: [{ key: "EMAIL", count: 8 }, { key: "API", count: 4 }],
  by_week: [{ key: "2030-S01", count: 5 }, { key: "2030-S02", count: 7 }],
  deadlines: { open: 3, on_time: 2, due_soon: 1, overdue: 0, decided: 9, decided_within: 8, within_pct: 88.9,
               avg_resolution_days: 4.5, extensions: 1, suspensions: 0 },
  hitl: { verified: 10, required: 6, required_pct: 60, top_reasons: [{ key: "Datos de terceros", count: 4 }],
          decisions: [{ key: "APPROVED", count: 9 }] },
  identity: { pending: 2, avg_age_days: 1.5 },
  mail: { by_status: [{ key: "registrado", count: 8 }], auto_registered: 6, triage_registered: 2, model_confirmed: 1,
          model_corrected: 1, discard_reasons: [], avg_analysis_s: 1.6 },
  outbox: { drafts: 2, sent: 5, discarded: 0 },
  llm: { calls: 20, errors: 1, avg_latency_s: 1.2, by_task: [{ key: "correo", count: 15 }] },
};

const discarded = (id: number, reason: string): InboundRow => ({
  id, message_id: `<${id}@example.test>`, sender: "persona@example.test", subject: `Descartado ${id}`,
  received_at: "2030-01-01T15:00:00+00:00", status: "descartado", reason, case_id: null, attempts: 1, analysis_s: 0.5,
  decided_by: null, updated_at: "2030-01-01T15:00:00+00:00",
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.indicators.mockResolvedValue(REPORT);
  mocks.health.mockResolvedValue({ status: "ok", environment: "production", now: "2030-01-10T15:00:00+00:00",
                                   mail: { source: "folder", send_enabled: false }, rag: { method: "bm25" } });
});

it("el panel lidera con la cifra dentro del plazo y muestra cada gráfico con su leyenda y su tabla", async () => {
  render(<IndicatorsPage />);
  expect(await screen.findByRole("heading", { level: 1, name: "Indicadores" })).toBeInTheDocument();
  const hero = screen.getByTestId("cifra-principal");
  expect(hero).toHaveTextContent("88,9 %");
  expect(within(hero).getByRole("meter")).toHaveAttribute("aria-valuenow", "88.9");
  expect(screen.getByText(/8 de 9 decididos/)).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Solicitudes por semana, últimas 8" })).toBeInTheDocument();

  const deadlines = screen.getByRole("list", { name: "Expedientes abiertos según su plazo" });
  expect(within(deadlines).getAllByRole("listitem").map((item) => item.getAttribute("aria-label")?.replace(/\s/g, " ")))
    .toEqual(["En plazo: 2 (67 %)", "Vencen en 3 días o menos: 1 (33 %)"]);
  expect(screen.getByRole("list", { name: "Leyenda: Expedientes abiertos según su plazo" })).toHaveTextContent("Vencidos");
  await userEvent.hover(within(deadlines).getAllByRole("listitem")[0]!);
  expect(screen.getByText(/en plazo · 67\s%/)).toBeInTheDocument();

  const states = screen.getByRole("list", { name: "Expedientes por estado" });
  expect(within(states).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["APPROVED9", "REVIEW3"]);
  expect(screen.getByRole("list", { name: "Canal de entrada" })).toBeInTheDocument();
  expect(screen.getByRole("group", { name: /Solicitudes recibidas por semana/ })).toBeInTheDocument();
  expect(screen.getByRole("list", { name: "Llamadas al modelo por tarea" })).toHaveTextContent("Lectura de correos15");
  expect(screen.getAllByText("Ver como tabla").length).toBeGreaterThan(5);
});

it("los descartados por contenido se pasan a triaje en lote; los de remitentes ajenos no se pueden marcar", async () => {
  mocks.listCases.mockResolvedValue([]);
  mocks.listOutbox.mockResolvedValue([]);
  mocks.listInbound.mockResolvedValue([discarded(1, "No es una solicitud de derechos."),
                                       discarded(2, "Remitente fuera de la lista blanca.")]);
  mocks.reopenInbound.mockResolvedValue([{ id: 1, status: "triaje" }]);
  render(<InboxPage />);
  await userEvent.click(await screen.findByTestId("pestana-descartados"));
  expect(screen.getByLabelText("Seleccionar «Descartado 2»")).toBeDisabled();
  await userEvent.click(screen.getByLabelText("Seleccionar «Descartado 1»"));
  await userEvent.click(screen.getByRole("button", { name: "Pasar a triaje (1)" }));
  await waitFor(() => expect(mocks.reopenInbound).toHaveBeenCalledWith([1], "Revisora Demo"));
  expect(await screen.findByText("1 correo pasó a triaje.")).toBeInTheDocument();
});
