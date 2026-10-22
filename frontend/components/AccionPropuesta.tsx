"use client";

import type { CasePackage } from "@/lib/api";

import { useCatalog } from "./Providers";

// La etiqueta «No ejecutada» es fija: el agente nunca ejecuta derechos.
export const NOT_EXECUTED = "No ejecutada";

export function AccionPropuesta({ actions }: { actions: CasePackage["proposed_actions"] }) {
  const { rightLabel } = useCatalog();
  return (
    <ul className="stack" style={{ listStyle: "none", padding: 0 }} aria-label="Acciones propuestas">
      {actions.map((action) => (
        <li key={action.type} className="card">
          <div className="row">
            <strong>{rightLabel(action.type)}</strong>
            <span className="badge neutral" data-testid="no-ejecutada">{NOT_EXECUTED}</span>
          </div>
          <div className="small">{action.description}</div>
        </li>
      ))}
    </ul>
  );
}
