// Construcción de solicitudes para la API a partir de los datos del catálogo o del formulario.
import type { CaseCreate, Catalog } from "./api";

export type DemoCase = Catalog["demo_cases"][number];

export function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Solicitud de un caso de demostración tal como la define /api/catalogo. */
export function demoRequest(demo: DemoCase, received = today()): CaseCreate {
  return {
    principal_id: demo.principal_id,
    request_types: demo.request_types,
    policy_id: demo.policy_id,
    received_at: received,
    request_text: demo.request_text,
    identity_verification: {
      status: demo.verified ? "verified" : "pending",
      method: "declaración de verificación externa en simulación",
      reference: `DEMO-${demo.id}`,
    },
  };
}
