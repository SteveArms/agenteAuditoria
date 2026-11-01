"use client";

import { useId, useState, type FormEvent } from "react";

import { api, errorMessage, type CasePackage } from "@/lib/api";

import { Notice } from "./Notice";
import { useSettings } from "./Providers";

interface Suspension {
  type?: string;
  basis?: string | null;
  started_at?: string;
  due_at?: string;
  decided_by?: string;
}

const TYPES: Record<string, string> = {
  request_correction: "Subsanación pedida al titular",
  additional_information: "Información adicional pedida al titular",
};

/** Trámite suspendido: muestra hasta cuándo y deja que una persona lo reanude cuando el titular responde. */
export function ReanudarTramite({ pkg, onResumed }: { pkg: CasePackage; onResumed: (pkg: CasePackage) => void }) {
  const id = useId();
  const suspension = (pkg.suspension ?? {}) as Suspension;
  const { reviewer: storedReviewer, setReviewer: storeReviewer } = useSettings();
  const [reviewer, setReviewer] = useState(storedReviewer);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reviewer.trim() || !note.trim()) {
      setError("Indica quién reanuda y el motivo.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      storeReviewer(reviewer.trim());
      onResumed(await api.resume(pkg.case_id, { reviewer: reviewer.trim(), note: note.trim() }));
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby={`${id}-titulo`} data-testid="reanudar-tramite">
      <h2 id={`${id}-titulo`}>Trámite suspendido</h2>
      <dl className="kv summary">
        <dt>Tipo</dt><dd>{TYPES[suspension.type ?? ""] ?? suspension.type}</dd>
        <dt>Desde</dt><dd className="num">{suspension.started_at}</dd>
        <dt>El titular responde hasta</dt><dd className="num">{suspension.due_at}</dd>
        {suspension.basis && <><dt>Base legal</dt><dd>{suspension.basis}</dd></>}
        {suspension.decided_by && <><dt>Decidido por</dt><dd>{suspension.decided_by}</dd></>}
      </dl>
      <p className="small muted">
        Mientras está suspendido, el plazo no corre. Al reanudar, el motor lo desplaza los días que estuvo suspendido.
      </p>
      <div className="split">
        <div className="field">
          <label htmlFor={`${id}-revisor`}>Persona que reanuda</label>
          <input id={`${id}-revisor`} value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={200}
                 autoComplete="name" required />
        </div>
        <div className="field">
          <label htmlFor={`${id}-nota`}>Motivo</label>
          <input id={`${id}-nota`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000}
                 placeholder="El titular envió el dato pedido" required />
        </div>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row"><button type="submit" className="primary" disabled={busy}>Reanudar trámite</button></div>
    </form>
  );
}
