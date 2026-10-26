"use client";

import type { Deadline } from "@/lib/api";
import { formatInstant } from "@/lib/time";

import { useCatalog } from "./Providers";

function unit(item: Deadline): string {
  return item.day_type === "business" ? "días hábiles" : "días naturales";
}

/** Quién y cuándo decidió la prórroga; el instante UTC se muestra en la zona del navegador. */
function extensionNote(item: Deadline): string | null {
  const extension = item.extension as Record<string, unknown> | null | undefined;
  if (!extension) return null;
  const by = typeof extension.decided_by === "string" ? extension.decided_by : null;
  const instant = typeof extension.decided_at_utc === "string" ? formatInstant(extension.decided_at_utc) : null;
  // Expedientes anteriores solo guardan el día (UTC), sin hora que convertir.
  const day = typeof extension.decided_at === "string" ? `${extension.decided_at} (UTC)` : null;
  const when = instant ?? day;
  return by || when ? `Decidida${by ? ` por ${by}` : ""}${when ? ` el ${when}` : ""}` : null;
}

interface Props {
  deadlines: Record<string, Deadline>;
  nearest: string;
  /** false cuando la fecha más cercana ya se muestra destacada fuera de la tabla. */
  showNearest?: boolean;
}

export function TablaPlazos({ deadlines, nearest, showNearest = true }: Props) {
  const { rightLabel } = useCatalog();
  return (
    <div className="stack">
      {showNearest && (
        <p className="deadline-highlight">Fecha límite más cercana <strong className="num" data-testid="plazo-cercano">{nearest}</strong></p>
      )}
      {/* Se ajusta al ancho del contenedor; en contenedores estrechos cada derecho pasa a bloque. */}
      <div className="deadline-table">
        <table>
          <caption className="sr-only">Plazos por derecho</caption>
          <thead>
            <tr><th scope="col">Derecho</th><th scope="col">Plazo</th><th scope="col">Vence</th><th scope="col">Base legal</th></tr>
          </thead>
          <tbody>
            {Object.entries(deadlines).map(([right, item]) => (
              <tr key={right}>
                <th scope="row" data-label="Derecho">{rightLabel(right)}</th>
                <td data-label="Plazo">{item.days} {unit(item)}</td>
                <td data-label="Vence">
                  <strong className="num">{item.deadline_at}</strong>
                  {item.legal_deadline_at && item.legal_deadline_at !== item.deadline_at && (
                    <div className="small muted">
                      Plazo legal: {item.legal_days} {unit(item)}, vence {item.legal_deadline_at} ({item.source})
                    </div>
                  )}
                  {item.extended && (
                    <div className="small">
                      <span className="badge neutral">Prorrogado</span>
                      {extensionNote(item) && <span className="muted" data-testid="nota-prorroga"> {extensionNote(item)}</span>}
                    </div>
                  )}
                  {item.suspended_days ? <div className="small muted">Suspendido {item.suspended_days} {unit(item)}</div> : null}
                </td>
                <td data-label="Base legal" className="small">{item.legal_basis ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
