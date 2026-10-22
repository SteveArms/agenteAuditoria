"use client";

import Link from "next/link";
import { useState } from "react";

import { EstadoCaso } from "@/components/EstadoCaso";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";

export default function CasesPage() {
  const { catalog, rightLabel } = useCatalog();
  const [status, setStatus] = useState("");
  const cases = useApi(() => api.listCases(status || undefined), [status]);

  return (
    <div className="stack">
      <h1>Expedientes</h1>
      <p className="lead">Ordenados por el vencimiento más cercano.</p>
      <div className="field" style={{ maxWidth: 320 }}>
        <label htmlFor="estado">Estado</label>
        <select id="estado" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Todos</option>
          {catalog?.states.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
        </select>
      </div>
      {cases.error && <Notice kind="error">{cases.error}</Notice>}
      {cases.loading && <Loading what="los expedientes" />}
      {cases.data && cases.data.length === 0 && <p className="muted">No hay expedientes{status ? " en ese estado" : ""}.</p>}
      {cases.data && cases.data.length > 0 && (
        <table data-testid="bandeja">
          <caption className="sr-only">Bandeja de expedientes</caption>
          <thead>
            <tr><th scope="col">Caso</th><th scope="col">Estado</th><th scope="col">Derechos</th><th scope="col">Perfil</th><th scope="col">Vence</th><th scope="col">Aprobador</th></tr>
          </thead>
          <tbody>
            {cases.data.map((row) => (
              <tr key={row.case_id}>
                <td><Link href={`/casos/${row.case_id}`}><code>{row.case_id}</code></Link></td>
                <td><EstadoCaso status={row.status} /></td>
                <td>{row.request_types.map(rightLabel).join(", ")}</td>
                <td>{row.policy_id}</td>
                <td>{row.deadline_at}</td>
                <td className="small">{row.approver}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
