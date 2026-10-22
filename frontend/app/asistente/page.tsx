"use client";

import { useState } from "react";

import { Chat } from "@/components/Chat";
import { Notice } from "@/components/Notice";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";

export default function AssistantPage() {
  const cases = useApi(() => api.listCases());
  const [caseId, setCaseId] = useState("");

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Asistente DSAR</h1>
          <p className="lead">
            Cada pregunta pasa por el control de alcance y el filtro de evasión antes de llegar a un modelo. Los plazos los calcula el motor.
          </p>
        </div>
      </header>
      <div className="field" style={{ maxWidth: 420 }}>
        <label htmlFor="caso-activo">Expediente de contexto (opcional)</label>
        <select id="caso-activo" value={caseId} onChange={(event) => setCaseId(event.target.value)}>
          <option value="">Sin expediente: consultas generales</option>
          {cases.data?.map((row) => <option key={row.case_id} value={row.case_id}>{row.case_id} · {row.status}</option>)}
        </select>
      </div>
      {cases.error && <Notice kind="error">{cases.error}</Notice>}
      <Chat key={caseId || "general"} caseId={caseId || undefined} />
    </div>
  );
}
