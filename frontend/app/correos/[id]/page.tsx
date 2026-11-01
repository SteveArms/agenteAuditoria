"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { Loading, Notice } from "@/components/Notice";
import { useCatalog, useSettings } from "@/components/Providers";
import { api, errorMessage, type InboundMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { mailStateLabel } from "@/lib/labels";
import { formatInstant } from "@/lib/time";

interface Proposal {
  keywords?: string[];
  evasion?: string | null;
  subject_email?: string | null;
  model?: { rights: string[]; subject_email: string | null; missing_info: string[]; confidence: string; is_dsar: boolean } | null;
}

function Triage({ item, onDone }: { item: InboundMessage; onDone: (caseId?: string | null) => void }) {
  const id = useId();
  const { catalog, rightLabel } = useCatalog();
  const { reviewer: storedReviewer, setReviewer: storeReviewer } = useSettings();
  const proposal = (item.proposal ?? {}) as Proposal;
  const suggested = proposal.model?.rights.length ? proposal.model.rights : proposal.keywords ?? [];
  const [reviewer, setReviewer] = useState(storedReviewer);
  const [rights, setRights] = useState<string[]>(suggested);
  const [email, setEmail] = useState(proposal.subject_email ?? proposal.model?.subject_email ?? item.sender);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<InboundMessage>) {
    if (!reviewer.trim()) {
      setError("Indica quién resuelve el triaje.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      storeReviewer(reviewer.trim());
      const result = await action();
      onDone(result.case_id);
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (rights.length === 0) {
      setError("Marca al menos un derecho.");
      return;
    }
    void act(() => api.confirmInbound(item.id, { reviewer: reviewer.trim(), request_types: rights, subject_email: email.trim() }));
  }

  function discard() {
    if (!reason.trim()) {
      setError("Indica el motivo del descarte.");
      return;
    }
    void act(() => api.discardInbound(item.id, { reviewer: reviewer.trim(), reason: reason.trim() }));
  }

  return (
    <form className="card stack" onSubmit={confirm} aria-labelledby={`${id}-titulo`} data-testid="triaje">
      <h2 id={`${id}-titulo`}>Resolver el triaje</h2>
      <p className="small muted">
        Confirma qué derechos ejerce la persona y su correo. El caso se registra con la identidad pendiente: un correo no la verifica.
      </p>
      <div className="field">
        <label htmlFor={`${id}-revisor`}>Persona que revisa</label>
        <input id={`${id}-revisor`} value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={200}
               autoComplete="name" required />
      </div>
      <fieldset>
        <legend>Derechos que ejerce</legend>
        <div className="checks">
          {catalog?.rights.map((right) => (
            <label key={right.id}>
              <input type="checkbox" checked={rights.includes(right.id)}
                     onChange={(event) => setRights(event.target.checked ? [...rights, right.id] : rights.filter((r) => r !== right.id))} />
              {rightLabel(right.id)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-correo`}>Correo del titular</label>
        <input id={`${id}-correo`} type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254}
               autoComplete="off" required />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>Registrar solicitud</button>
      </div>
      <details className="disclosure">
        <summary>No es una solicitud de derechos</summary>
        <div className="stack disclosure-body">
          <div className="field">
            <label htmlFor={`${id}-motivo`}>Motivo del descarte</label>
            <input id={`${id}-motivo`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
          </div>
          <div className="row"><button type="button" className="danger" onClick={discard} disabled={busy}>Descartar correo</button></div>
        </div>
      </details>
    </form>
  );
}

export default function InboundPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { rightLabel } = useCatalog();
  const item = useApi(() => api.inbound(Number(id)), [id]);
  const data = item.data;

  if (item.error) return <Notice kind="error">{item.error}</Notice>;
  if (!data) return <Loading what="el correo" />;
  const proposal = (data.proposal ?? {}) as Proposal;

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Correo recibido</p>
          <h1>{data.subject || "Sin asunto"}</h1>
          <div className="row meta"><span className="badge neutral" data-testid="estado-correo">{mailStateLabel(data.status)}</span></div>
        </div>
        {data.case_id && <Link className="button" href={`/casos/${data.case_id}`}>Ver expediente</Link>}
      </header>
      {data.reason && <Notice kind={data.status === "triaje" ? "warn" : "info"}>{data.reason}</Notice>}

      <div className="split">
        <section className="card stack" aria-labelledby="mensaje">
          <h2 id="mensaje">Mensaje</h2>
          <dl className="kv summary">
            <dt>Remitente</dt><dd>{data.sender}</dd>
            <dt>Recibido</dt><dd className="num">{formatInstant(data.received_at)}</dd>
            {data.attachments.length > 0 && <><dt>Adjuntos</dt><dd>{data.attachments.length} (no se abren; solo se guarda su huella)</dd></>}
          </dl>
          <p className="mail-body" data-testid="cuerpo-correo">{data.body || "El cuerpo no se guardó."}</p>
        </section>
        <section className="card stack" aria-labelledby="propuesta">
          <h2 id="propuesta">Lo que propuso el agente</h2>
          <dl className="kv summary">
            <dt>Palabras clave</dt><dd>{proposal.keywords?.length ? proposal.keywords.map(rightLabel).join(", ") : "ningún derecho"}</dd>
            <dt>Modelo local</dt>
            <dd>{proposal.model
              ? `${proposal.model.rights.map(rightLabel).join(", ") || "ningún derecho"} · confianza ${proposal.model.confidence}`
              : "sin respuesta"}</dd>
            {proposal.evasion && <><dt>Filtro de evasión</dt><dd>{proposal.evasion}</dd></>}
            {proposal.model?.missing_info.length ? <><dt>Falta, según el modelo</dt><dd>{proposal.model.missing_info.join("; ")}</dd></> : null}
          </dl>
          <p className="small muted">La propuesta del modelo solo se acepta si coincide con las palabras clave; si no, decide una persona.</p>
        </section>
      </div>

      {data.status === "triaje" && (
        <Triage item={data} onDone={(caseId) => (caseId ? router.push(`/casos/${caseId}`) : router.push("/"))} />
      )}
    </div>
  );
}
