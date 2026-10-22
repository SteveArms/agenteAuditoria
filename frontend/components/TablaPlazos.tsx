"use client";

import type { Deadline } from "@/lib/api";

import { useCatalog } from "./Providers";

function unit(item: Deadline): string {
  return item.day_type === "business" ? "días hábiles" : "días naturales";
}

export function TablaPlazos({ deadlines, nearest }: { deadlines: Record<string, Deadline>; nearest: string }) {
  const { rightLabel } = useCatalog();
  return (
    <div className="stack">
      <p>Fecha límite más cercana: <strong data-testid="plazo-cercano">{nearest}</strong></p>
      <table>
        <caption className="sr-only">Plazos por derecho</caption>
        <thead>
          <tr><th scope="col">Derecho</th><th scope="col">Plazo</th><th scope="col">Vence</th><th scope="col">Base legal</th></tr>
        </thead>
        <tbody>
          {Object.entries(deadlines).map(([right, item]) => (
            <tr key={right}>
              <td>{rightLabel(right)}</td>
              <td>{item.days} {unit(item)}</td>
              <td>
                <strong>{item.deadline_at}</strong>
                {item.legal_deadline_at && item.legal_deadline_at !== item.deadline_at && (
                  <div className="small muted">
                    Plazo legal: {item.legal_days} {unit(item)}, vence {item.legal_deadline_at} ({item.source})
                  </div>
                )}
                {item.extended && <div className="small"><span className="badge neutral">Prorrogado</span></div>}
                {item.suspended_days ? <div className="small muted">Suspendido {item.suspended_days} {unit(item)}</div> : null}
              </td>
              <td className="small">{item.legal_basis ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
