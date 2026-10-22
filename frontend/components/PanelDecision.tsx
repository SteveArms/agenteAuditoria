"use client";

import { useId, useState, type FormEvent } from "react";

import { errorMessage, type DecisionRequest } from "@/lib/api";

import { Notice } from "./Notice";

interface Props {
  approver: string;
  onDecide: (body: DecisionRequest) => Promise<unknown>;
}

type Choice = "APPROVED" | "REJECTED";

/**
 * Decisión humana explícita: sin opción preseleccionada, con revisor, justificación y confirmación.
 * Si el estado no admite decisión, la API responde 409 y el mensaje se muestra tal cual.
 */
export function PanelDecision({ approver, onDecide }: Props) {
  const id = useId();
  const [reviewer, setReviewer] = useState("");
  const [choice, setChoice] = useState<Choice | "">("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const complete = reviewer.trim() !== "" && note.trim() !== "" && choice !== "" && confirmed;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!complete) {
      setError("Indica quién decide, la decisión, la justificación y confirma la revisión.");
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await onDecide({ reviewer: reviewer.trim(), decision: choice as Choice, note: note.trim() });
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby={`${id}-titulo`} data-testid="panel-decision">
      <h3 id={`${id}-titulo`}>Decisión humana</h3>
      <p className="small muted">
        Aprobador designado: <strong>{approver}</strong>. Aprobar autoriza preparar la respuesta; el agente no ejecuta cambios ni envíos.
      </p>
      <div className="field">
        <label htmlFor={`${id}-revisor`}>Persona que decide</label>
        <input id={`${id}-revisor`} value={reviewer} onChange={(e) => setReviewer(e.target.value)} maxLength={200} required />
      </div>
      <fieldset>
        <legend>Decisión</legend>
        <div className="checks">
          <label><input type="radio" name={`${id}-decision`} value="APPROVED" checked={choice === "APPROVED"}
                        onChange={() => setChoice("APPROVED")} /> Aprobar</label>
          <label><input type="radio" name={`${id}-decision`} value="REJECTED" checked={choice === "REJECTED"}
                        onChange={() => setChoice("REJECTED")} /> Rechazar</label>
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-nota`}>Justificación</label>
        <textarea id={`${id}-nota`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={4} required />
      </div>
      <label className="inline">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        Confirmo que revisé el expediente, los motivos de revisión humana y el borrador.
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row">
        <button type="submit" className="primary" disabled={!complete || sending}>
          {sending ? "Registrando…" : "Registrar decisión"}
        </button>
      </div>
    </form>
  );
}
