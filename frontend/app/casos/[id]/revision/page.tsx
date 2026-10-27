"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { EditorBorrador } from "@/components/EditorBorrador";
import { EstadoCaso } from "@/components/EstadoCaso";
import { Handoffs } from "@/components/Handoffs";
import { Loading, Notice } from "@/components/Notice";
import { PanelDecision } from "@/components/PanelDecision";
import { useCatalog, useSettings } from "@/components/Providers";
import { api, errorMessage, type CasePackage, type DecisionRequest, type ExtensionRequest } from "@/lib/api";
import { downloadJson } from "@/lib/download";
import { useApi } from "@/lib/hooks";
import { formatInstant } from "@/lib/time";

type Feedback = { kind: "ok" | "error" | "warn"; text: string } | undefined;

function ExtensionForm({ pkg, onDone }: { pkg: CasePackage; onDone: (pkg: CasePackage) => void }) {
  const { rightLabel } = useCatalog();
  const [right, setRight] = useState(pkg.request_types[0] ?? "access");
  const [days, setDays] = useState<number>();
  const [reason, setReason] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [feedback, setFeedback] = useState<Feedback>();
  // El motor dice los límites y la fecha resultante; aquí solo se muestran.
  const options = useApi(() => api.extensionOptions(pkg.case_id, right, days), [pkg.case_id, right, days]);
  const info = options.data;
  const unit = info?.day_type === "business" ? "días hábiles" : "días naturales";

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      onDone(await api.extend(pkg.case_id, { right: right as ExtensionRequest["right"], reason, reviewer, days: info?.days ?? undefined }));
      setFeedback({ kind: "ok", text: "Prórroga registrada." });
    } catch (failure) {
      setFeedback({ kind: "error", text: errorMessage(failure) });
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="field"><label htmlFor="pro-derecho">Derecho</label>
        <select id="pro-derecho" value={right} onChange={(e) => { setRight(e.target.value as typeof right); setDays(undefined); }}>
          {pkg.request_types.map((item) => <option key={item} value={item}>{rightLabel(item)}</option>)}
        </select></div>
      {info && (
        <dl className="extension-facts" data-testid="prorroga-limites">
          <dt>Plazo vigente</dt><dd>{info.current_days} {unit}, vence <span className="num">{info.current_deadline_at}</span></dd>
          <dt>Prórroga máxima</dt>
          <dd>{info.max_days} {unit} <span className="muted">(una sola vez, por un plazo igual al legal; D.S. 016-2024-JUS, art. 71.1)</span></dd>
        </dl>
      )}
      <div className="field"><label htmlFor="pro-dias">Días de prórroga ({unit})</label>
        <input id="pro-dias" type="number" inputMode="numeric" min={1} max={info?.max_days} value={info?.days ?? ""}
               onChange={(e) => setDays(e.target.value ? Number(e.target.value) : undefined)} required /></div>
      {info && info.allowed && (
        <p className="extension-result" data-testid="prorroga-resultado">
          Nuevo vencimiento: <strong className="num">{info.new_deadline_at}</strong>
          <span className="muted"> · tope legal {info.legal_ceiling_at} · comunicar al titular antes del {info.communicate_before} (art. 71.2)</span>
        </p>
      )}
      {info && !info.allowed && <Notice kind="warn">{info.reason}</Notice>}
      <div className="field"><label htmlFor="pro-quien">Persona que decide</label>
        <input id="pro-quien" value={reviewer} onChange={(e) => setReviewer(e.target.value)} required maxLength={200} /></div>
      <div className="field"><label htmlFor="pro-motivo">Motivo</label>
        <textarea id="pro-motivo" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={2000} /></div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      <div><button type="submit" disabled={!info?.allowed}>Registrar prórroga</button></div>
    </form>
  );
}

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { stateLabel } = useCatalog();
  const { mode, model } = useSettings();
  const caseData = useApi(() => api.getCase(id), [id]);
  const handoffs = useApi(() => api.handoffs(id), [id]);
  const [draft, setDraft] = useState("");
  // Último borrador recibido de la API: si el texto difiere, la persona lo editó a mano.
  const [baseline, setBaseline] = useState("");
  const [previewSignal, setPreviewSignal] = useState(0);
  const [drafting, setDrafting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const pkg = caseData.data;

  useEffect(() => {
    // Borrador inicial con la estructura fija del motor (modo guiado, sin LLM).
    api.draft(id, "guided").then((result) => {
      setDraft((current) => current || result.draft);
      setBaseline((current) => current || result.draft);
    }).catch(() => undefined);
  }, [id]);

  async function redact() {
    if (draft !== baseline && !window.confirm("Se reemplazará el borrador que editaste. ¿Continuar?")) return;
    setDrafting(true);
    setFeedback(undefined);
    try {
      const result = await api.draft(id, mode, model || null, true);
      setDraft(result.draft);
      setBaseline(result.draft);
      setPreviewSignal((count) => count + 1);
      // La carta se ve directamente en la vista previa; solo se avisa si afirma acciones ejecutadas.
      if (result.warnings.length) setFeedback({ kind: "warn", text: "El texto del modelo afirma acciones ejecutadas; revísalo." });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    } finally {
      setDrafting(false);
    }
  }

  async function decide(body: DecisionRequest) {
    const result = await api.decide(id, body);
    caseData.setData(result.case);
    handoffs.setData(result.handoffs);
  }

  async function exportCase() {
    try {
      // La API valida el expediente y lo guarda; solo si lo acepta se descarga la copia local.
      const result = await api.exportCase(id, draft, []);
      const filename = `${result.folder}.json`;
      downloadJson(filename, { case_id: result.case_id, case_package: caseData.data, response_draft: draft });
      setFeedback({ kind: "ok", text: `Expediente exportado en la carpeta ${result.folder} y descargado como ${filename}.` });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    }
  }

  if (caseData.error) return <Notice kind="error">{caseData.error}</Notice>;
  if (!pkg) return <Loading what="el expediente" />;
  const decided = Boolean(pkg.human_decision);

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Revisión y decisión</p>
          <h1>Revisión de <code>{pkg.case_id}</code></h1>
          <div className="row meta"><EstadoCaso status={pkg.status} /> <Link href={`/casos/${pkg.case_id}`}>Ver expediente</Link></div>
        </div>
      </header>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}

      <section className="card stack" aria-labelledby="borrador">
        <h2 id="borrador">Borrador para revisión humana</h2>
        {!decided && (
          <div className="row">
            <button type="button" onClick={() => void redact()} disabled={drafting}>
              {drafting ? "Redactando…" : "Redactar con el asistente"}
            </button>
            <span className="small muted">
              {mode === "guided"
                ? "Modo guiado: el motor redacta la carta al titular con los hechos del expediente, sin modelo."
                : `Modo: ${mode}${model ? ` · ${model}` : ""}. El modelo solo redacta la carta; la estructura y los hechos los fija el motor.`}
            </span>
          </div>
        )}
        <EditorBorrador value={draft} onChange={setDraft} readOnly={decided} previewSignal={previewSignal} />
        <div className="row">
          <button type="button" onClick={() => void exportCase()} disabled={!draft.trim()}>Exportar expediente</button>
        </div>
      </section>

      {decided ? (
        <section className="stack" aria-labelledby="decidido">
          <h2 id="decidido">Decisión registrada</h2>
          <Notice kind="ok">
            {stateLabel(pkg.human_decision?.decision ?? "")} por {pkg.human_decision?.reviewer}, el {formatInstant(pkg.human_decision?.at)}.
            Justificación: {pkg.human_decision?.note}. Nada se ejecutó: las acciones siguen siendo propuestas.
          </Notice>
          <h3>Handoffs a otros agentes</h3>
          <Handoffs items={handoffs.data ?? []} />
        </section>
      ) : (
        <div className="stack">
          <PanelDecision approver={pkg.hitl.approver} onDecide={decide} />
          {/* La prórroga es excepcional (una sola vez): queda plegada para no competir con la decisión. */}
          <details className="card disclosure">
            <summary>Solicitar prórroga (D.S. 016-2024-JUS, art. 71)</summary>
            <div className="disclosure-body">
              <ExtensionForm pkg={pkg} onDone={caseData.setData} />
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
