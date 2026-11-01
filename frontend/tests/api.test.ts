import { afterEach, describe, expect, it, vi } from "vitest";

import { API_URL, ApiError, api } from "@/lib/api";
import { demoRequest } from "@/lib/requests";

function respond(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

afterEach(() => vi.unstubAllGlobals());

describe("cliente de la API", () => {
  it("apunta a 127.0.0.1 por defecto", () => {
    expect(API_URL).toBe("http://127.0.0.1:8000");
  });

  it("traduce el formato de error de la API", async () => {
    vi.stubGlobal("fetch", respond(409, { error: { codigo: "transicion_no_permitida", mensaje: "No se puede decidir." } }));
    await expect(api.getCase("DSAR-API-000000000000")).rejects.toMatchObject({
      status: 409, code: "transicion_no_permitida", message: "No se puede decidir.",
    });
  });

  it("usa un mensaje en español si la respuesta no trae el formato", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x", { status: 502 })));
    await expect(api.health()).rejects.toThrow("El modelo de lenguaje o el servidor de correo no respondió.");
  });

  it("informa si no hay conexión con la API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await api.catalog().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toContain("No se pudo conectar con la API");
  });

  it("codifica el identificador en la ruta", async () => {
    const fetchMock = respond(200, {});
    vi.stubGlobal("fetch", fetchMock);
    await api.getCase("../../x");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_URL}/api/casos/..%2F..%2Fx`);
  });
});

describe("solicitudes de demostración", () => {
  it("se construyen con los datos del catálogo", () => {
    const request = demoRequest({
      id: "identidad-pendiente", title: "Identidad pendiente", request_types: ["access"], principal_id: "person-001",
      verified: false, policy_id: "LAB-30", request_text: "Texto", expected: "IDENTITY_PENDING", lesson: "",
    }, "2026-10-01");
    expect(request).toMatchObject({ principal_id: "person-001", received_at: "2026-10-01",
                                    identity_verification: { status: "pending" } });
  });
});
