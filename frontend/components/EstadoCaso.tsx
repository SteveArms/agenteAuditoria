"use client";

import { useCatalog } from "./Providers";

// Solo el color depende del estado; la etiqueta viene de /api/catalogo.
const TONES: Record<string, string> = {
  IDENTITY_PENDING: "warn",
  APPROVAL_REQUIRED: "warn",
  REVIEW: "",
  ON_HOLD: "neutral",
  APPROVED: "ok",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

export function EstadoCaso({ status }: { status: string }) {
  const { stateLabel } = useCatalog();
  return (
    <span className={`badge ${TONES[status] ?? ""}`} data-testid="estado-caso" data-status={status}>
      {stateLabel(status)} <code>{status}</code>
    </span>
  );
}
