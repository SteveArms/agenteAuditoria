"use client";

import Link from "next/link";
import { useState } from "react";

import { EstadoCaso } from "@/components/EstadoCaso";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { today as localToday } from "@/lib/requests";
import { deadlineHint } from "@/lib/time";

export default function CasesPage() {
  const { catalog, rightLabel, profileLabel } = useCatalog();
  const [status, setStatus] = useState("");
  const today = localToday(); // el día de quien mira; el plazo lo calcula el motor
  const cases = useApi(() => api.listCases(status || undefined), [status]);

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <h1>Expedientes</h1>
          <p className="lead">Ordenados por el vencimiento más cercano.</p>
        </div>
      </header>
      <div className="toolbar" role="search" aria-label="Filtrar expedientes">
        <div className="field" style={{ minWidth: 240 }}>
          <label htmlFor="estado">Estado</label>
          <select id="estado" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todos</option>
            {catalog?.states.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
          </select>
        </div>
        {cases.data && <p className="small muted toolbar-count" role="status">{cases.data.length} {cases.data.length === 1 ? "expediente" : "expedientes"}</p>}
      </div>
      {cases.error && <Notice kind="error">{cases.error}</Notice>}
      {cases.loading && <Loading what="los expedientes" />}
      {cases.data && cases.data.length === 0 && <p className="muted">No hay expedientes{status ? " en ese estado" : ""}.</p>}
      {cases.data && cases.data.length > 0 && (
        <div className="table-wrap" role="region" aria-label="Bandeja de expedientes" tabIndex={0}>
          <table data-testid="bandeja">
            <caption className="sr-only">Bandeja de expedientes</caption>
            <thead>
              <tr><th scope="col">Caso</th><th scope="col">Estado</th><th scope="col">Derechos</th><th scope="col">Perfil</th><th scope="col">Vence</th><th scope="col">Aprobador</th></tr>
            </thead>
            <tbody>
              {cases.data.map((row) => (
                <tr key={row.case_id}>
                  <td className="cell-id"><Link href={`/casos/${row.case_id}`}><code>{row.case_id}</code></Link></td>
                  <td><EstadoCaso status={row.status} /></td>
                  <td className="cell-strong">{row.request_types.map(rightLabel).join(", ")}</td>
                  <td className="cell-secondary">{profileLabel(row.policy_id)}</td>
                  <td className="cell-strong num">
                    {row.deadline_at}
                    {row.open && (
                      <div className={`small ${deadlineHint(row.deadline_at, today).overdue ? "overdue" : "muted"}`} data-testid="dias-restantes">
                        {deadlineHint(row.deadline_at, today).text}
                      </div>
                    )}
                  </td>
                  <td className="cell-secondary">{row.approver}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
