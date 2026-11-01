"use client";

import { useId, useState, type FormEvent } from "react";

import { api, errorMessage, type CasePackage } from "@/lib/api";

import { Notice } from "./Notice";
import { useSettings } from "./Providers";

export const IDENTITY_METHODS = [
  "Documento de identidad cotejado",
  "Datos de verificación enviados por correo",
  "Verificación presencial",
] as const;

/** Una persona marca la identidad como verificada; el motor busca entonces los registros del titular. */
export function VerificarIdentidad({ caseId, onVerified }: { caseId: string; onVerified: (pkg: CasePackage) => void }) {
  const id = useId();
  const { reviewer: storedReviewer, setReviewer: storeReviewer } = useSettings();
  const [reviewer, setReviewer] = useState(storedReviewer);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reviewer.trim() || !method || !confirmed) {
      setError("Indica quién verifica, el método y confirma que cotejaste la identidad.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      storeReviewer(reviewer.trim());
      const result = await api.verifyIdentity(caseId, { reviewer: reviewer.trim(), method, reference: reference.trim() });
      onVerified(result.case);
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby={`${id}-titulo`} data-testid="verificar-identidad">
      <h2 id={`${id}-titulo`}>Verificar identidad</h2>
      <p className="small muted">
        Mientras la identidad no esté verificada, el agente no busca datos del titular. Márcala solo después de cotejarla por un canal autorizado.
      </p>
      <div className="split">
        <div className="field">
          <label htmlFor={`${id}-revisor`}>Persona que verifica</label>
          <input id={`${id}-revisor`} value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={200}
                 autoComplete="name" required />
        </div>
        <div className="field">
          <label htmlFor={`${id}-metodo`}>Método</label>
          <select id={`${id}-metodo`} value={method} onChange={(event) => setMethod(event.target.value)} required>
            <option value="">Elige un método</option>
            {IDENTITY_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-referencia`}>Referencia (opcional)</label>
        <input id={`${id}-referencia`} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={200}
               placeholder="VER-2026-001" />
      </div>
      <label className="inline">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        Confirmo que cotejé la identidad del titular.
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>{busy ? "Verificando…" : "Marcar identidad como verificada"}</button>
      </div>
    </form>
  );
}
