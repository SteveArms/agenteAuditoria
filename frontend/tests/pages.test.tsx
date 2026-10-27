import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import OrganizationPage from "@/app/organizacion/page";
import NewRequestPage from "@/app/solicitudes/nueva/page";

const mocks = vi.hoisted(() => ({
  health: vi.fn(),
  orgPolicy: vi.fn(),
  saveOrgPolicy: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/components/Providers", () => ({
  useCatalog: () => ({
    catalog: {
      profiles: [{ id: "PE-LEY29733", label: "Perú · Ley 29733", day_type: "business", day_type_label: "días hábiles",
                   supported_rights: ["access", "rectification"], legal_days: { access: 20, rectification: 10 } }],
      rights: [{ id: "access", label: "Acceso" }],
    },
    rightLabel: (id: string) => ({ access: "Acceso", rectification: "Rectificación" })[id] ?? id,
  }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api")>();
  return { ...original, api: { ...original.api, health: mocks.health, orgPolicy: mocks.orgPolicy, saveOrgPolicy: mocks.saveOrgPolicy } };
});

const POLICY = {
  policy: { org_id: "ORG-1", name: "Org ficticia", version: "1.0", legal_profile: "PE-LEY29733" },
  text: "# Procedimiento",
  sha256: "a".repeat(64),
  history: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  // 03:30 UTC del día 2 son las 22:30 del día 1 en Perú (UTC−5).
  mocks.health.mockResolvedValue({ status: "ok", now: "2030-01-02T03:30:00+00:00" });
  mocks.orgPolicy.mockResolvedValue(POLICY);
});

describe("límites de error", () => {
  it("la pantalla de error permite reintentar sin perder el resto de la aplicación", async () => {
    const reset = vi.fn();
    render(<ErrorPage error={Object.assign(new Error("fallo"), { digest: "abc123" })} reset={reset} />);
    expect(screen.getByRole("alert")).toHaveTextContent("abc123");
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });

  it("una dirección desconocida ofrece volver al inicio o a los expedientes", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Página no encontrada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver expedientes" })).toHaveAttribute("href", "/casos");
  });
});

describe("Nueva solicitud", () => {
  it("propone como recepción el día de hoy en la zona del navegador, contado desde el reloj UTC de la API", async () => {
    // El día se calcula en la zona del proceso de pruebas (fijada en tests/setup.ts a America/Lima).
    render(<NewRequestPage />);
    await waitFor(() => expect(screen.getByLabelText("Fecha de recepción")).toHaveValue("2030-01-01"));
  });

  it("respeta la fecha que elige la persona", async () => {
    render(<NewRequestPage />);
    await waitFor(() => expect(screen.getByLabelText("Fecha de recepción")).toHaveValue("2030-01-01"));
    const input = screen.getByLabelText("Fecha de recepción");
    await userEvent.clear(input);
    await userEvent.type(input, "2030-01-05");
    expect(input).toHaveValue("2030-01-05");
  });
});

describe("Política de la organización", () => {
  it("pide confirmación antes de guardar y permite cancelar", async () => {
    render(<OrganizationPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Validar y guardar" }));
    expect(mocks.saveOrgPolicy).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("v1.0");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("button", { name: "Confirmar y guardar" })).not.toBeInTheDocument();
    expect(mocks.saveOrgPolicy).not.toHaveBeenCalled();
  });

  it("guarda solo tras confirmar", async () => {
    mocks.saveOrgPolicy.mockResolvedValue({ ...POLICY, policy: { ...POLICY.policy, version: "1.1" }, sha256: "b".repeat(64) });
    render(<OrganizationPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Validar y guardar" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar y guardar" }));
    await waitFor(() => expect(mocks.saveOrgPolicy).toHaveBeenCalledOnce());
  });

  it("un JSON inválido no llega a pedir confirmación", async () => {
    render(<OrganizationPage />);
    const box = await screen.findByLabelText("Reglas estructuradas (JSON)");
    await userEvent.clear(box);
    await userEvent.type(box, "no es json");
    await userEvent.click(screen.getByRole("button", { name: "Validar y guardar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("no es válido");
    expect(screen.queryByRole("button", { name: "Confirmar y guardar" })).not.toBeInTheDocument();
  });

  it("el formulario y el JSON avanzado editan la misma política y se guarda lo editado", async () => {
    mocks.orgPolicy.mockResolvedValue({ ...POLICY, policy: { ...POLICY.policy, internal_response_days_by_right: { access: 15 }, extra: "se conserva" } });
    mocks.saveOrgPolicy.mockResolvedValue({ ...POLICY, sha256: "c".repeat(64) });
    render(<OrganizationPage />);
    const days = await screen.findByLabelText("Acceso");
    expect(days).toHaveValue(15);
    expect(screen.getByTestId("legal-access")).toHaveTextContent("Plazo legal: 20 días hábiles");
    await userEvent.clear(days);
    await userEvent.type(days, "12");
    // El mismo cambio se ve en el JSON avanzado, y lo que el formulario no conoce se conserva.
    expect((screen.getByLabelText("Reglas estructuradas (JSON)") as HTMLTextAreaElement).value).toContain('"access": 12');
    expect((screen.getByLabelText("Reglas estructuradas (JSON)") as HTMLTextAreaElement).value).toContain("se conserva");
    await userEvent.click(screen.getByRole("button", { name: "Validar y guardar" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar y guardar" }));
    await waitFor(() => expect(mocks.saveOrgPolicy).toHaveBeenCalledOnce());
    const sent = mocks.saveOrgPolicy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent.internal_response_days_by_right).toEqual({ access: 12 });
    expect(sent.extra).toBe("se conserva");
  });
});
