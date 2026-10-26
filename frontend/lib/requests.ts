// Construcción de solicitudes para la API a partir de los datos del catálogo o del formulario.
import type { CaseCreate, Catalog } from "./api";
import { localDate } from "./time";

export type DemoCase = Catalog["demo_cases"][number];

/** Hoy en la zona horaria del navegador; si se conoce el instante UTC de la API, el día de ese instante en esa zona. */
export function today(nowUtc?: string): string {
  return localDate(nowUtc ?? new Date());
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
