"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { outboxKindLabel, outboxStateLabel } from "@/lib/labels";
import { formatInstant } from "@/lib/time";

import { EstadoCorreo } from "./EstadoCorreo";
import { Notice } from "./Notice";

/** Correos recibidos y preparados de un expediente que llegó por correo. */
export function CorreosDelCaso({ caseId, open }: { caseId: string; open: boolean }) {
  const id = useId();
  const router = useRouter();
  const inbound = useApi(() => api.listInbound(undefined, caseId), [caseId]);
  const outbox = useApi(() => api.listOutbox(undefined, caseId), [caseId]);
  const [missing, setMissing] = useState("");
  const [error, setError] = useState<string>();

  async function requestInformation(event: FormEvent) {
    event.preventDefault();
    if (!missing.trim()) {
      setError("Indica qué información necesitas del titular.");
      return;
    }
    try {
      const draft = await api.prepareOutbox({ case_id: caseId, kind: "subsanacion", missing: missing.trim() });
      router.push(`/salida/${draft.id}`);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <section className="card stack" aria-labelledby={`${id}-titulo`} data-testid="correos-caso">
      <h2 id={`${id}-titulo`}>Correos del expediente</h2>
      {(inbound.error || outbox.error) && <Notice kind="error">{inbound.error ?? outbox.error}</Notice>}
      <ul className="reasons">
        {inbound.data?.map((item) => (
          <li key={`in-${item.id}`}>
            <Link href={`/correos/${item.id}`}>Recibido: {item.subject || "Sin asunto"}</Link>
            <div className="small muted">{formatInstant(item.received_at)} · <EstadoCorreo status={item.status} /></div>
          </li>
        ))}
        {outbox.data?.map((item) => (
          <li key={`out-${item.id}`}>
            <Link href={`/salida/${item.id}`}>{outboxKindLabel(item.kind)}</Link>
            <div className="small muted">{outboxStateLabel(item.status)} · para {item.to_address}</div>
          </li>
        ))}
      </ul>
      {open && (
        <details className="disclosure">
          <summary>Pedir información al titular</summary>
          <form className="stack disclosure-body" onSubmit={requestInformation}>
            <div className="field">
              <label htmlFor={`${id}-falta`}>Qué información falta</label>
              <input id={`${id}-falta`} value={missing} onChange={(event) => setMissing(event.target.value)} maxLength={500}
                     placeholder="el dato que desea corregir" />
            </div>
            <p className="small muted">Al enviar este correo, el plazo se suspende hasta que el titular subsane (art. 66.2).</p>
            {error && <Notice kind="error">{error}</Notice>}
            <div className="row"><button type="submit">Preparar correo</button></div>
          </form>
        </details>
      )}
    </section>
  );
}
