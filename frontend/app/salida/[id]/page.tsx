"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { Loading, Notice } from "@/components/Notice";
import { useSettings } from "@/components/Providers";
import { api, errorMessage, type OutboxItem } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { outboxKindLabel, outboxStateLabel } from "@/lib/labels";
import { formatInstant } from "@/lib/time";

function Editor({ item, sendEnabled, onChange }: { item: OutboxItem; sendEnabled: boolean; onChange: (item: OutboxItem) => void }) {
  const id = useId();
  const { reviewer: storedReviewer, setReviewer: storeReviewer } = useSettings();
  const [reviewer, setReviewer] = useState(storedReviewer);
  const [subject, setSubject] = useState(item.subject);
  const [body, setBody] = useState(item.body);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const edited = subject !== item.subject || body !== item.body;
  const warnings = item.warnings ?? [];

  async function act(action: (name: string) => Promise<OutboxItem>) {
    const name = reviewer.trim();
    if (!name) {
      setError("Indica quién revisa el correo.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      storeReviewer(name);
      onChange(await action(name));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (!reason.trim()) {
      setError("Indica el motivo para no enviarlo.");
      return;
    }
    void act((name) => api.discardOutbox(item.id, { reviewer: name, reason: reason.trim() }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    void act((name) => api.editOutbox(item.id, { reviewer: name, subject, body }));
  }

  return (
    <form className="card stack" onSubmit={save} aria-labelledby={`${id}-titulo`} data-testid="editor-salida">
      <h2 id={`${id}-titulo`}>Revisar y enviar</h2>
      <div className="field">
        <label htmlFor={`${id}-revisor`}>Persona que revisa</label>
        <input id={`${id}-revisor`} value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={200}
               autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor={`${id}-asunto`}>Asunto</label>
        <input id={`${id}-asunto`} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={300} required />
      </div>
      <div className="field">
        <label htmlFor={`${id}-cuerpo`}>Texto del correo</label>
        <textarea id={`${id}-cuerpo`} value={body} onChange={(event) => setBody(event.target.value)} rows={14} maxLength={20000} required />
      </div>
      {warnings.length > 0 && (
        <Notice kind="warn">El texto afirma una acción ejecutada y no se puede enviar: {warnings.join("; ")}</Notice>
      )}
      {item.kind === "subsanacion" && (
        <p className="small muted" data-testid="aviso-suspension">
          Al enviarlo, el motor registra la observación del art. 66.2: el plazo se suspende y el titular tiene 5 días para subsanar.
        </p>
      )}
      {!sendEnabled && (
        <p className="small muted" data-testid="envio-desactivado">
          El envío está desactivado en este servidor (DSAR_MAIL_SEND_ENABLED). Puedes copiar el texto y enviarlo desde tu correo.
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row">
        <button type="button" className="primary" disabled={busy || !sendEnabled || edited}
                onClick={() => void act((name) => api.sendOutbox(item.id, name))}>
          Enviar correo
        </button>
        <button type="submit" disabled={busy || !edited}>Guardar cambios</button>
      </div>
      {edited && <p className="small muted">Guarda los cambios antes de enviar.</p>}
      <details className="disclosure">
        <summary>No enviar este correo</summary>
        <div className="stack disclosure-body">
          <div className="field">
            <label htmlFor={`${id}-motivo`}>Motivo</label>
            <input id={`${id}-motivo`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
          </div>
          <div className="row">
            <button type="button" className="danger" disabled={busy} onClick={discard}>Descartar borrador</button>
          </div>
        </div>
      </details>
    </form>
  );
}

export default function OutboxPage() {
  const { id } = useParams<{ id: string }>();
  const item = useApi(() => api.outbox(Number(id)), [id]);
  const health = useApi(api.health);
  const data = item.data;

  if (item.error) return <Notice kind="error">{item.error}</Notice>;
  if (!data) return <Loading what="el correo" />;

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Bandeja de salida · {outboxKindLabel(data.kind)}</p>
          <h1>{data.subject}</h1>
          <div className="row meta"><span className="badge neutral" data-testid="estado-salida">{outboxStateLabel(data.status)}</span></div>
        </div>
        <Link className="button" href={`/casos/${data.case_id}`}>Ver expediente</Link>
      </header>
      <dl className="kv summary card">
        <dt>Para</dt><dd>{data.to_address}</dd>
        <dt>Preparado</dt><dd className="num">{formatInstant(data.created_at)}</dd>
        {data.sent_at && <><dt>Enviado</dt><dd className="num">{formatInstant(data.sent_at)} por {data.decided_by}</dd></>}
        {data.status === "descartado" && <><dt>Descartado</dt><dd>{data.decided_by}: {data.reason}</dd></>}
      </dl>
      {data.status === "borrador"
        ? <Editor key={data.updated_at} item={data} sendEnabled={Boolean(health.data?.mail.send_enabled)} onChange={item.setData} />
        : <section className="card stack" aria-labelledby="texto"><h2 id="texto">Texto enviado</h2><p className="mail-body">{data.body}</p></section>}
    </div>
  );
}
