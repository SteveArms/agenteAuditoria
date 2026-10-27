import Link from "next/link";

import type { Handoff } from "@/lib/api";

/** `showCase`: en la bandeja general se indica a qué expediente pertenece cada handoff. */
export function Handoffs({ items, showCase = false }: { items: Handoff[]; showCase?: boolean }) {
  if (items.length === 0) return <p className="muted">Sin handoffs generados.</p>;
  return (
    <table data-testid="handoffs">
      <caption className="sr-only">Handoffs a otros agentes del PIMS</caption>
      <thead>
        <tr>{showCase && <th scope="col">Caso</th>}<th scope="col">Agente</th><th scope="col">Control</th><th scope="col">Acción</th><th scope="col">HITL</th><th scope="col">SHA-256</th></tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.sha256}>
            {showCase && (
              <td className="cell-id">
                {item.case_id ?? item.case_ref ? <Link href={`/casos/${item.case_id ?? item.case_ref}`}><code>{item.case_id ?? item.case_ref}</code></Link> : "—"}
              </td>
            )}
            <td>{item.to_agent}</td>
            <td>{item.control_ref}</td>
            <td>{item.action}</td>
            <td>{item.requires_hitl ? "Sí" : "No"}</td>
            <td className="hash">{item.sha256}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
