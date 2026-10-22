import type { Handoff } from "@/lib/api";

export function Handoffs({ items }: { items: Handoff[] }) {
  if (items.length === 0) return <p className="muted">Sin handoffs generados.</p>;
  return (
    <table data-testid="handoffs">
      <caption className="sr-only">Handoffs a otros agentes del PIMS</caption>
      <thead>
        <tr><th scope="col">Agente</th><th scope="col">Control</th><th scope="col">Acción</th><th scope="col">HITL</th><th scope="col">SHA-256</th></tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.sha256}>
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
